// 战斗规则。无 DOM、无动画。调用方负责传入可以放心改动的状态副本。
import { BLOOM, CARDS, CHARACTERS, val, valsOf } from '../data/cards.js';
import { RELICS } from '../data/relics.js';
import { POTIONS } from '../data/potions.js';
import { ENEMIES, moveOf, movesOf, phaseLine } from '../data/enemies.js';
import { foeHp } from '../data/diffs.js';
import { shuffle } from './rng.js';

export const LIMITS = { energy: 12, stat: 40, block: 999, poison: 999, hand: 10, plays: 30, atoms: 512, depth: 32 };
export const ENEMY_GUST_ROUND = 16;
export const PLAYER_GUST_TURN = 26;
/** 第 26 回合起，玩家回合开始时因逆风失去的生命。 */
export const gustLoss = turn => (turn >= PLAYER_GUST_TURN ? 2 * (turn - PLAYER_GUST_TURN + 1) : 0);

/** 不合规则的输入，状态不会改变。 */
export class RuleError extends Error {}
/** 牌面要求看过抽牌再选。调用方据此保留操作前状态，等玩家选完后整步重算。 */
export class ChoiceNeeded extends Error {
  /** shown 为选牌那一刻的完整展示快照，抽牌堆按编号排列，不含真实顺序。 */
  constructor(shown) { super('需要选牌'); this.shown = shown; }
}
/** 触发链超限，本次动作整体回滚。 */
export class LimitError extends Error {}

export const need = (cond, message) => { if (!cond) throw new RuleError(message); };

/** 倍率合并成一个整数分式，最后只取整一次。 */
export function attackDamage(base, weak, vuln) {
  const num = Math.max(0, base) * (weak ? 3 : 1) * (vuln ? 7 : 1);
  return Math.floor(num / ((weak ? 4 : 1) * (vuln ? 5 : 1)));
}

export const cardCost = card => Math.max(0, val(CARDS[card.id].cost, card.up) - (card.discount || 0));
export const relicMods = run => run.relics.map(r => RELICS[r.id].mods).filter(Boolean);
export const playLimit = run => Math.min(LIMITS.plays, ...relicMods(run).map(m => m.playLimit ?? LIMITS.plays));
export const drawQuota = (run, turn) => Math.max(0, 5 + relicMods(run).reduce((s, m) => s + (m.quota ? m.quota(turn) : 0), 0));
const baseEnergy = run => 3 + relicMods(run).reduce((s, m) => s + (m.energy || 0), 0);

export class Battle {
  constructor(run, { preview = false, ev = [], pick = null } = {}) {
    this.run = run;
    this.preview = preview;
    this.pick = pick; // 强制续选时玩家选中的牌
    this.foeTurn = false;
    this.toDiscard = 0; // 预览中待选的弃牌数
    this.ev = ev;
    this.queue = [];
    this.body = false;
    this.draining = false;
    this.depth = 0;
    this.atoms = 0;
    this.unknown = 0; // 预览中无法揭示的抽牌数
    this.basic = 0;
  }

  get c() { return this.run.combat; }
  get p() { return this.run.combat.player; }
  get over() { return !!this.run.combat.result; }
  get living() { return this.c.enemies.filter(e => e.hp > 0); }
  get colorCap() { return CHARACTERS[this.run.char].colorCap; }
  get budCap() { return CHARACTERS[this.run.char].budCap; }

  /* ---------- 开战 ---------- */

  static start(run, kind, enemyIds, ev = []) {
    run.combat = {
      kind, turn: 0, phase: 'player', result: null,
      player: { block: 0, str: 0, dex: 0, weak: 0, vuln: 0, vulnFresh: false, poison: 0 },
      energy: 0, color: 0, buds: 0, pending: null,
      hand: [], draw: [], discard: [], exhaust: [], limbo: [], powers: [], envelope: null,
      enemies: enemyIds.map(id => ({
        uid: run.nextUid++, id, diff: run.diff, hp: foeHp(ENEMIES[id].hp, run.diff), maxHp: foeHp(ENEMIES[id].hp, run.diff),
        block: 0, str: 0, weak: 0, vuln: 0, vulnFresh: false, poison: 0, move: 0, phase: 0, pending: false,
      })),
      t: {}, n: { receives: 0, mails: 0, powers: 0, plays: 0, letters: 0, blooms: 0, taken: 0, healed: 0 },
      next: { energy: 0, draw: 0 }, log: [],
    };
    const x = new Battle(run, { ev });
    x.c.draw = run.deck.map(d => ({ uid: run.nextUid++, id: d.id, up: d.up, src: d.uid }));
    shuffle(run, 'shuffle', x.c.draw);
    for (const r of run.relics) delete r.used;
    x.emit('battleStart');
    x.beginTurn();
    return x;
  }

