// 战斗界面。规则结果先提交，动画只回放事件，随时可以跳到最终状态。
import { BLOOM, CARDS, CHARACTERS } from '../data/cards.js';
import { ENEMIES, moveOf, phaseLine } from '../data/enemies.js';
import { POTIONS } from '../data/potions.js';
import { attackDamage, cardCost, chargedHit, drawQuota, forecast, mailBlocked, needsTarget, playBlocked, playLimit, previewAction, ENEMY_GUST_ROUND, PLAYER_GUST_TURN } from '../core/combat.js';
import { describe, formula, liveContext } from '../core/describe.js';
import { ACTORS } from '../art/actors.js';
import { DECKS, SCENES } from '../art/scenes.js';
import { icon } from '../art/icons.js';
import { $, $$, btn, cardClass, cardFace, cardLabel, esc, textHtml, topbar } from './view.js';

const STATUS = [['str', '力量', 1], ['dex', '敏捷', 1], ['weak', '虚弱', 0], ['vuln', '易伤', 0], ['poison', '中毒', 0]];
const chips = who => STATUS.filter(([k]) => who[k] > 0).map(([k, n, good]) => `<button class="chip ${good ? 'good' : 'bad'}" data-do="term" data-term="${n}" aria-label="${n} ${who[k]} 层"><span class="full">${n}</span><span class="abbr">${n === '中毒' ? '毒' : n[0]}</span> ${who[k]}</button>`).join('');

const bars = (hp, max, block, line = 0) => `<div class="hpbar" role="img" aria-label="生命 ${hp}/${max}，格挡 ${block}"><i style="width:${(hp / max) * 100}%"></i>${line ? `<em class="line" style="left:${(line / max) * 100}%"></em>` : ''}<span>${hp}/${max}</span></div>
  <div class="shield${block ? '' : ' none'}">${icon('block')}<b>${block}</b></div>`;

function moveText(op) {
  return { charge: () => '蓄势，下一次必定打出后面的攻击', atk: () => `攻击 ${op.n}${op.t > 1 ? ` × ${op.t}` : ''}`, block: () => `格挡 ${op.n}`, str: () => `力量 +${op.n}`, weak: () => `给你虚弱 ${op.n}`, vuln: () => `给你易伤 ${op.n}`, poison: () => `给你中毒 ${op.n}` }[op.op]();
}

/** 敌人意图：攻击数字取自整轮推演，已计入中毒、力量、虚弱与易伤。 */
function intentHtml(run, e, seen) {
  if (seen?.dies) return `<span class="it doom">${icon('debuff')}<b>行动前倒下</b></span>`;
  const hits = seen?.hits || [];
  return moveOf(e).map(op => {
    if (op.op === 'charge') {
      const next = chargedHit(run, e);
      return `<span class="it charge">${icon('charge')}<b>蓄势<small>下次 ${next.n}${next.t > 1 ? `×${next.t}` : ''}</small></b></span>`;
    }
    if (op.op === 'atk') return `<span class="it atk">${icon('atk')}<b>${hits[0] ?? attackDamage(op.n + e.str, e.weak > 0, run.combat.player.vuln > 0)}${op.t > 1 ? `<small>×${op.t}</small>` : ''}</b></span>`;
    if (op.op === 'block') return `<span class="it def">${icon('block')}<b>${op.n}</b></span>`;
    if (op.op === 'str') return `<span class="it buff">${icon('buff')}<b>力+${op.n}</b></span>`;
    return `<span class="it hex">${icon('debuff')}<b>${{ weak: '虚弱', vuln: '易伤', poison: '中毒' }[op.op]}${op.n}</b></span>`;
  }).join('');
}

/** 同名的两只加上左右，便于区分目标。 */
export function foeName(c, e) {
  const same = c.enemies.filter(k => k.id === e.id);
  return ENEMIES[e.id].name + (same.length > 1 ? (same[0] === e ? '·左' : '·右') : '');
}

const wait = ms => new Promise(r => setTimeout(r, ms));