  beginTurn() {
    const { c, p, run } = this;
    c.turn++;
    p.block = 0;
    c.t = { plays: 0, attacks: 0, spent: 0, spends: 0, mailed: false, received: 0, dealt: 0, gained: 0, poisons: 0, blooms: 0 };
    for (const w of c.powers) w.turnUses = 0;
    this.push({ t: 'turn', turn: c.turn });
    this.log(`第 ${c.turn} 回合开始`);
    if (c.turn === 1) this.emit('firstClear');
    if (gustLoss(c.turn)) this.loseLife(gustLoss(c.turn), '逆风');
    if (this.over) return;
    if (p.poison > 0) {
      const n = p.poison;
      p.poison--;
      this.loseLife(n, '中毒');
      this.fade(p, 'poison');
      if (this.over) return;
    }
    c.energy = Math.min(LIMITS.energy, baseEnergy(run) + c.next.energy);
    const quota = drawQuota(run, c.turn);
    const extra = c.next.draw;
    c.next = { energy: 0, draw: 0 };
    this.push({ t: 'refill', energy: c.energy });
    let received = 0;
    if (c.envelope) {
      const card = c.envelope;
      c.envelope = null;
      received = 1;
      c.n.receives++;
      c.t.received++;
      run.stats.receives++;
      run.stats.received[card.id] = (run.stats.received[card.id] || 0) + 1;
      card.letter = true;
      card.discount = c.n.receives % 2 === 0 ? 1 : 0;
      c.hand.push(card);
      this.push({ t: 'receive', uid: card.uid, card: { ...card }, nth: c.n.receives });
      this.log(`收到来信“${this.nameOf(card)}”${card.discount ? '，本回合费用减 1' : ''}`);
      this.emit('received', { nth: c.n.receives });
    }
    this.draw(Math.max(0, quota - received));
    this.basic = this.unknown; // 推演下回合时，把基础新抽与额外抽牌分开报
    if (extra) this.draw(extra);
    this.emit('turnStart');
    if (!this.over) c.phase = 'player';
  }

  /* ---------- 玩家动作 ---------- */

  findHand(uid) {
    need(!this.over && this.c.phase === 'player', '现在不能操作手牌');
    const i = this.c.hand.findIndex(k => k.uid === uid && k.id);
    need(i >= 0, '这张牌已经不在手里了');
    return i;
  }

  play(uid, targetUid) {
    const { c, run } = this;
    const i = this.findHand(uid);
    const card = c.hand[i], def = CARDS[card.id], cost = cardCost(card);
    need(c.t.plays < playLimit(run), `本回合已打满 ${playLimit(run)} 张牌`);
    need(c.energy >= cost, `能量不足，还差 ${cost - c.energy} 点`);
    let target = null;
    if (needsTarget(def)) {
      target = this.living.find(e => e.uid === targetUid);
      need(target, '请先选择一个敌人');
    }
    const listeners = this.listeners();
    const ctx = { letter: !!card.letter, card, up: card.up, target, before: { color: c.color, poison: target?.poison || 0 } };
    c.hand.splice(i, 1);
    clean(card);
    c.limbo.push(card);
    c.energy -= cost;
    c.t.plays++;
    c.n.plays++;
    if (def.type === 'attack') c.t.attacks++;
    if (def.type === 'power') c.n.powers++;
    if (ctx.letter) c.n.letters++;
    if (!this.preview) run.stats.plays++;
    this.push({ t: 'play', uid, id: card.id, up: card.up, kind: def.type, target: target?.uid, cost, letter: ctx.letter });
    this.log(`打出“${this.nameOf(card)}”${ctx.letter ? '（来信）' : ''}，花 ${cost} 能量`);

    this.body = true;
    this.exec(def.fx, ctx);
    if (this.over) { this.body = false; return; }
    c.limbo.pop();
    if (def.type === 'power') c.powers.push({ uid: card.uid, id: card.id, up: card.up, turnUses: 0 });
    else if (def.exhaust || def.rarity === 'temp') c.exhaust.push(card);
    else c.discard.push(card);
    this.push({ t: 'settle', uid, card: { ...card }, to: def.type === 'power' ? 'powers' : def.exhaust || def.rarity === 'temp' ? 'exhaust' : 'discard' });
    this.body = false;
    this.emit('played', { type: def.type, letter: ctx.letter, letters: c.n.letters, attacks: c.t.attacks, powers: c.n.powers }, listeners);
    this.emit('settled');
  }

  mail(uid) {
    const { c, run } = this;
    const i = this.findHand(uid);
    const card = c.hand[i];
    need(!c.envelope && !c.t.mailed, '本回合已经寄过信了');
    need(CARDS[card.id].rarity !== 'temp', '临时牌不能寄出');
    need(!card.letter, '刚收到的来信，本回合不能再寄');
    c.hand.splice(i, 1);
    clean(card);
    c.envelope = card;
    c.t.mailed = true;
    c.n.mails++;
    if (!this.preview) {
      run.stats.mails++;
      run.stats.mailed[card.id] = (run.stats.mailed[card.id] || 0) + 1;
    }
    this.push({ t: 'mail', uid, card: { ...card } });
    this.log(`把“${this.nameOf(card)}”寄给下一回合`);
    this.emit('mailed', { nth: c.n.mails });
    this.emit('settled');
  }

  potion(slot, targetUid) {
    const { run, c } = this;
    need(!this.over && c.phase === 'player', '现在不能使用药水');
    const id = run.potions[slot];
    need(id, '这个药水槽是空的');
    const def = POTIONS[id];
    const why = def.blocked?.(run);
    need(!why, why);
    let target = null;
    if (def.target) {
      target = this.living.find(e => e.uid === targetUid);
      need(target, '请先选择一个敌人');
    }
    run.potions[slot] = null;
    this.push({ t: 'potion', id, slot, target: target?.uid });
    this.log(`使用药水“${def.name}”`);
    this.body = true;
    def.use(this, target);
    this.body = false;
    this.drain();
    if (!this.over) this.emit('potionUsed');
  }

  endTurn() {
    need(!this.over && this.c.phase === 'player', '现在不能结束回合');
    this.closeTurn();
    if (!this.over) this.enemyRound();
    if (!this.over) this.beginTurn();
  }

  closeTurn() {
    const { c, p } = this;
    c.phase = 'enemy';
    this.push({ t: 'endTurn' });
    this.emit('turnEnd');
    if (this.over) return;
    if (c.buds >= BLOOM.cost) this.bloom(true);
    if (this.over) return;
    const burnt = [];
    for (const zone of ['hand', 'draw', 'discard']) {
      const temp = c[zone].filter(k => k.id && CARDS[k.id].rarity === 'temp');
      c[zone] = c[zone].filter(k => !temp.includes(k));
      temp.forEach(clean);
      c.exhaust.push(...temp);
      burnt.push(...temp.map(k => k.uid));
    }
    c.hand.forEach(clean);
    c.discard.push(...c.hand.filter(k => k.id));
    c.hand = [];
    c.energy = 0;
    this.push({ t: 'sweep', burnt });
    this.log(`本回合小结：造成 ${c.t.dealt} 伤害，得 ${c.t.gained} 格挡，${this.budCap ? `开花 ${c.t.blooms} 次` : `花 ${c.t.spent} 风彩（${c.t.spends} 次）`}`);
    if (p.weak > 0) { p.weak--; this.fade(p, 'weak'); }
    for (const e of this.living) this.decayVuln(e);
  }

  /** 层数自然减少，只通知表现层，不另写记录。 */
  fade(who, key) { this.push({ t: 'fade', who: who === this.p ? 'p' : who.uid, key, now: who[key] }); }
  decayVuln(who) {
    if (who.vulnFresh) who.vulnFresh = false;
    else if (who.vuln > 0) { who.vuln--; this.fade(who, 'vuln'); }
  }

  enemyRound() {
    const { c, p } = this;
    this.foeTurn = true;
    for (const e of [...this.living]) {
      if (this.over) return;
      if (e.hp <= 0) continue;
      const def = ENEMIES[e.id];
      this.push({ t: 'enemyAct', uid: e.uid });
      e.block = 0;
      if (c.turn >= ENEMY_GUST_ROUND) {
        e.str = Math.min(LIMITS.stat, e.str + 1);
        this.push({ t: 'status', who: e.uid, key: 'str', now: e.str, text: '逆风 力量 +1', good: true });
      }
      if (e.poison > 0) {
        const n = e.poison;
        e.poison--;
        this.log(`${def.name}因中毒失去 ${this.hurt(e, n, { direct: true, source: '中毒' }).lost} 生命`);
        this.fade(e, 'poison');
        this.checkDeaths();
        if (this.over) return;
        if (e.hp <= 0) continue;
      }
      const shown = moveOf(e);
      for (const op of shown) {
        this.push({ t: 'op', uid: e.uid, op: op.op, times: op.t || 1 });
        this.enemyOp(e, def, op);
        if (this.over) return;
      }
      if (e.weak > 0) { e.weak--; this.fade(e, 'weak'); }
      // 越过半血只挂标志。已公开的行动做完才换循环，蓄势预告的那一击也要兑现。
      if (e.pending && !shown.some(op => op.op === 'charge')) {
        Object.assign(e, { phase: 1, move: 0, pending: false });
        this.push({ t: 'phase', uid: e.uid, title: def.phase.title });
        this.log(`${def.name}变招：${def.phase.title}`);
      } else e.move = (e.move + 1) % movesOf(e).length;
      this.push({ t: 'ready', uid: e.uid, move: e.move });
    }
    this.foeTurn = false;
    this.decayVuln(p);
  }

  enemyOp(e, def, op) {
    const { p } = this;
    this.tick();
    if (op.op === 'atk') {
      for (let i = 0; i < op.t; i++) {
        const dmg = attackDamage(op.n + e.str, e.weak > 0, p.vuln > 0);
        this.hurtPlayer(dmg, def.name, e.uid);
        this.checkDeaths();
        if (this.over) return;
      }
    } else if (op.op === 'block') {
      e.block = Math.min(LIMITS.block, e.block + op.n);
      this.push({ t: 'block', who: e.uid, n: op.n, block: e.block });
      this.log(`${def.name}得 ${op.n} 格挡`);
    } else if (op.op === 'charge') {
      this.push({ t: 'status', who: e.uid, text: '蓄势', good: false });
      this.log(`${def.name}正在蓄势`);
    } else if (op.op === 'str') {
      e.str = Math.min(LIMITS.stat, e.str + op.n);
      this.push({ t: 'status', who: e.uid, key: 'str', now: e.str, text: `力量 +${op.n}`, good: true });
      this.log(`${def.name}得 ${op.n} 力量`);
    } else if (op.op === 'weak') this.addStatus(p, 'weak', op.n, def.name);
    else if (op.op === 'vuln') this.addStatus(p, 'vuln', op.n, def.name);
    else if (op.op === 'poison') this.addStatus(p, 'poison', op.n, def.name);
  }