export class CombatView {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.sel = null;
    this.token = 0;
    this.playing = null;
    this.guard = 0;
  }

  get run() { return this.app.run; }
  get calm() { return this.app.calm; }
  get res() { return CHARACTERS[this.run.char].res; }
  /** 强制续选时按选牌那一刻的快照展示手牌、牌堆与资源。规则状态本身仍停在出牌之前。 */
  get view() {
    const c = this.run.combat, held = c.pending;
    if (!held) return c;
    const { hand, energy, color, buds, plays, draw, discard, exhaust } = held;
    return { ...c, hand, energy, color, buds, draw, discard, exhaust, t: { ...c.t, plays } };
  }
  get hand() { return this.view.hand; }

  mount() {
    const { run } = this;
    this.app.paint(`<main class="screen combat act${run.act}">
      <div class="backdrop" data-scene="act${run.act}">${SCENES[run.act]}</div>
      <div class="topwrap"></div>
      <section class="stage" aria-label="甲板">${DECKS[run.act]}
        <div class="actor hero" data-who="p"><div class="fig">${ACTORS[run.char]}</div><div class="under"></div></div>
        <div class="foes${run.combat.enemies.length > 1 ? ' many' : ''}">${run.combat.enemies.map(e => `<div class="actor foe ${run.combat.kind}${ENEMIES[e.id].small ? ' little' : ''}" data-foe="${e.id}" data-who="${e.uid}" data-do="target" data-uid="${e.uid}">
          <button class="intent" data-do="foe" data-uid="${e.uid}"></button>
          <button class="fig" data-do="target" data-uid="${e.uid}">${ACTORS[e.id]}</button><div class="under"></div></div>`).join('')}</div>
        <div class="banner" aria-hidden="true"></div>
      </section>
      <section class="strip" aria-live="polite"></section>
      <section class="left"></section>
      <section class="handwrap"><div class="hand" role="group" aria-label="手牌"></div></section>
      <section class="right"></section>
    </main>`);
    this.sel = null;
    this.update();
    this.banner(`第 ${run.combat.turn} 回合`);
  }

  actor(who) { return $(`.actor[data-who="${who}"]`, this.root); }

  /* ---------- 状态到界面 ---------- */

  update() {
    const { run } = this;
    if (!run.combat || !$('.combat', this.root)) return;
    $('.topwrap', this.root).innerHTML = topbar(run);
    $('.combat', this.root).classList.toggle('turned', run.combat.enemies.some(e => e.phase));
    this.seen = forecast(run);
    this.renderActors();
    this.renderHand();
    this.renderSides();
    this.renderStrip();
  }

  renderActors() {
    const { run } = this, c = run.combat;
    $('.under', this.actor('p')).innerHTML = `<div class="fname">${CHARACTERS[run.char].name}</div><div class="bars">${bars(run.hp, run.maxHp, c.player.block)}</div><div class="chips">${chips(c.player)}${c.powers.length ? `<button class="chip power" data-do="powers" aria-label="生效中的能力 ${c.powers.length} 张"><span class="full">能力</span><span class="abbr">能</span> ${c.powers.length}</button>` : ''}</div>`;
    Object.assign(this.actor('p').dataset, { buds: this.view.buds, color: this.view.color });
    for (const e of c.enemies) {
      const el = this.actor(e.uid), def = ENEMIES[e.id], name = foeName(c, e);
      el.classList.toggle('gone', e.hp <= 0);
      if (e.hp <= 0) continue;
      $('.under', el).innerHTML = `<div class="fname">${{ elite: '<span class="rank">精英</span>', boss: '<span class="rank">首领</span>' }[def.tier] || ''}${name}</div><div class="bars">${bars(e.hp, e.maxHp, e.block, def.phase && !e.phase ? phaseLine(e) : 0)}</div><div class="chips">${chips(e)}${e.pending ? '<button class="chip turn" data-do="term" data-term="变招">将变招</button>' : ''}</div>`;
      el.classList.toggle('phase2', !!e.phase);
      const it = $('.intent', el), seen = this.seen.foes[e.uid];
      it.innerHTML = intentHtml(run, e, seen);
      it.setAttribute('aria-label', `${name}的意图：${moveOf(e).map(moveText).join('，')}。预计让你失去 ${seen?.through || 0} 生命。点开看完整行动`);
      $('.fig', el).setAttribute('aria-label', `选择目标：${name}，生命 ${e.hp}/${e.maxHp}，格挡 ${e.block}`);
    }
    // 状态签行数不同也要踩在同一条线上：按最高的一份补齐信息区。
    const stage = $('.stage', this.root), under = $$('.actor:not(.gone) .under', this.root);
    stage.style.removeProperty('--under');
    stage.style.setProperty('--under', `${Math.max(...under.map(u => u.offsetHeight))}px`);
  }

  renderHand() {
    const { run } = this, c = this.view, hand = $('.hand', this.root), choosing = !!c.pending;
    hand.style.setProperty('--n', c.hand.length);
    const live = liveContext(run);
    const keep = new Set(c.hand.map(k => String(k.uid)));
    for (const el of $$('.card', hand)) if (!keep.has(el.dataset.uid)) el.remove();
    let fresh = 0;
    c.hand.forEach((card, i) => {
      let el = $(`.card[data-uid="${card.uid}"]`, hand);
      if (!el) {
        el = document.createElement('button');
        el.dataset.uid = card.uid;
        el.dataset.do = 'card';
        if (!this.calm) { el.classList.add('deal'); el.style.setProperty('--d', `${fresh++ * 45}ms`); }
        el.addEventListener('animationend', () => el.classList.remove('deal'), { once: true });
      }
      const dealing = el.classList.contains('deal');
      const why = choosing ? null : playBlocked(run, card);
      el.className = `${cardClass(card)}${why ? ' dim' : ''}${dealing ? ' deal' : ''}${this.sel?.uid === card.uid ? ' picked' : ''}`;
      el.style.setProperty('--i', i - (c.hand.length - 1) / 2);
      const face = cardFace(card, live);
      if (el._face !== face) { el.innerHTML = face; el._face = face; }
      el.setAttribute('aria-label', `${cardLabel(card, live)}${why ? `。${why}` : ''}`);
      el.setAttribute('aria-pressed', this.sel?.uid === card.uid);
      if (hand.children[i] !== el) hand.insertBefore(el, hand.children[i] || null);
    });
  }

  renderSides() {
    const { run, res } = this, c = this.view, { cap } = res, have = c[res.key], blooming = res.key === 'buds' && have >= BLOOM.cost;
    const canMail = !c.envelope && !c.t.mailed;
    $('.left', this.root).innerHTML = `
      <div class="energy" title="能量" aria-label="能量 ${c.energy}${c.next.energy ? `，下回合多 ${c.next.energy}` : ''}"><b>${c.energy}</b><span>${c.next.energy ? `下回合+${c.next.energy}` : '能量'}</span></div>
      <button class="colors ${res.key}${blooming ? ' ripe' : ''}" data-do="term" data-term="${res.name}" aria-label="${res.name} ${have}/${cap}${blooming ? '，回合结束时会自动开花' : ''}"><span class="pips">${Array.from({ length: cap }, (_, i) => `<i class="${i < have ? 'on' : ''}" style="--h:${i}"></i>`).join('')}</span><b>${res.name} ${have}/${cap}${blooming ? '<small>回合末开花</small>' : ''}</b></button>
      <button class="mailbox${c.envelope ? ' full' : ''}${this.sel?.uid && canMail && !c.pending ? ' ready' : ''}" data-do="mail" aria-label="${c.envelope ? `信封里是${CARDS[c.envelope.id].name}，下回合回到手里` : canMail ? '寄出选中的牌' : '本回合已寄过信'}">${icon('letter')}<span>${c.envelope ? `<b>${CARDS[c.envelope.id].name}</b><small>明天回手${(c.n.receives + 1) % 2 === 0 ? '，减 1 费' : ''}<br>新抽 ${Math.max(0, drawQuota(run, c.turn + 1) - 1) + c.next.draw} 张</small>` : `<b>${canMail ? '寄给明天' : '今日已寄'}</b><small>${(c.n.receives + 1) % 2 === 0 ? '下封减 1 费' : '下封不减费'}</small>`}</span></button>`;
    const left = playLimit(run) - c.t.plays;
    $('.right', this.root).innerHTML = `
      <div class="piles"><button data-do="pile" data-pile="draw" aria-label="抽牌堆 ${c.draw.length} 张">抽 <b>${c.draw.length}</b></button><button data-do="pile" data-pile="discard" aria-label="弃牌堆 ${c.discard.length} 张">弃 <b>${c.discard.length}</b></button><button data-do="pile" data-pile="exhaust" aria-label="消耗牌堆 ${c.exhaust.length} 张">耗 <b>${c.exhaust.length}</b></button><button data-do="log" aria-label="战斗记录">记录</button></div>
      ${left <= 5 ? `<small class="limit">本回合还能打 ${left} 张</small>` : ''}
      <button class="btn end" data-do="endTurn"><b>结束回合</b><small>第 ${c.turn} 回合</small></button>`;
  }

  lossText(f, prefix) {
    if (f.win) return `<b class="safe">${prefix}敌人会先倒下</b>`;
    if (f.dead) return `<b class="lethal">${prefix}会被击倒</b>`;
    const later = [f.later.gust && `逆风失去 ${f.later.gust}`, f.later.poison && `中毒失去 ${f.later.poison}`].filter(Boolean);
    const heal = f.healed > 0 ? `先回复 ${f.healed}，` : '';
    const each = Object.entries(f.foes || {}).filter(([, v]) => v.through);
    const split = each.length > 1 ? `<i class="split">（${each.map(([uid, v]) => `${foeName(this.run.combat, this.run.combat.enemies.find(e => e.uid === Number(uid)))} ${v.through}`).join('，')}）</i>` : '';
    const now = f.loss ? `失去 ${f.loss} 生命` : later.length ? '攻击不会失血' : '不会失血';
    return `<b class="${f.loss || later.length ? 'loss' : 'safe'}">${prefix}${heal}${now}${split}${later.length ? `，下回合开始再因${later.join('、')}` : ''}</b>`;
  }

  renderStrip() {
    const el = $('.strip', this.root), { run, sel } = this, c = run.combat;
    el.classList.toggle('open', !!sel);
    $('.combat', this.root).classList.toggle('aiming', !!sel && this.selNeedsTarget());
    if (c.pending) {
      const card = sel && this.hand.find(k => k.uid === sel.uid), name = CARDS[c.hand.find(k => k.uid === c.pending.action.uid).id].name;
      el.innerHTML = `<div class="info"><h3>${name}<small>${card ? `弃掉“${CARDS[card.id].name}”` : '选 1 张手牌弃掉'}</small>${card ? '<button class="more" data-do="cardInfo">详情</button>' : ''}</h3><p>${card ? textHtml(describe(card.id, card.up, liveContext(run, null, card))) : '抽到的牌已经在手里。选好后一起结算，不能取消。'}</p></div>
        <div class="acts">${btn('弃掉这张', 'confirm', { cls: 'gold', off: card ? null : '先选一张手牌' })}</div>`;
      el.classList.add('open');
      return;
    }
    if (!sel) {
      let tip = '选一张牌查看效果。';
      if (!this.app.prefs.helped) tip = c.turn === 1 ? '先看对面头顶的意图，再决定出击还是先格挡。' : c.turn === 2 ? '眼下用不上的牌，可以选中后“寄给明天”。' : tip;
      if (c.buds >= BLOOM.cost) tip = '回合结束时会自动开花，格挡已经算在内。';
      if (c.turn >= PLAYER_GUST_TURN - 2) tip = '逆风渐起：第 26 回合起，每回合开始会失去越来越多生命。';
      else if (c.turn >= ENEMY_GUST_ROUND - 1) tip = '逆风渐起：第 16 轮起，敌人每次行动前得 1 力量。';
      el.innerHTML = `<p>${this.lossText(this.seen, '现在结束回合：')}<span>${tip}</span></p>`;
      return;
    }
    if (sel.slot !== undefined) {
      const def = POTIONS[run.potions[sel.slot]];
      const why = def.blocked?.(run);
      const v = why ? null : previewAction(run, { type: 'potion', slot: sel.slot, target: this.target() });
      el.innerHTML = `<div class="info"><h3>${def.name}</h3><p>${def.text}</p><p class="calc">${why || this.effectText(v)}</p></div>
        <div class="acts">${this.playButton('使用', why)}${btn('丢弃', 'dropPotion', { cls: 'quiet', data: `data-slot="${sel.slot}"` })}${btn('收起', 'cancel', { cls: 'quiet' })}</div>`;
      return;
    }
    const card = c.hand.find(k => k.uid === sel.uid), def = CARDS[card.id];
    const target = this.target();
    const foe = c.enemies.find(e => e.uid === target);
    const why = playBlocked(run, card), noMail = mailBlocked(run, card);
    const v = why ? null : previewAction(run, { type: 'play', uid: card.uid, target });
    const live = liveContext(run, needsTarget(def) ? foe : null, card), sums = formula(card.id, card.up, live);
    el.innerHTML = `<div class="info"><h3>${def.name}${card.up ? '<i class="gild">已升级</i>' : ''}<small>${cardCost(card)} 费${card.letter ? ' · 来信' : ''}</small><button class="more" data-do="cardInfo" aria-label="查看${def.name}详情">详情</button></h3>
      <p class="cardtext">${textHtml(describe(card.id, card.up, live))}</p>${sums.length ? `<p class="sum">${sums.join('；')}</p>` : ''}
      <p class="calc">${why || this.effectText(v)}</p></div>
      <div class="acts">${this.playButton('打出', why)}${btn('寄给明天', 'mail', { cls: 'mint', off: noMail })}${btn('收起', 'cancel', { cls: 'quiet' })}</div>`;
  }

  playButton(label, why) {
    const many = this.selNeedsTarget() && this.run.combat.enemies.filter(e => e.hp > 0).length > 1;
    return many && !why ? '<span class="aim">点选敌人</span>' : btn(label, 'confirm', { cls: 'gold', off: why });
  }

  effectText(v) {
    if (!v) return '';
    if (v.error) return esc(v.error);
    const { run } = this, out = [];
    for (const f of v.foes) {
      const name = foeName(run.combat, run.combat.enemies.find(e => e.uid === f.uid));
      if (f.dead && f.lost) out.push(`${name}倒下`);
      else if (f.lost || f.absorbed > 0) out.push(`${name}失去 ${f.lost}，余 ${f.hp}${f.absorbed > 0 ? `（格挡吸收 ${f.absorbed}）` : ''}`);
      if (!f.dead && f.vuln > 0) out.push(`易伤 +${f.vuln}`);
      if (!f.dead && f.weak > 0) out.push(`虚弱 +${f.weak}`);
      if (!f.dead && f.poison > 0) out.push(`中毒 +${f.poison}`);
      if (f.crossed) out.push(`${name}将变招`);
    }
    const gain = v.block - run.combat.player.block, color = v.color - run.combat.color;
    const buds = v.buds - run.combat.buds;
    if (v.blooms) out.push(`开花 ${v.blooms} 次`);
    if (gain) out.push(`格挡 +${gain}`);
    if (buds) out.push(`芽灯 ${buds > 0 ? '+' : ''}${buds}（余 ${v.buds}，回合末${v.buds >= BLOOM.cost ? '会' : '不会'}开花）`);
    if (color) out.push(`风彩 ${color > 0 ? '+' : ''}${color}（余 ${v.color}）`);
    if (v.str) out.push(`力量 +${v.str}`);
    if (v.dex) out.push(`敏捷 +${v.dex}`);
    for (const [id, n] of Object.entries(v.made)) out.push(`${CARDS[id].name} +${n}`);
    if (v.next.energy) out.push(`下回合能量 +${v.next.energy}`);
    if (v.next.draw) out.push(`下回合多抽 ${v.next.draw}`);
    if (v.heal > 0) out.push(`生命 +${v.heal}`);
    if (v.unknown) out.push(`抽 ${v.unknown} 张（打出后揭晓）`);
    if (v.discard) out.push(`再选 ${v.discard} 张弃掉`);
    return `${out.length ? `${out.join('，')}。` : ''}${v.win ? '<b class="safe">战斗胜利</b>' : this.lossText(v.after, '打完就结束回合：')}`;
  }

  /* ---------- 选择 ---------- */

  selNeedsTarget() {
    const { sel, run } = this;
    if (!sel || run.combat.pending) return false;
    if (sel.slot !== undefined) return POTIONS[run.potions[sel.slot]].target;
    return needsTarget(CARDS[run.combat.hand.find(k => k.uid === sel.uid).id]);
  }
  target() {
    const alive = this.run.combat.enemies.filter(e => e.hp > 0);
    return (alive.find(e => e.uid === this.aimed) || alive[0]).uid;
  }
  select(sel) {
    this.sel = sel;
    this.renderHand();
    this.renderSides();
    this.renderStrip();
  }
  toggleCard(uid) { this.select(this.sel?.uid === uid ? null : { uid }); }
  confirm(target = this.target()) {
    const { sel } = this;
    if (!sel) return;
    if (this.run.combat.pending) { this.app.dispatch({ type: 'choose', uid: sel.uid }); return; }
    if (sel.slot !== undefined) this.app.dispatch({ type: 'potion', slot: sel.slot, target });
    else this.app.dispatch({ type: 'play', uid: sel.uid, target });
  }

  /* ---------- 回放 ---------- */

  /** 播放一次动作产生的事件，结束或被跳过后调用 done。 */
  async play(ev, action, done) {
    const token = ++this.token;
    const live = () => token === this.token;
    const ghost = action.uid && $(`.card[data-uid="${action.uid}"]`, this.root);
    const over = !this.run.combat;
    this.sel = null;
    let finished = false;
    this.playing = { blocking: action.type === 'endTurn' || over, finish: () => { if (finished) return; finished = true; this.token++; this.playing = null; this.root.removeAttribute('aria-busy'); done(); } };
    const { finish } = this.playing;
    if (this.playing.blocking) this.root.setAttribute('aria-busy', 'true');
    if (this.calm) { finish(); this.summary(ev); return; }
    if (ghost) this.fly(ghost, action.type === 'mail' ? $('.mailbox', this.root) : action.type === 'choose' ? $('.right', this.root) : $('.stage', this.root));
    if (!over && action.type !== 'endTurn') {
      this.renderHand(); this.renderSides(); this.seen = forecast(this.run); this.renderStrip();
    } else if (action.type === 'endTurn') {
      for (const c of $$('.hand .card', this.root)) c.classList.add('leave');
      $('.right .end', this.root)?.setAttribute('disabled', '');
      $('.strip', this.root).innerHTML = '<p><b>对面行动中……</b><span>点任意处可以跳过动画。</span></p>';
      $('.strip', this.root).classList.remove('open');
    }
    if (action.type === 'play') await wait(120);
    let lunged = false;
    for (const e of ev) {
      if (!live()) return;
      if (e.t === 'play' && e.kind === 'attack') lunged = false;
      if (e.t === 'enemyAct') { await wait(140); if (live()) this.lunge(e.uid); await wait(170); }
      else if (e.t === 'hurt') {
        if (e.who !== 'p' && !lunged && !e.direct) { this.lunge('p'); lunged = true; await wait(110); if (!live()) return; }
        this.hit(e);
        await wait(110);
      } else if (e.t === 'block') { this.setBlock(e.who, e.block); this.float(e.who, `格挡 +${e.n}`, 'shieldup'); await wait(70); }
      else if (e.t === 'status') { this.float(e.who, e.text, e.good ? 'good' : 'bad'); await wait(110); }
      else if (e.t === 'heal') { this.setHp('p', e.hp); this.float('p', `+${e.n}`, 'good'); await wait(120); }
      else if (e.t === 'bloom') { this.bloom(); await wait(260); }
      else if (e.t === 'bud') { const hero = this.actor('p'); if (hero) hero.dataset.buds = e.buds; }
      else if (e.t === 'color') { const hero = this.actor('p'); if (hero) hero.dataset.color = e.color; }
      else if (e.t === 'die') { this.actor(e.who)?.classList.add('dying'); await wait(320); }
      else if (e.t === 'trigger') this.glow(e.id);
      else if (e.t === 'phase') { this.actor(e.uid)?.classList.add('phase2'); $('.combat', this.root).classList.add('turned'); this.banner(e.title); await wait(620); }
      else if (e.t === 'turn') { this.banner(`第 ${e.turn} 回合`); await wait(120); break; }
    }
    if (over) await wait(260);
    if (live()) finish();
  }

  /** 减少动态时保留数字反馈。 */
  summary(ev) {
    const sum = {};
    for (const e of ev) if (e.t === 'hurt') sum[e.who] = (sum[e.who] || 0) + e.lost;
    for (const [who, n] of Object.entries(sum)) if (n && this.actor(who)) this.float(who, `−${n}`, 'dmg still');
  }

  skip() { this.playing?.finish(); }

  fly(el, to) {
    if (!to) return;
    const a = el.getBoundingClientRect(), b = to.getBoundingClientRect(), copy = el.cloneNode(true);
    copy.className = `${el.className} ghost`;
    copy.removeAttribute('data-do');
    Object.assign(copy.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.append(copy);
    const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
    copy.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(6deg)`, opacity: 0.1 }], { duration: 260, easing: 'cubic-bezier(.4,0,.6,1)' })
      .finished.catch(() => {}).then(() => copy.remove());
  }
  lunge(who) {
    const fig = $('.fig', this.actor(who) || document.createElement('i')), dir = who === 'p' ? 1 : -1;
    fig?.animate([{ transform: 'none' }, { transform: `translateX(${-10 * dir}px) rotate(${-3 * dir}deg)`, offset: 0.35 }, { transform: `translateX(${34 * dir}px) rotate(${4 * dir}deg)`, offset: 0.65 }, { transform: 'none' }], { duration: 370, easing: 'ease-out' });
  }
  hit(e) {
    const el = this.actor(e.who);
    if (!el) return;
    this.setHp(e.who, e.hp);
    this.setBlock(e.who, e.block);
    const dir = e.who === 'p' ? -1 : 1;
    $('.fig', el).animate([{ transform: 'none', filter: 'brightness(1.35)' }, { transform: `translateX(${12 * dir}px)` }, { transform: 'none', filter: 'none' }], { duration: 160 });
    if (e.absorbed) this.float(e.who, `挡下 ${e.absorbed}`, 'shieldup');
    if (e.lost || !e.absorbed) this.float(e.who, `−${e.lost}`, 'dmg');
  }
  /** 开花：帽檐的芽灯依次亮起，花瓣从脚边散开。 */
  bloom() {
    const el = this.actor('p');
    if (!el) return;
    this.float('p', '开花', 'good');
    el.classList.remove('blooming');
    void el.offsetWidth;
    el.classList.add('blooming');
    setTimeout(() => el.classList.remove('blooming'), 900);
  }
  setHp(who, hp) {
    const bar = $('.hpbar', this.actor(who) || document.createElement('i'));
    if (!bar) return;
    const max = Number($('span', bar).textContent.split('/')[1]);
    $('span', bar).textContent = `${hp}/${max}`;
    $('i', bar).style.width = `${(hp / max) * 100}%`;
    if (who === 'p') { const t = $('[data-hp]', this.root); if (t) t.textContent = hp; }
  }
  setBlock(who, n) {
    const s = $('.shield', this.actor(who) || document.createElement('i'));
    if (s) { s.classList.toggle('none', !n); $('b', s).textContent = n; }
  }
  float(who, text, cls) {
    const el = this.actor(who);
    if (!el) return;
    const f = document.createElement('span');
    f.className = `float ${cls}`;
    f.textContent = text;
    f.style.setProperty('--x', `${($$('.float', el).length % 3 - 1) * 26}px`);
    el.append(f);
    setTimeout(() => f.remove(), 900);
  }
  glow(id) {
    const el = $(`[data-relic="${id}"]`, this.root);
    el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 320 });
  }
  banner(text) {
    const b = $('.banner', this.root);
    if (!b || this.calm) return;
    b.textContent = text;
    b.getAnimations().forEach(a => a.cancel());
    b.animate([{ opacity: 0, transform: 'translate(-50%,8px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,-8px)' }], { duration: 900 });
  }
}
export { moveText };