  /* ---------- 效果解释器 ---------- */

  exec(fx, ctx) {
    for (const e of fx) {
      if (this.over) return;
      this.tick();
      const n = val(e.n, ctx.up);
      switch (e.op) {
        case 'hit':
          for (let i = 0; i < (val(e.times, ctx.up) || 1); i++) {
            const targets = e.all ? this.living : ctx.target.hp > 0 ? [ctx.target] : [];
            if (this.over || !targets.length) break;
            this.attack(targets, n + this.baseBonus(e));
            if (e.after && ctx.target.hp > 0) this.exec(e.after, ctx);
          }
          break;
        case 'spendHit': {
          const amount = this.c.color;
          if (amount) this.spendColor(amount);
          if (ctx.target.hp > 0) this.attack([ctx.target], n + amount * val(e.per, ctx.up));
          break;
        }
        case 'budHit': {
          const amount = Math.min(this.c.buds, e.upTo);
          if (amount) this.spendBud(amount);
          this.attack([ctx.target], n + amount * val(e.per, ctx.up));
          break;
        }
        case 'block': this.block(n + this.baseBonus(e), true); break;
        case 'bud': if (n) this.gainBud(n); break;
        case 'fillBud': this.gainBud(this.budCap - this.c.buds); break;
        case 'bloom': this.bloom(); break;
        case 'spread': {
          // 击倒原目标也能传播，用的是打出前的层数。
          const share = Math.min(val(e.cap, ctx.up), Math.floor(ctx.before.poison / 2));
          this.poisonByCard(share ? this.living.filter(t => t !== ctx.target) : [], share);
          break;
        }
        case 'discard': this.chooseDiscard(); break;
        case 'nextEnergy': this.promise('energy', n, `下回合多 ${n} 能量`); break;
        case 'nextDraw': this.promise('draw', n, `下回合多抽 ${n} 张`); break;
        case 'color': this.gainColor(n); break;
        case 'fillColor': this.gainColor(this.colorCap - this.c.color); break;
        case 'draw': this.draw(n); break;
        case 'energy': this.gainEnergy(n); break;
        case 'str': this.gainStr(n); break;
        case 'dex': this.gainDex(n); break;
        case 'poison': this.poisonByCard(e.all ? this.living : [ctx.target], n); break;
        case 'weak': case 'vuln':
          for (const t of e.all ? this.living : [ctx.target]) if (t.hp > 0) this.addStatus(t, e.op, n);
          break;
        case 'make': this.make(e.card, n); break;
        case 'spend': {
          const extra = e.each || e.then;
          // 后续全是对原目标的攻击而目标已倒下时，不白白花掉资源。
          if (ctx.target && ctx.target.hp <= 0 && extra.every(q => q.op === 'hit' && !q.all)) break;
          const have = this.c[e.res || 'color'];
          const amount = e.n !== undefined ? (have >= n ? n : 0) : Math.min(have, val(e.upTo, ctx.up));
          if (!amount) break;
          if (e.res === 'buds') this.spendBud(amount); else this.spendColor(amount);
          if (e.each) for (let i = 0; i < amount; i++) this.exec(e.each, ctx);
          else this.exec(e.then, ctx);
          break;
        }
        case 'if':
          if (!condition(this.c, e, ctx.card, { letter: ctx.letter, color: ctx.before.color, target: ctx.target })) break;
          if (e.once) ctx.card.once = true;
          if (e.turnKey) this.c.t[e.turnKey] = true;
          this.exec(e.then, ctx);
          break;
        default: throw new Error(`未知效果 ${e.op}`);
      }
    }
  }

  baseBonus(e) { return baseBonus(this.c, e); }

  /** 用牌施加中毒。一条效果算一次事件，不论命中几个目标。 */
  poisonByCard(targets, n) {
    const hit = targets.filter(t => t.hp > 0);
    if (!hit.length) return;
    for (const t of hit) this.addStatus(t, 'poison', n);
    this.c.t.poisons++;
    this.emit('cardPoison', { nth: this.c.t.poisons });
  }

  /** 看过抽牌结果后选弃 1 张。预览只记待选，正式执行时没有选择就交回调用方。 */
  chooseDiscard() {
    const { c } = this;
    if (!c.hand.length) return;
    if (this.preview) {
      const i = c.hand.findIndex(k => !k.id);
      c.hand.splice(i < 0 ? 0 : i, 1);
      this.toDiscard++;
      return;
    }
    if (this.pick === null) throw new ChoiceNeeded(this.shown());
    const i = c.hand.findIndex(k => k.uid === this.pick);
    need(i >= 0, '这张牌不在可选范围里');
    const [card] = c.hand.splice(i, 1);
    clean(card);
    c.discard.push(card);
    this.push({ t: 'discard', uid: card.uid, card: { ...card } });
    this.log(`弃掉“${this.nameOf(card)}”`);
  }

  shown() {
    const { c } = this, pile = list => list.map(k => ({ ...k })).sort((a, b) => a.uid - b.uid);
    return { hand: c.hand.map(k => ({ ...k })), energy: c.energy, color: c.color, buds: c.buds, plays: c.t.plays, draw: pile(c.draw), discard: pile(c.discard), exhaust: pile(c.exhaust) };
  }

  promise(key, n, text) {
    this.tick();
    this.c.next[key] += n;
    this.push({ t: 'status', who: 'p', next: { ...this.c.next }, text, good: true });
    this.log(text);
  }

  /* ---------- 原子效果 ---------- */

  tick() {
    if (++this.atoms > LIMITS.atoms) throw new LimitError('连锁效果过长，这一步已撤回');
  }

  attack(targets, base) {
    this.tick();
    const { p } = this;
    for (const e of targets) {
      const dmg = attackDamage(base + p.str, p.weak > 0, e.vuln > 0);
      const h = this.hurt(e, dmg);
      this.log(`击中${ENEMIES[e.id].name}，${hitText(h)}`);
    }
    this.checkDeaths();
  }

  /** 返回本次的 dmg 原始伤害、absorbed 格挡吸收、lost 实际失血、over 过量伤害。 */
  hurt(e, dmg, { direct = false, source } = {}) {
    const h = splitDamage(dmg, direct ? 0 : e.block, e.hp), { absorbed, lost } = h;
    e.block -= absorbed;
    e.hp -= lost;
    if (!this.foeTurn) this.c.t.dealt += lost;
    if (ENEMIES[e.id].phase && !e.phase && !e.pending && e.hp > 0 && e.hp <= phaseLine(e)) {
      e.pending = true;
      this.push({ t: 'cross', who: e.uid });
      this.log(`${ENEMIES[e.id].name}生命降到一半以下，做完已公开的行动后变招`);
    }
    this.push({ t: 'hurt', who: e.uid, ...h, hp: e.hp, block: e.block, direct, source });
    return h;
  }

  /** 全体直伤同批记账，再一起处理退场。 */
  directAll(n, label) {
    this.tick();
    for (const e of this.living) {
      this.log(`${label}使${ENEMIES[e.id].name}失去 ${this.hurt(e, n, { direct: true, source: label }).lost} 生命`);
    }
    this.checkDeaths();
  }

  directDamage(e, n, label) {
    this.tick();
    this.log(`${label}使${ENEMIES[e.id].name}失去 ${this.hurt(e, n, { direct: true, source: label }).lost} 生命`);
    this.checkDeaths();
  }

  hurtPlayer(dmg, source, by) {
    const { p, run } = this, h = splitDamage(dmg, p.block, run.hp);
    p.block -= h.absorbed;
    run.hp -= h.lost;
    this.record(source, h);
    this.push({ t: 'hurt', who: 'p', by, ...h, hp: run.hp, block: p.block });
    this.log(`${source}攻击，${hitText(h)}`);
  }

  loseLife(n, source) {
    this.tick();
    const { run } = this, h = splitDamage(n, 0, run.hp);
    run.hp -= h.lost;
    this.record(source, h);
    this.push({ t: 'hurt', who: 'p', ...h, hp: run.hp, block: this.p.block, direct: true, source });
    this.log(`因${source}失去 ${h.lost} 生命`);
    this.checkDeaths();
  }

  /** 失血来源与实际受伤量，全部按真正扣掉的生命计。 */
  record(source, h) {
    const { stats } = this.run;
    if (h.lost <= 0) return;
    this.c.n.taken += h.lost;
    stats.damage[source] = (stats.damage[source] || 0) + h.lost;
    stats.lastHit = { source, ...h, act: this.run.act, floor: this.run.floor, turn: this.c.turn };
  }

  checkDeaths() {
    if (this.over) return;
    if (this.run.hp <= 0) { this.c.result = 'lose'; this.queue = []; this.push({ t: 'end', win: false }); return; }
    for (const e of this.c.enemies) {
      if (e.hp <= 0 && !e.dead) {
        e.dead = true;
        e.block = 0;
        this.push({ t: 'die', who: e.uid });
        this.log(`${ENEMIES[e.id].name}退场`);
      }
    }
    if (!this.living.length) { this.c.result = 'win'; this.queue = []; this.push({ t: 'end', win: true }); }
  }

  block(n, fromCard = false) {
    this.tick();
    const got = Math.max(0, n + (fromCard ? this.p.dex : 0));
    this.p.block = Math.min(LIMITS.block, this.p.block + got);
    this.c.t.gained += got;
    this.push({ t: 'block', who: 'p', n: got, block: this.p.block });
    this.log(`得 ${got} 格挡`);
  }

  gainColor(n) {
    this.tick();
    const got = Math.min(n, this.colorCap - this.c.color);
    if (got <= 0) return;
    this.c.color += got;
    this.push({ t: 'color', n: got, color: this.c.color });
    this.log(`得 ${got} 风彩`);
  }

  /** 一次花费只产生一个事件，点数另记。 */
  spendColor(n) {
    this.tick();
    const { c } = this;
    c.color -= n;
    c.t.spent += n;
    c.t.spends++;
    this.push({ t: 'color', n: -n, color: c.color });
    this.log(`花 ${n} 风彩`);
    this.emit('spent', { amount: n, nth: c.t.spends });
  }

  gainBud(n) {
    this.tick();
    const got = Math.min(n, this.budCap - this.c.buds);
    if (got <= 0) return;
    this.c.buds += got;
    this.push({ t: 'bud', n: got, buds: this.c.buds });
    this.log(`得 ${got} 芽灯`);
  }

  spendBud(n) {
    this.tick();
    this.c.buds -= n;
    this.push({ t: 'bud', n: -n, buds: this.c.buds });
    this.log(`花 ${n} 芽灯`);
  }

  /** 开花是角色效果：格挡不吃敏捷，中毒不算用牌施加。芽灯不足时跳过。 */
  bloom(auto = false) {
    const { c } = this;
    if (c.buds < BLOOM.cost) { this.log('芽灯不足 3，没有开花'); return; }
    this.spendBud(BLOOM.cost);
    c.n.blooms++;
    c.t.blooms++;
    this.push({ t: 'bloom', auto });
    this.log(auto ? '回合结束，自动开花' : '立即开花');
    this.block(BLOOM.block);
    const target = this.living.reduce((a, b) => (!a || b.poison > a.poison ? b : a), null);
    if (target) this.addStatus(target, 'poison', BLOOM.poison);
    this.emit('bloom', { nth: c.n.blooms, auto });
  }

  gainEnergy(n) {
    this.tick();
    this.c.energy = Math.min(LIMITS.energy, this.c.energy + n);
    this.push({ t: 'energy', n, energy: this.c.energy });
    this.log(`得 ${n} 能量`);
  }

  gainStr(n) { this.stat('str', '力量', n); }
  gainDex(n) { this.stat('dex', '敏捷', n); }
  stat(key, name, n) {
    this.tick();
    this.p[key] = Math.min(LIMITS.stat, this.p[key] + n);
    this.push({ t: 'status', who: 'p', key, now: this.p[key], text: `${name} +${n}`, good: true });
    this.log(`得 ${n} ${name}`);
  }

  heal(n) {
    this.tick();
    const got = Math.min(n, this.run.maxHp - this.run.hp);
    this.run.hp += got;
    this.c.n.healed += got;
    this.push({ t: 'heal', who: 'p', n: got, hp: this.run.hp });
    this.log(`回复 ${got} 生命`);
  }

  addStatus(who, key, n, source) {
    this.tick();
    const name = { weak: '虚弱', vuln: '易伤', poison: '中毒' }[key];
    who[key] = Math.min(LIMITS.poison, who[key] + n);
    if (key === 'vuln') who.vulnFresh = true;
    this.push({ t: 'status', who: who === this.p ? 'p' : who.uid, key, now: who[key], text: `${name} +${n}`, good: false });
    this.log(who === this.p ? `${source}施加 ${n} 层${name}` : `${ENEMIES[who.id].name}得 ${n} 层${name}`);
  }

  draw(n) {
    const { c } = this;
    for (let i = 0; i < n; i++) {
      this.tick();
      if (c.hand.length >= LIMITS.hand) { this.log('手牌已满，停止抽牌'); return; }
      if (this.preview) {
        // 预览只知道会抽到几张，不看牌堆顺序，也不动随机数。
        if (this.unknown >= c.draw.length + c.discard.length + this.toDiscard) return; // 待弃的那张也会回到弃牌堆
        this.unknown++;
        c.hand.push({ uid: -this.unknown, id: null });
        continue;
      }
      if (!c.draw.length) {
        if (!c.discard.length) return;
        c.draw = shuffle(this.run, 'shuffle', c.discard);
        c.discard = [];
        this.push({ t: 'shuffle', n: c.draw.length });
        this.log('弃牌堆洗回抽牌堆');
      }
      const card = c.draw.pop();
      c.hand.push(card);
      this.push({ t: 'draw', uid: card.uid, card: { ...card } });
    }
  }

  make(id, n) {
    const { c, run } = this;
    const cards = [];
    for (let i = 0; i < n; i++) {
      this.tick();
      const card = { uid: run.nextUid++, id, up: false, src: null };
      cards.push({ card: { ...card }, to: c.hand.length < LIMITS.hand ? 'hand' : 'discard' });
      if (c.hand.length < LIMITS.hand) c.hand.push(card);
      else { c.discard.push(card); this.log(`手牌已满，“${CARDS[id].name}”进入弃牌堆`); }
    }
    this.push({ t: 'make', cards, text: `生成 ${n} 张${CARDS[id].name}` });
    this.log(`生成 ${n} 张“${CARDS[id].name}”`);
  }

  /* ---------- 触发队列 ---------- */

  listeners() {
    return [
      ...this.run.relics.map(self => ({ self, def: RELICS[self.id], v: {} })),
      ...this.c.powers.map(self => ({ self, def: CARDS[self.id], v: valsOf(CARDS[self.id], self.up), power: true })),
    ];
  }

  emit(type, data = {}, listeners = this.listeners()) {
    if (this.over) return;
    const depth = this.depth + 1;
    if (depth > LIMITS.depth) throw new LimitError('连锁触发过深，这一步已撤回');
    for (const l of listeners) {
      const fn = l.def.on?.[type];
      if (fn) this.queue.push({ fn, l, data, depth });
    }
    if (!this.body) this.drain();
  }

  drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length && !this.over) {
        const { fn, l, data, depth } = this.queue.shift();
        this.depth = depth;
        this.tick();
        fn(this, l.self, data, l.v);
      }
    } finally {
      this.draining = false;
      this.depth = 0;
    }
  }

  trigger(self) {
    const name = (RELICS[self.id] || CARDS[self.id]).name;
    this.push({ t: 'trigger', id: self.id });
    this.log(`“${name}”触发`);
  }

  nameOf(card) { return CARDS[card.id].name + (card.up ? '·已升级' : ''); }
  push(e) { this.ev.push(e); }
  log(text) {
    if (this.preview) return;
    this.c.log.push({ turn: this.c.turn, text });
    if (this.c.log.length > 80) this.c.log.shift();
  }
}

/** 一次伤害的四项口径：原始伤害、格挡吸收、实际失血、超出剩余生命的部分。 */
export function splitDamage(dmg, block, hp) {
  const absorbed = Math.min(block, dmg), lost = Math.min(hp, dmg - absorbed);
  return { dmg, absorbed, lost, over: dmg - absorbed - lost };
}
const hitText = h => `${h.dmg} 点伤害${h.absorbed ? `，格挡吸收 ${h.absorbed}` : ''}，失去 ${h.lost} 生命${h.over ? `，溢出 ${h.over}` : ''}`;

function clean(card) { delete card.letter; delete card.discount; }

/** 牌面写明的基数加值：本回合已花风彩、本场开花次数、敌方中毒总和。 */
export function baseBonus(c, e) {
  return (e.perSpent || 0) * c.t.spent
    + (e.perBloom ? Math.min(e.perBloom, c.n.blooms) : 0)
    + (e.perPoison ? Math.min(e.perPoison, c.enemies.reduce((s, k) => s + (k.hp > 0 ? k.poison : 0), 0)) : 0);
}

/** 附加效果的条件，执行与牌面提示共用。color 为打出前的风彩，牌面未指定目标时看场上任一敌人。 */
export function condition(c, e, card, { letter = !!card.letter, color = c.color, target = null } = {}) {
  if (e.once && card.once) return false;
  if (e.turnKey && c.t[e.turnKey]) return false;
  switch (e.cond) {
    case 'mailed': return c.t.mailed;
    case 'received': return c.t.received > 0;
    case 'letter': return letter;
    case 'color4': return color >= 4;
    case 'poisoned': return target ? target.poison > 0 : c.enemies.some(k => k.hp > 0 && k.poison > 0);
    default: throw new Error(`未知条件 ${e.cond}`);
  }
}

/** 蓄势之后那一击的单段数值，按当前力量、逆风与届时仍在的虚弱、易伤推算。 */
export function chargedHit(run, e) {
  const c = run.combat, moves = movesOf(e), op = moves[(e.move + 1) % moves.length].find(k => k.op === 'atk');
  if (!op) return null;
  const gust = [c.turn, c.turn + 1].filter(t => t >= ENEMY_GUST_ROUND).length;
  const vuln = c.player.vuln - (c.player.vulnFresh ? 0 : 1);
  return { n: attackDamage(op.n + e.str + gust, e.weak > 1, vuln > 0), t: op.t };
}

export function needsTarget(def) {
  const single = fx => fx.some(e =>
    (['hit', 'spendHit', 'budHit', 'weak', 'vuln', 'poison'].includes(e.op) && !e.all) || (e.then && single(e.then)) || (e.each && single(e.each)));
  return single(def.fx);
}

/* ---------- 只读预览 ---------- */

/** 不可打出时返回原因，可打出返回 null。 */
export function playBlocked(run, card) {
  const c = run.combat;
  if (!c || c.phase !== 'player') return '现在不能出牌';
  if (c.t.plays >= playLimit(run)) return `本回合已打满 ${playLimit(run)} 张牌`;
  const cost = cardCost(card);
  if (c.energy < cost) return `能量不足，还差 ${cost - c.energy} 点`;
  return null;
}

export function mailBlocked(run, card) {
  const c = run.combat;
  if (c.t.mailed || c.envelope) return '本回合已经寄过信了';
  if (CARDS[card.id].rarity === 'temp') return '临时牌不能寄出';
  if (card.letter) return '刚收到的来信，本回合不能再寄';
  return null;
}

/** 只复制战斗推演会改动的部分，牌组、地图等只读共享。 */
function previewCopy(run) {
  const c = run.combat;
  const each = list => list.map(k => ({ ...k }));
  return {
    ...run, relics: each(run.relics), potions: [...run.potions], rng: { ...run.rng },
    stats: { ...run.stats, damage: {}, mailed: {}, received: {} },
    combat: {
      ...c, player: { ...c.player }, enemies: each(c.enemies), hand: each(c.hand), powers: each(c.powers),
      draw: [...c.draw], discard: [...c.discard], exhaust: [...c.exhaust], limbo: [],
      envelope: c.envelope && { ...c.envelope }, t: { ...c.t }, n: { ...c.n }, next: { ...c.next }, log: [],
    },
  };
}

/** 敌人这次行动的实际数值：攻击换成计入力量、虚弱与易伤后的每段伤害，其余照行动表。seen 为 forecast 里这只敌人的推演。 */
export const shownMoves = (run, e, seen) => moveOf(e).map(op => (op.op === 'atk' ? { ...op, n: seen?.hits[0] ?? attackDamage(op.n + e.str, e.weak > 0, run.combat.player.vuln > 0) } : op));

/** 推演“现在结束回合”后敌方整轮的结果，并列出下回合开始时必定发生的失血。不包含下回合抽牌。 */
export function forecast(run) {
  const copy = previewCopy(run);
  const x = new Battle(copy, { preview: true });
  return finishForecast(x, run.hp);
}

function finishForecast(x, hpBefore) {
  const { run, c } = x;
  const from = x.ev.length;
  const start = Object.fromEntries(x.living.map(e => [e.uid, e.move]));
  if (!x.over) x.closeTurn();
  const braced = run.hp; // 回合末可能先回血，与敌方造成的失血分开报告。
  if (!x.over) x.enemyRound();
  const foes = {};
  for (const uid of Object.keys(start)) foes[uid] = { hits: [], through: 0, dies: false };
  for (const e of x.ev.slice(from)) {
    if (e.t === 'hurt' && e.who === 'p' && foes[e.by]) { foes[e.by].hits.push(e.dmg); foes[e.by].through += e.dmg - e.absorbed; }
    if (e.t === 'die' && foes[e.who]) foes[e.who].dies = true;
  }
  // 下回合开始先结逆风，再结中毒，都绕过格挡，因此与敌方攻击分开列出。
  const later = c.result ? { gust: 0, poison: 0 } : { gust: gustLoss(c.turn + 1), poison: c.player.poison };
  const dead = c.result === 'lose' || (!c.result && run.hp <= later.gust + later.poison);
  return { loss: braced - run.hp, healed: braced - hpBefore, later, dead, win: c.result === 'win', foes };
}

/**
 * 推演“做完这一步就结束回合”之后，下回合开始时必定成立的事：回手的信与费用、基础新抽、额外抽牌、能量与开场增益。
 * 只报张数，不看牌堆顺序。撑不到下回合或战斗已结束时返回 null。
 */
function outlook(state) {
  const x = new Battle(previewCopy(state), { preview: true }), { run } = x, c = run.combat;
  x.closeTurn();
  if (!x.over) x.enemyRound();
  if (x.over) return null;
  const was = { ...c.player };
  x.unknown = 0;
  x.beginTurn();
  if (x.over) return null;
  const letter = c.hand.find(k => k.letter);
  return {
    letter: letter ? { id: letter.id, up: letter.up, cost: cardCost(letter), cut: !!letter.discount } : null,
    draw: x.basic, extra: x.unknown - x.basic, energy: c.energy, block: c.player.block,
    str: c.player.str - was.str, dex: c.player.dex - was.dex, color: c.color, buds: c.buds,
  };
}

/** 现在就结束回合：敌方整轮的失血，加上下回合开场。 */
export const endPlan = run => { const after = forecast(run); return { after, dawn: after.dead || after.win ? null : outlook(run) }; };

/** 寄出一张牌再结束回合：即时触发、敌方整轮的失血，加上来信费用与下回合抽牌。不能寄时返回 { error }。 */
export function mailPlan(run, uid) {
  const v = previewAction(run, { type: 'mail', uid });
  if (!v.error) v.dawn = v.after.dead || v.after.win ? null : outlook(v.run);
  return v;
}

/** 推演打出一张牌（或寄出、用药）后的可见变化。 */
export function previewAction(run, action) {
  const copy = previewCopy(run);
  const x = new Battle(copy, { preview: true });
  try {
    if (action.type === 'play') x.play(action.uid, action.target);
    else if (action.type === 'mail') x.mail(action.uid);
    else x.potion(action.slot, action.target);
  } catch (e) {
    if (e instanceof RuleError || e instanceof LimitError) return { error: e.message };
    throw e;
  }
  const c = copy.combat;
  const out = {
    run: copy, unknown: x.unknown, win: c.result === 'win',
    energy: c.energy, color: c.color, buds: c.buds, discard: x.toDiscard, blooms: c.n.blooms - run.combat.n.blooms, block: c.player.block, heal: copy.hp - run.hp,
    str: c.player.str - run.combat.player.str, dex: c.player.dex - run.combat.player.dex,
    next: { energy: c.next.energy - run.combat.next.energy, draw: c.next.draw - run.combat.next.draw },
    made: Object.entries([...c.hand, ...c.discard].filter(k => k.id && CARDS[k.id].rarity === 'temp' && k.uid >= run.nextUid)
      .reduce((m, k) => ({ ...m, [k.id]: (m[k.id] || 0) + 1 }), {})),
    foes: c.enemies.map((e, i) => {
      const old = run.combat.enemies[i];
      return { uid: e.uid, lost: old.hp - e.hp, hp: e.hp, absorbed: old.block - e.block, dead: e.hp <= 0, vuln: e.vuln - old.vuln, weak: e.weak - old.weak, poison: e.poison - old.poison, crossed: e.pending && !old.pending };
    }),
  };
  out.after = out.win ? { loss: 0, healed: 0, later: { gust: 0, poison: 0 }, dead: false, win: true, foes: {} } : finishForecast(new Battle(previewCopy(copy), { preview: true }), copy.hp);
  return out;
}
