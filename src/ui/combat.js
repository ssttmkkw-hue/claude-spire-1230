// 战斗界面。规则结果先提交，动画只回放事件，随时可以跳到最终状态。
import { BLOOM, CARDS, CHARACTERS } from '../data/cards.js';
import { ENEMIES, phaseLine } from '../data/enemies.js';
import { ACTS } from '../data/acts.js';
import { POTIONS } from '../data/potions.js';
import { RELICS } from '../data/relics.js';
import { cardCost, chargedHit, drawQuota, endPlan, forecast, mailBlocked, mailPlan, needsTarget, playBlocked, playLimit, previewAction, shownMoves, ENEMY_GUST_ROUND, PLAYER_GUST_TURN } from '../core/combat.js';
import { describe, formula, liveContext, moveText } from '../core/describe.js';
import { ACTORS } from '../art/actors.js';
import { DECKS, SCENES } from '../art/scenes.js';
import { icon } from '../art/icons.js';
import { $, $$, btn, coachHtml, cardClass, cardFace, cardLabel, cardName, esc, holdFocus, textHtml, topbar } from './view.js';
import { digest, opening, record } from './ledger.js';
import { MS, Timeline } from './timeline.js';
import { Effects } from './effects.js';
import { nextTip, STATUS } from './guide.js';
import { droop, fall, MOVES, recoil, stance, strike, transform } from './motion.js';

// 状态签只展示，不单独接收点按：手机上它们太小、挨得太近。整块信息区是一个按钮，点开列出全部状态。
const chips = who => STATUS.filter(([k]) => who[k] > 0).map(([k, n, good]) => `<span class="chip ${good ? 'good' : 'bad'}" data-term="${n}"><span class="full">${n}</span><span class="abbr">${n === '中毒' ? '毒' : n[0]}</span> ${who[k]}</span>`).join('');

const BARS = `<span class="fname"></span><span class="bars"><span class="hpbar" role="img"><i></i><u></u><em class="line"></em><span></span></span><span class="shield none">${icon('block')}<b>0</b></span></span><span class="chips"></span>`;

/** 敌人意图：攻击数字取自整轮推演，已计入中毒、力量、虚弱与易伤。 */
function intentHtml(run, e, seen) {
  if (seen?.dies) return `<span class="it doom">${icon('debuff')}<b>行动前倒下</b></span>`;
  return shownMoves(run, e, seen).map(op => {
    if (op.op === 'charge') {
      const next = chargedHit(run, e);
      return `<span class="it charge">${icon('charge')}<b>蓄势<small>下次 ${next.n}${next.t > 1 ? `×${next.t}` : ''}</small></b></span>`;
    }
    if (op.op === 'atk') return `<span class="it atk">${icon('atk')}<b>${op.n}${op.t > 1 ? `<small>×${op.t}</small>` : ''}</b></span>`;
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

/** 一次回合结束的失血，压成按钮上放得下的几个字。 */
function brief(f, short = false) {
  if (f.win) return '<b class="safe">敌人先倒下</b>';
  if (f.dead) return '<b class="lethal">会被击倒</b>';
  const later = f.later.gust + f.later.poison;
  if (!f.loss) return later ? `<b class="loss">开场失去 ${later}</b>` : '<b class="safe">不失血</b>';
  return `<b class="loss">失去 ${f.loss}</b>${later && !short ? `<small class="later">开场再失 ${later}</small>` : ''}`;
}

/** 逐个控件比对，只换内容变了的那几个。回放时每条事件都会走到这里，整块重写会让手机反复重排。 */
function patch(box, parts) {
  const html = parts.filter(Boolean), old = box._parts || [];
  if (old.length !== html.length) box.innerHTML = html.join('');
  else html.forEach((h, i) => { if (h !== old[i]) box.children[i].outerHTML = h; });
  box._parts = html;
}

export class CombatView {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.sel = null;
    this.playing = null;
    this.guard = 0;
    this.fx = new Effects(root);
    this.lines = new Set(); // 还有画面没收尾的时间线
    this.shown = null; // 回放期间画面所处的那一刻
    this.last = ''; // 上一步的结果，留在说明栏里
  }

  get run() { return this.app.run; }
  get face() { return this.shown || this.run; }
  get calm() { return this.app.calm; }
  get res() { return CHARACTERS[this.run.char].res; }
  /** 强制续选时按选牌那一刻的快照展示手牌、牌堆与资源。规则状态本身仍停在出牌之前。 */
  get view() {
    const c = this.face.combat, held = c.pending;
    if (!held) return c;
    const { hand, energy, color, buds, plays, draw, discard, exhaust } = held;
    return { ...c, hand, energy, color, buds, draw, discard, exhaust, t: { ...c.t, plays } };
  }
  get hand() { return this.view.hand; }

  /** ev 为开战事件，给出时从双方就位开始回放；读档直接呈现当前局面。 */
  mount(ev = null) {
    const { run } = this, fresh = ev?.length && !run.combat.pending;
    this.flush();
    this.sel = null; this.aimed = null; this.last = '';
    this.app.paint(`<main class="screen combat act${run.act}">
      <div class="backdrop" data-scene="act${run.act}">${SCENES[run.act]}</div>
      <h1 class="sr">${ACTS[run.act - 1].name}，${{ normal: '普通战', elite: '精英战', boss: '首领战' }[run.combat.kind]}</h1>
      <div class="topwrap"></div>
      <section class="stage" aria-label="甲板">${DECKS[run.act]}
        <div class="actor hero" data-who="p" data-do="status"><div class="fig">${ACTORS[run.char]}</div><button class="under" data-do="status">${BARS}</button></div>
        <div class="foes${run.combat.enemies.length > 1 ? ' many' : ''}">${run.combat.enemies.map(e => `<div class="actor foe ${run.combat.kind}${ENEMIES[e.id].small ? ' little' : ''}" data-foe="${e.id}" data-who="${e.uid}" data-do="target" data-uid="${e.uid}">
          <button class="intent" data-do="foe" data-uid="${e.uid}"></button>
          <button class="fig" data-do="target" data-uid="${e.uid}">${ACTORS[e.id]}</button><div class="under">${BARS}</div></div>`).join('')}</div>
        <div class="banner" aria-hidden="true"></div>
      </section>
      <section class="strip" aria-live="polite"></section>
      <section class="left"></section>
      <section class="handwrap"><div class="hand" role="group" aria-label="手牌"></div></section>
      <section class="right"></section>
    </main>`);
    if (fresh) {
      const from = opening(run);
      this.shown = from;
      this.update();
      this.play(from, ev, { type: 'travel' }, () => this.update());
    } else this.update();
  }

  actor(who) { return $(`.actor[data-who="${who}"]`, this.root); }

  /* ---------- 状态到界面 ---------- */

  update() {
    const { run } = this;
    if (!run?.combat || !$('.combat', this.root)) return;
    holdFocus(this.root, () => {
      this.renderTop();
      this.seen = forecast(run);
      this.renderActors();
      this.renderIntents();
      this.renderHand();
      this.renderSides();
      this.renderStrip();
    });
  }

  renderTop() {
    $('.topwrap', this.root).innerHTML = topbar(this.face);
    $('.combat', this.root).classList.toggle('turned', this.face.combat.enemies.some(e => e.phase));
  }

  renderActors() {
    const run = this.face, c = run.combat, hero = this.actor('p');
    this.renderActor(hero, CHARACTERS[run.char].name, { ...c.player, hp: run.hp, maxHp: run.maxHp }, c.powers.length ? `<span class="chip power"><span class="full">能力</span><span class="abbr">能</span> ${c.powers.length}</span>` : '');
    const v = this.view;
    Object.assign(hero.dataset, { buds: v.buds, color: v.color });
    for (const e of c.enemies) {
      const el = this.actor(e.uid), def = ENEMIES[e.id], name = foeName(c, e);
      el.classList.toggle('gone', !!e.dead);
      if (e.dead) continue;
      this.renderActor(el, `${{ elite: '<span class="rank">精英</span>', boss: '<span class="rank">首领</span>' }[def.tier] || ''}${name}`, e, e.pending ? '<span class="chip turn" data-term="变招">将变招</span>' : '', def.phase && !e.phase ? phaseLine(e) : 0);
      el.classList.toggle('phase2', !!e.phase);
      $('.fig', el).setAttribute('aria-label', `选择目标：${name}，生命 ${e.hp}/${e.maxHp}，格挡 ${e.block}`);
    }
    this.level();
  }

  /** 状态签行数不同也要踩在同一条线上：按最高的一份补齐信息区。量高度会强制重排，影响高度的内容没变就不量。 */
  level() {
    const stage = $('.stage', this.root), under = $$('.actor:not(.gone) .under', this.root);
    const key = [innerWidth, innerHeight, ...under.map(u => [u.closest('.actor').className, $('.fname', u)._html, $('.chips', u)._html, $('.shield', u).className].join('|'))].join('|');
    if (stage._level === key) return;
    stage._level = key;
    stage.style.removeProperty('--under');
    stage.style.setProperty('--under', `${Math.max(...under.map(u => u.offsetHeight))}px`);
  }

  /** 血条与护盾沿用同一批节点，数值变化时才有过渡。 */
  renderActor(el, name, who, extra = '', line = 0) {
    const title = $('.fname', el), bar = $('.hpbar', el), box = $('.chips', el), html = chips(who) + extra;
    if (title._html !== name) { title.innerHTML = name; title._html = name; }
    if (box._html !== html) { box.innerHTML = html; box._html = html; }
    $('i', bar).style.width = `${(who.hp / who.maxHp) * 100}%`;
    $('span', bar).textContent = `${who.hp}/${who.maxHp}`;
    bar.setAttribute('aria-label', `生命 ${who.hp}/${who.maxHp}，格挡 ${who.block}`);
    const info = $('button.under', el);
    if (info) info.setAttribute('aria-label', `${name}，生命 ${who.hp}/${who.maxHp}，格挡 ${who.block}${STATUS.filter(([k]) => who[k] > 0).map(([k, n]) => `，${n} ${who[k]}`).join('')}。点开看全部状态`);
    const mark = $('.line', bar);
    mark.hidden = !line;
    if (line) mark.style.left = `${(line / who.maxHp) * 100}%`;
    const s = $('.shield', el);
    s.classList.toggle('none', !who.block);
    $('b', s).textContent = who.block;
  }

  renderIntents() {
    const { run } = this, c = run.combat;
    for (const e of c.enemies) {
      if (e.hp <= 0) continue;
      const el = this.actor(e.uid), it = $('.intent', el), seen = this.seen.foes[e.uid];
      it.innerHTML = intentHtml(run, e, seen);
      it.classList.remove('spent');
      it.setAttribute('aria-label', `${foeName(c, e)}的意图：${seen?.dies ? '行动前倒下' : shownMoves(run, e, seen).map(moveText).join('，')}。预计让你失去 ${seen?.through || 0} 生命。点开看完整行动`);
    }
  }

  renderHand() {
    const { run } = this, c = this.view, hand = $('.hand', this.root), choosing = !!c.pending;
    hand.style.setProperty('--n', c.hand.length);
    const live = liveContext(this.face), made = [];
    const keep = new Set(c.hand.map(k => String(k.uid)));
    for (const el of $$('.card', hand)) if (!keep.has(el.dataset.uid)) el.remove();
    c.hand.forEach((card, i) => {
      let el = $(`.card[data-uid="${card.uid}"]`, hand);
      if (!el) {
        el = document.createElement('button');
        el.dataset.uid = card.uid;
        el.dataset.do = 'card';
        made.push(el);
      }
      const dealing = el.classList.contains('deal');
      const why = choosing || this.shown || !run.combat ? null : playBlocked(run, card);
      el.className = `${cardClass(card)}${why ? ' dim' : ''}${dealing ? ' deal' : ''}${this.sel?.uid === card.uid ? ' picked' : ''}`;
      el.style.setProperty('--i', i - (c.hand.length - 1) / 2);
      const face = cardFace(card, live);
      if (el._face !== face) { el.innerHTML = face; el._face = face; }
      el.setAttribute('aria-label', `${cardLabel(card, live)}${why ? `。${why}` : ''}`);
      el.setAttribute('aria-pressed', this.sel?.uid === card.uid);
      if (hand.children[i] !== el) hand.insertBefore(el, hand.children[i] || null);
    });
    // 读档或刷新时手牌一起出现，也按次序轻轻落下。回放中的抽牌由时间线逐张处理。
    if (made.length && !this.shown) { const tl = this.line(); made.forEach((el, i) => this.deal(tl, el, i * MS.gap)); }
    return made;
  }

  /** 一张牌从抽牌堆飞进手里。 */
  deal(tl, el, delay = 0) {
    const pile = $('.piles [data-pile="draw"]', this.root);
    if (!pile || !tl.rate) return;
    const a = pile.getBoundingClientRect(), b = el.getBoundingClientRect(), dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
    el.classList.add('deal');
    tl.animate(el, [{ transform: `translate(${dx}px,${dy}px) rotate(24deg) scale(.3)`, opacity: 0.2, offset: 0 }], { duration: MS.deal, delay, fill: 'backwards', easing: 'cubic-bezier(.2,.7,.3,1)', done: () => el.classList.remove('deal') });
  }

  renderSides() {
    const { res } = this, run = this.face, c = this.view, { cap } = res, have = c[res.key], blooming = res.key === 'buds' && have >= BLOOM.cost;
    const canMail = !c.envelope && !c.t.mailed;
    patch($('.left', this.root), [
      `<div class="energy" title="能量" aria-label="能量 ${c.energy}${c.next.energy ? `，下回合多 ${c.next.energy}` : ''}"><b>${c.energy}</b><span>${c.next.energy ? `下回合+${c.next.energy}` : '能量'}</span></div>`,
      `<button class="colors ${res.key}${blooming ? ' ripe' : ''}" data-do="term" data-term="${res.name}" aria-label="${res.name} ${have}/${cap}${blooming ? '，回合结束时会自动开花' : ''}"><span class="pips">${Array.from({ length: cap }, (_, i) => `<i class="${i < have ? 'on' : ''}" style="--h:${i}"></i>`).join('')}</span><b>${res.name} ${have}/${cap}${blooming ? '<small>回合末开花</small>' : ''}</b></button>`,
      `<button class="mailbox${c.envelope ? ' full' : ''}${this.sel?.uid && canMail && !c.pending ? ' ready' : ''}" data-do="mail" aria-label="${c.envelope ? `信封里是${CARDS[c.envelope.id].name}，下回合回到手里` : canMail ? '寄出选中的牌' : '本回合已寄过信'}">${icon('letter')}<span>${c.envelope ? `<b>${CARDS[c.envelope.id].name}</b><small>明天回手${(c.n.receives + 1) % 2 === 0 ? '，减 1 费' : ''}<br>新抽 ${Math.max(0, drawQuota(run, c.turn + 1) - 1) + c.next.draw} 张</small>` : `<b>${canMail ? '寄给明天' : '今日已寄'}</b><small>${(c.n.receives + 1) % 2 === 0 ? '下封减 1 费' : '下封不减费'}</small>`}</span></button>`,
    ]);
    const left = playLimit(run) - c.t.plays;
    patch($('.right', this.root), [
      `<div class="piles"><button data-do="pile" data-pile="draw" aria-label="抽牌堆 ${c.draw.length} 张">抽 <b>${c.draw.length}</b></button><button data-do="pile" data-pile="discard" aria-label="弃牌堆 ${c.discard.length} 张">弃 <b>${c.discard.length}</b></button><button data-do="pile" data-pile="exhaust" aria-label="消耗牌堆 ${c.exhaust.length} 张">耗 <b>${c.exhaust.length}</b></button><button data-do="log" aria-label="战斗记录">记录</button></div>`,
      `<button class="fan" data-do="hand" aria-label="展开手牌，看完整牌面">展开手牌</button>`,
      left <= 5 && `<small class="limit">本回合还能打 ${left} 张</small>`,
      `<button class="btn end" data-do="endTurn" ${this.playing?.blocking ? 'disabled' : ''}><b>结束回合</b><small>第 ${c.turn} 回合</small></button>`,
    ]);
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
    if (!c) return;
    this.coach(null);
    if (this.playing && !sel) { this.tally(); return; }
    el.classList.toggle('open', !!sel);
    $('.combat', this.root).classList.toggle('aiming', !!sel && this.selNeedsTarget());
    this.guess(null);
    if (c.pending) {
      const card = sel && this.hand.find(k => k.uid === sel.uid), name = CARDS[c.hand.find(k => k.uid === c.pending.action.uid).id].name;
      el.innerHTML = `<div class="info"><h3>${name}<small>${card ? `弃掉“${CARDS[card.id].name}”` : '选 1 张手牌弃掉'}</small>${card ? '<button class="more" data-do="cardInfo">详情</button>' : ''}</h3><p>${card ? textHtml(describe(card.id, card.up, liveContext(run, null, card))) : '抽到的牌已经在手里。选好后一起结算，不能取消。'}</p></div>
        <div class="acts">${btn('弃掉这张', 'confirm', { cls: 'gold', off: card ? null : '先选一张手牌' })}</div>`;
      el.classList.add('open');
      return;
    }
    if (!sel) {
      let tip = '选一张牌，比较打出、寄出和现在结束的结果。';
      if (this.last) tip = `上一步：${this.last}`;
      if (c.buds >= BLOOM.cost) tip = '回合结束时会自动开花，格挡已经算在内。';
      if (c.turn >= PLAYER_GUST_TURN - 2) tip = '逆风渐起：第 26 回合起，每回合开始会失去越来越多生命。';
      else if (c.turn >= ENEMY_GUST_ROUND - 1) tip = '逆风渐起：第 16 轮起，敌人每次行动前得 1 力量。';
      const lesson = this.app.prefs.helped ? null : nextTip(run, this.app.prefs.seen);
      el.innerHTML = `<p>${this.lossText(this.seen, '现在结束回合：')}${lesson ? '' : `<span class="tip">${tip}</span>`}</p>${lesson ? coachHtml(lesson) : ''}`;
      this.coach(lesson);
      return;
    }
    // 多个目标时逐一推演，确认前就能比较打谁更好。
    const aim = this.selNeedsTarget(), living = c.enemies.filter(e => e.hp > 0), many = aim && living.length > 1;
    const plans = action => (many ? living : [{ uid: this.target() }]).map(e => ({ uid: e.uid, v: previewAction(run, { ...action, target: e.uid }) }));
    if (sel.slot !== undefined) {
      const def = POTIONS[run.potions[sel.slot]];
      const why = def.blocked?.(run), all = why ? [] : plans({ type: 'potion', slot: sel.slot });
      this.guess(all, aim);
      el.innerHTML = `<div class="info"><h3>${def.name}</h3><p>${def.text}</p><p class="calc">${why || this.effects(all)}</p></div>
        <div class="acts">${this.nowPlan()}${this.playPlan('使用', why, all, many)}${btn('丢弃', 'dropPotion', { cls: 'quiet', data: `data-slot="${sel.slot}"` })}${btn('收起', 'cancel', { cls: 'quiet' })}</div>`;
      return;
    }
    const card = c.hand.find(k => k.uid === sel.uid), def = CARDS[card.id];
    const foe = c.enemies.find(e => e.uid === this.target());
    const why = playBlocked(run, card), noMail = mailBlocked(run, card);
    const all = why ? [] : plans({ type: 'play', uid: card.uid }), post = noMail ? null : mailPlan(run, card.uid);
    this.guess(all, aim);
    const live = liveContext(run, aim ? foe : null, card), sums = formula(card.id, card.up, live);
    el.innerHTML = `<div class="info"><h3>${def.name}${card.up ? '<i class="gild">已升级</i>' : ''}<small>${cardCost(card)} 费${card.letter ? ' · 来信' : ''}</small><button class="more" data-do="cardInfo" aria-label="查看${def.name}详情">详情</button><button class="more" data-do="cancel" aria-label="收起${def.name}">收起</button></h3>
      <p class="cardtext">${textHtml(describe(card.id, card.up, live))}</p>${sums.length ? `<p class="sum">${sums.join('；')}</p>` : ''}
      <p class="calc"><i class="tag">打出</i>${why || this.effects(all) || (def.type === 'power' ? '能力留在场上，本场一直有效。' : '眼下没有变化。')}</p>
      <p class="calc post"><i class="tag mint">寄出</i>${noMail || this.mailText(post)}</p></div>
      <div class="acts">${this.nowPlan()}${this.playPlan('打出', why, all, many)}<button class="btn mint plan" data-do="mail" ${noMail ? `disabled title="${noMail}"` : ''}><span>寄给明天</span>${post ? brief(post.after) : '<b>不能寄</b>'}</button></div>`;
  }

  /** 引导只给目标套一圈光，不遮挡、不拦操作。点名的手牌若在屏幕外，换到新的一条时带到眼前一次，之后随玩家滑动。 */
  coach(lesson) {
    for (const el of $$('.coached', this.root)) el.classList.remove('coached');
    if (!lesson) return;
    const el = lesson.at && $(lesson.at, this.root);
    el?.classList.add('coached');
    if (el?.matches('.hand .card') && this.coachedAt !== lesson.at) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    this.coachedAt = lesson.at;
  }

  nowPlan() { return `<div class="plan now"><span>现在结束</span>${brief(this.seen)}</div>`; }
  /** 出牌键本身写着打完就结束回合的结果。目标不止一个时改为逐个列出，由玩家点选敌人。 */
  playPlan(label, why, all, many) {
    if (why) return `<button class="btn gold plan" data-do="confirm" disabled title="${esc(why)}"><span>${label}</span><b>不能用</b></button>`;
    if (!many) return `<button class="btn gold plan" data-do="confirm"><span>${label}</span>${brief(all[0].v.after)}</button>`;
    const { combat: c } = this.run;
    return `<div class="aim plan"><span>点选敌人</span>${all.map(({ uid, v }) => `<small class="${uid === this.target() ? 'on' : ''}">打${foeName(c, c.enemies.find(e => e.uid === uid))}：${brief(v.after, true)}</small>`).join('')}</div>`;
  }

  /** 每个敌人头上的预计结果：血条上标出会掉的一段，旁边写数字。 */
  guess(all, aim = false) {
    for (const g of $$('.guess', this.root)) g.remove();
    for (const u of $$('.hpbar u', this.root)) u.style.width = 0;
    if (!all) return;
    const c = this.run.combat;
    for (const e of c.enemies) {
      const plan = aim && all.length > 1 ? all.find(p => p.uid === e.uid) : all[0], f = plan?.v.foes?.find(k => k.uid === e.uid);
      if (!f || e.hp <= 0) continue;
      const bits = [f.dead ? '倒下' : f.lost ? `−${f.lost}` : f.absorbed > 0 ? '被挡下' : '', f.poison > 0 && !f.dead ? `毒+${f.poison}` : ''].filter(Boolean);
      if (!bits.length) continue;
      const el = this.actor(e.uid), g = document.createElement('em');
      g.className = `guess${f.dead ? ' down' : ''}`;
      g.innerHTML = `${bits.join(' ')}${f.lost && !f.dead ? `<small>余 ${f.hp}</small>` : ''}`;
      $('.under', el).append(g);
      Object.assign($('.hpbar u', el).style, { left: `${(f.hp / e.maxHp) * 100}%`, width: `${(f.lost / e.maxHp) * 100}%` });
    }
  }

  foeText(v) {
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
    return out;
  }
  selfText(v) {
    const { run } = this, out = [];
    const gain = v.block - run.combat.player.block, color = v.color - run.combat.color;
    const buds = v.buds - run.combat.buds;
    if (v.blooms) out.push(`开花 ${v.blooms} 次`);
    if (gain) out.push(`格挡 +${gain}`);
    if (buds) out.push(`芽灯 ${buds > 0 ? '+' : ''}${buds}（余 ${v.buds}，回合末${v.buds >= BLOOM.cost ? '会' : '不会'}开花）`);
    if (color) out.push(`风彩 ${color > 0 ? '+' : ''}${color}（余 ${v.color}）`);
    if (v.str) out.push(`力量 +${v.str}`);
    if (v.dex) out.push(`敏捷 +${v.dex}`);
    for (const [id, n] of v.made) out.push(`${CARDS[id].name} +${n}`);
    if (v.energy > run.combat.energy) out.push(`能量 +${v.energy - run.combat.energy}`);
    if (v.next.energy) out.push(`下回合能量 +${v.next.energy}`);
    if (v.next.draw) out.push(`下回合多抽 ${v.next.draw}`);
    if (v.heal > 0) out.push(`生命 +${v.heal}`);
    if (v.unknown) out.push(`抽 ${v.unknown} 张（抽到什么，打出后揭晓）`);
    if (v.discard) out.push(`再选 ${v.discard} 张弃掉`);
    return out;
  }
  effects(all) {
    if (all[0].v.error) return esc(all[0].v.error);
    const c = this.run.combat, name = uid => foeName(c, c.enemies.find(e => e.uid === uid));
    const foes = all.length > 1 ? all.map(({ uid, v }) => `<span class="each${uid === this.target() ? ' on' : ''}">打${name(uid)}：${this.foeText(v).join('，').replace(name(uid), '') || '没有变化'}${v.win ? '，战斗胜利' : ''}</span>`) : [this.foeText(all[0].v).join('，')];
    const own = this.selfText((all.find(p => p.uid === this.target()) || all[0]).v);
    const text = [foes.join(''), own.join('，')].filter(Boolean).join('；');
    return `${text ? `${text}。` : ''}${all.length === 1 && all[0].v.win ? '<b class="safe">战斗胜利</b>' : ''}`;
  }

  /** 寄信的即时触发，加上下回合必定成立的事。只报张数，不透露会抽到什么。 */
  mailText(v) {
    if (v.error) return esc(v.error);
    const now = [...this.selfText(v), ...this.foeText(v)], d = v.dawn, base = this.endDawn();
    const head = now.length ? `立即${now.join('，')}。` : '';
    if (!d) return `${head}${v.after.dead ? '撑不到明天收信。' : '战斗会先结束。'}`;
    return `${head}明天 ${d.letter.cost} 费回手${d.letter.cut ? '（已减 1）' : ''}，新抽 ${d.draw} 张${base && base.draw !== d.draw ? `<i class="opt">（不寄则 ${base.draw}）</i>` : ''}${d.extra ? `，另抽 ${d.extra} 张` : ''}${d.str ? `，力量 +${d.str}` : ''}${d.dex ? `，敏捷 +${d.dex}` : ''}${d.block ? `，开场格挡 ${d.block}` : ''}。`;
  }
  /** 不寄信直接结束时的下回合开场。同一局面只推演一次。 */
  endDawn() { if (this._dawnOf !== this.run) { this._dawnOf = this.run; this._dawn = endPlan(this.run).dawn; } return this._dawn; }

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
    if (this.sel === sel) return;
    this.sel = sel;
    holdFocus(this.root, () => { this.renderHand(); this.renderSides(); this.renderStrip(); });
  }
  /** 换一个目标查看，不提交。 */
  aim(uid) {
    if (this.aimed === uid) return;
    this.aimed = uid;
    if (this.sel && !this.playing?.blocking) this.renderStrip();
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

  line() { const tl = new Timeline(this.app.rate); this.lines.add(tl); for (const l of this.lines) if (!l.size && l !== tl) this.lines.delete(l); return tl; }
  /** 收掉全部还在动的画面：定时、动画、飘字、飞牌。 */
  flush() { for (const tl of this.lines) tl.cancel(); this.lines.clear(); }
  /** 仍登记在册的临时对象数，供测试核对没有残留。 */
  get debris() { let n = 0; for (const tl of this.lines) n += tl.size; return n; }
  sound(name, o) { this.app.audio?.sfx(name, o); }

  /**
   * 回放一次已提交的动作。from 为动作前的状态，画面从那里出发，逐条记账、逐条呈现。
   * 播完或被跳过都只调用一次 done，由它把界面对齐到规则状态。
   */
  async play(from, ev, action, done) {
    const over = !this.run.combat, blocking = action.type === 'endTurn' || over;
    const card = action.uid && $(`.hand .card[data-uid="${action.uid}"]`, this.root), tl = this.line();
    const base = from === this.shown ? from : structuredClone(from);
    this.sel = null;
    this.guess(null);
    $('.combat', this.root)?.classList.remove('aiming');
    const p = this.playing = { blocking, action, ev, i: 0, at: 0, tl, card, hits: new Map(), swing: 0, finished: false };
    p.finish = (skipped = false) => {
      if (p.finished) return;
      p.finished = true;
      if (skipped) this.flush();
      this.playing = null; this.shown = null;
      this.app.score();
      this.last = digest(ev, uid => this.nameOf(base, uid));
      this.root.removeAttribute('aria-busy');
      done();
      if (skipped && !document.hidden && this.run?.combat) this.recap(ev.slice(p.at));
    };
    if (blocking) this.root.setAttribute('aria-busy', 'true');
    if (!tl.rate) { p.finish(); this.recap(ev); return; }
    this.shown = base;
    let i = 0;
    if (base.combat.pending) {
      // 强制续选时抽牌已经给玩家看过，直接从弃牌那一刻接着演。
      base.combat.pending = null; base.combat.phase = 'player';
      while (i < ev.length && ev[i].t !== 'discard') record(base, ev[i++]);
      p.at = i;
      this.renderSides();
    }
    if (blocking) this.renderSides();
    this.tally();
    for (; i < ev.length; i++) {
      p.i = i;
      await this.step(tl, ev[i], ev, i);
      if (!tl.live || p.finished) return;
      if (['hurt', 'block', 'status', 'heal', 'mail', 'color', 'bud', 'bloom'].includes(ev[i].t)) this.tally(i + 1);
    }
    p.at = ev.length;
    if (over) await tl.wait(260);
    if (tl.live) p.finish();
  }

  nameOf(run, uid) { const c = run.combat; return foeName(c, c.enemies.find(e => e.uid === uid)); }

  /** 说明栏里的进行中小结，多段伤害随命中累加。 */
  tally(n = 0) {
    const p = this.playing, el = $('.strip', this.root);
    if (!p || this.sel || !el) return;
    const { action, ev } = p, turn = action.type === 'endTurn', id = ev.find(e => e.t === 'play' || e.t === 'potion');
    const head = turn ? '对面行动中……' : action.type === 'travel' ? '开战' : action.type === 'mail' ? '寄给明天' : id ? (id.t === 'play' ? cardName(id) : POTIONS[id.id].name) : '结算中';
    el.classList.remove('open');
    el.innerHTML = `<p><b>${head}</b><span class="tip">${n && digest(ev.slice(0, n), uid => this.nameOf(this.shown, uid)) || (turn ? '点任意处可以跳过动画。' : '')}</span></p>`;
  }

  /** 记一条账，只刷新受影响的那一块。 */
  put(e) {
    if (this.playing) this.playing.at = this.playing.i + 1;
    record(this.shown, e);
    switch (e.t) {
      case 'hurt': case 'heal': this.renderActors(); { const t = $('[data-hp]', this.root); if (t) t.textContent = this.shown.hp; } return [];
      case 'block': case 'fade': case 'status': case 'enemyAct': case 'cross': case 'die': this.renderActors(); if (e.next) this.renderSides(); return [];
      case 'color': case 'bud': this.renderActors(); this.renderSides(); this.renderHand(); return [];
      case 'phase': this.renderActors(); $('.combat', this.root).classList.add('turned'); return [];
      case 'refill': case 'energy': case 'shuffle': this.renderSides(); return [];
      case 'potion': this.renderTop(); return [];
      case 'turn': this.renderActors(); this.renderSides(); return [];
      case 'play': case 'settle': case 'mail': case 'receive': case 'draw': case 'discard': case 'make': case 'sweep': {
        const made = this.renderHand();
        this.renderSides();
        if (e.t === 'settle' && e.to === 'powers') this.renderActors();
        return made;
      }
      default: return [];
    }
  }

  /** 呈现一条事件：先摆动作，命中那一刻记账并同时刷新盾、血、飘字和声音。 */
  async step(tl, e, ev, i) {
    const { fx } = this, p = this.playing, hero = this.actor('p'), run = this.shown;
    const foe = uid => this.actor(uid), who = id => this.actor(id), next = ev[i + 1];
    switch (e.t) {
      case 'play': {
        p.hits.clear(); p.swing = 0; p.kind = e.kind;
        this.sound('play');
        if (p.card?.isConnected) p.ghost = this.throwCard(tl, p.card, $('.stage', this.root));
        this.put(e);
        if (e.kind !== 'attack') stance(tl, hero, run, e.kind === 'power' ? 'str' : 'skill');
        await tl.wait(MS.cast);
        if (e.kind === 'power') { fx.ring(tl, fx.spot(hero), 'glow'); this.sound('power'); fx.float(tl, hero, `能力 ${CARDS[e.id].name}`, 'say'); }
        break;
      }
      case 'settle': {
        this.put(e);
        const to = $(e.to === 'powers' ? '.hero .chip.power' : `.piles [data-pile="${e.to}"]`, this.root);
        if (e.to === 'exhaust') { this.sound('exhaust'); if (to) this.pop(tl, to); fx.motes(tl, { ...fx.spot(hero, 0.7) }, 'ash', 8, { spread: 40, rise: 40 }); } else if (to) this.pop(tl, to);
        break;
      }
      case 'draw': {
        const [el] = this.put(e);
        this.sound('draw');
        if (el) this.deal(tl, el);
        await tl.wait(next?.t === 'draw' ? MS.gap : MS.deal * 0.6);
        break;
      }
      case 'make': {
        const made = this.put(e);
        this.sound('draw'); fx.float(tl, hero, e.text, 'good');
        for (const el of made) this.deal(tl, el);
        await tl.wait(MS.beat);
        break;
      }
      case 'shuffle': {
        this.sound('shuffle');
        const a = $('.piles [data-pile="discard"]', this.root), b = $('.piles [data-pile="draw"]', this.root);
        for (let k = 0; k < Math.min(5, e.n); k++) this.flyBack(tl, a, b, k * 28);
        await tl.wait(200);
        this.put(e);
        this.pop(tl, $('.piles [data-pile="draw"]', this.root));
        break;
      }
      case 'discard': {
        const el = $(`.hand .card[data-uid="${e.uid}"]`, this.root), to = $('.piles [data-pile="discard"]', this.root);
        if (el && to) this.throwCard(tl, el, to);
        this.sound('draw');
        this.put(e);
        await tl.wait(MS.cast);
        break;
      }
      case 'sweep': {
        if (e.burnt.length) this.sound('exhaust');
        const to = $('.piles [data-pile="discard"]', this.root);
        for (const [k, el] of $$('.hand .card', this.root).entries()) this.throwCard(tl, el, to, { delay: k * 14, small: true });
        this.put(e);
        await tl.wait(MS.cast);
        break;
      }
      case 'mail': {
        const box = $('.mailbox', this.root);
        this.sound('mail');
        if (p.card?.isConnected && box) {
          const g = fx.ghost(tl, p.card, MS.fold + MS.post + 40), all = MS.fold + MS.post, cut = MS.fold / all;
          p.card.style.visibility = 'hidden';
          g.classList.add('folding');
          tl.animate(g, [{ transform: 'none', offset: 0 }, { transform: 'translateY(-26px) scale(.8,.42)', offset: cut, easing: 'ease-in' }, { transform: `translate(${fx.delta(g, box)}) scale(.3,.16)`, opacity: 0.5, offset: 1 }], { duration: all, fill: 'forwards', easing: 'ease-in-out' });
        }
        stance(tl, hero, run, 'skill');
        await tl.wait(MS.fold + MS.post);
        if (!tl.live) return;
        this.put(e);
        this.pop(tl, $('.mailbox', this.root));
        break;
      }
      case 'receive': {
        const from = $('.mailbox', this.root).getBoundingClientRect(), [el] = this.put(e);
        this.sound('receive');
        fx.float(tl, hero, e.card.discount ? '收到来信 减 1 费' : '收到来信', 'good');
        if (el) {
          const b = el.getBoundingClientRect(), dx = from.left + from.width / 2 - b.left - b.width / 2, dy = from.top + from.height / 2 - b.top - b.height / 2;
          el.classList.add('deal');
          tl.animate(el, [{ transform: `translate(${dx}px,${dy}px) scale(.3,.14)`, opacity: 0.4, offset: 0 }, { transform: 'translateY(-20px) scale(1.04,.5)', opacity: 1, offset: 0.6 }], { duration: MS.unfold, done: () => el.classList.remove('deal') });
          tl.animate($('.stamp', el), [{ transform: 'rotate(-16deg) scale(2.4)', opacity: 0, offset: 0 }, { transform: 'rotate(7deg) scale(.92)', opacity: 1, offset: 0.7 }], { duration: 200, delay: MS.unfold * 0.75, fill: 'backwards' });
          if (e.card.discount) tl.animate($('.cost', el), [{ transform: 'scale(1)' }, { transform: 'scale(1.5)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 260, delay: MS.unfold });
        }
        await tl.wait(MS.unfold + 60);
        break;
      }
      case 'hurt': await this.blow(tl, e, ev, i); break;
      case 'block': {
        const el = who(e.who);
        this.put(e);
        if (e.n) { fx.float(tl, el, `格挡 +${e.n}`, 'shieldup'); fx.ring(tl, fx.spot(el), 'guard'); this.sound('block'); }
        await tl.wait(MS.beat * 0.8);
        break;
      }
      case 'status': {
        const el = who(e.who), bad = e.key === 'poison' || e.key === 'weak' || e.key === 'vuln';
        this.put(e);
        if (e.key === 'poison') { fx.motes(tl, fx.spot(el, 0.8), 'dew', 6, { spread: 30, fall: 40 }); this.sound('poison'); } else this.sound(bad ? 'hex' : 'buff');
        if (!bad && e.key) fx.motes(tl, fx.spot(el, 0.3), 'up', 6, { spread: 36, rise: 60 });
        fx.float(tl, el, e.text, e.good ? 'good' : 'bad');
        await tl.wait(MS.beat);
        break;
      }
      case 'fade': this.put(e); break;
      case 'heal': {
        this.put(e);
        if (!e.n) break;
        this.sound('heal'); fx.motes(tl, fx.spot(hero, 0.35), 'mend', 8, { spread: 44, rise: 70 }); fx.float(tl, hero, `生命 +${e.n}`, 'good');
        await tl.wait(MS.beat);
        break;
      }
      case 'color': case 'bud': {
        this.put(e);
        this.pop(tl, $('.colors', this.root));
        if (e.n < 0) this.sound('spend', { n: -e.n }); else this.sound('gather', { n: e.n });
        await tl.wait(70);
        break;
      }
      case 'energy': case 'refill': {
        this.put(e);
        this.pop(tl, $('.energy', this.root));
        if (e.t === 'energy') { this.sound('gather', { n: e.n }); fx.float(tl, hero, `能量 +${e.n}`, 'good'); await tl.wait(70); }
        break;
      }
      case 'bloom': {
        this.put(e); this.sound('bloom');
        fx.float(tl, hero, e.auto ? '回合末开花' : '开花', 'good');
        hero.classList.add('blooming');
        tl.after(850, () => hero.classList.remove('blooming'), () => hero.classList.remove('blooming'));
        fx.motes(tl, fx.spot(hero, 0.6), 'petal', 12, { spread: 96, life: 620 });
        await tl.wait(260);
        break;
      }
      case 'trigger': {
        const r = $(`[data-relic="${e.id}"]`, this.root), bag = $('.relicbag', this.root);
        const el = r?.offsetWidth ? r : bag?.offsetWidth && !CARDS[e.id] ? bag : $('.hero .chip.power', this.root);
        if (el) this.pop(tl, el, 1.35);
        fx.float(tl, hero, `“${(RELICS[e.id] || CARDS[e.id]).name}”`, 'say');
        this.sound('relic');
        await tl.wait(60);
        break;
      }
      case 'potion': this.put(e); this.sound('potion'); stance(tl, hero, run, 'skill'); fx.motes(tl, fx.spot(hero, 0.7), 'mend', 6, { spread: 40, rise: 30 }); await tl.wait(MS.cast); break;
      case 'enemyAct': {
        p.hits.clear(); p.swing = 0;
        this.put(e);
        const it = $('.intent', foe(e.uid));
        if (it) this.pop(tl, it, 1.12);
        await tl.wait(MS.beat);
        break;
      }
      case 'op': {
        p.swing = 0; p.hits.clear();
        if (e.op === 'atk') break; // 攻击由命中事件带出
        stance(tl, foe(e.uid), run, e.op === 'block' ? 'block' : e.op === 'charge' ? 'charge' : e.op === 'str' ? 'str' : 'hex');
        if (e.op === 'charge') { this.sound('charge'); fx.ring(tl, fx.spot(foe(e.uid)), 'warn'); }
        await tl.wait(MS.beat);
        break;
      }
      case 'ready': this.put(e); $('.intent', foe(e.uid))?.classList.add('spent'); await tl.wait(60); break;
      case 'cross': this.put(e); fx.float(tl, foe(e.who), '半血 将变招', 'bad'); this.sound('hex'); await tl.wait(MS.beat); break;
      case 'phase': {
        const el = foe(e.uid);
        this.banner(tl, e.title, 1300); this.sound('phase');
        transform(tl, el, () => { this.put(e); this.app.score(); });
        await tl.wait(MS.phase);
        break;
      }
      case 'die': {
        const el = foe(e.who);
        this.sound('fall');
        el.classList.add('dying');
        fall(tl, el);
        await tl.wait(MS.fall);
        if (!tl.live) return;
        el.classList.remove('dying');
        this.put(e);
        break;
      }
      case 'turn': this.put(e); this.banner(tl, `第 ${e.turn} 回合`); await tl.wait(MS.beat); break;
      case 'end': if (e.win) { this.sound('win'); await tl.wait(220); } else { this.sound('lose'); droop(tl, hero); await tl.wait(520); } break;
      default: this.put(e);
    }
  }

  /** 一次伤害。攻击先蓄力再发力，命中帧同时落账；连段间隔 100 毫秒；毒与直伤另有样子，不会看成挨打。 */
  async blow(tl, e, ev, i) {
    const { fx } = this, p = this.playing, el = this.actor(e.who), mine = e.who !== 'p';
    const prev = ev[i - 1], next = ev[i + 1];
    if (e.direct) {
      this.put(e);
      this.sound(e.source === '中毒' ? 'poison' : 'sting');
      fx.impact(tl, el, e);
      fx.float(tl, el, `${e.source} −${e.lost}`, 'dmg direct');
      await tl.wait(next?.t === 'hurt' && next.direct && next.who !== e.who ? 0 : MS.cast);
      return;
    }
    const from = this.actor(mine ? 'p' : e.by), id = mine ? this.shown.char : from.dataset.foe;
    const together = prev?.t === 'hurt' && !prev.direct && prev.who !== e.who; // 全体攻击同一段，一起命中
    if (!together) {
      strike(tl, from, this.shown, { quick: p.swing > 0, jab: p.swing });
      if (!p.swing) { await tl.wait(MS.prep); if (!tl.live) return; }
      fx.weapon(tl, MOVES[id].fx, from, el, { color: this.shown.combat.color });
      await tl.wait(p.swing ? MS.combo : MS.strike);
      if (!tl.live) return;
    }
    const nth = p.swing++, broke = e.absorbed > 0 && e.block === 0;
    this.put(e);
    recoil(tl, el, e.lost > 0);
    fx.impact(tl, el, { ...e, broke });
    if (e.absorbed) fx.float(tl, el, `${broke ? '破盾' : '挡下'} ${e.absorbed}`, 'shieldup');
    if (e.lost || !e.absorbed) fx.float(tl, el, `−${e.lost}`, 'dmg');
    if (broke) this.sound('shatter'); else if (e.absorbed && !e.lost) this.sound('guard');
    if (e.lost || !e.absorbed) this.sound(mine ? (nth ? 'combo' : 'hit') : 'hurt', { nth });
    const sum = p.hits.get(e.who) || { n: 0, lost: 0 };
    p.hits.set(e.who, { n: sum.n + 1, lost: sum.lost + e.lost });
    const more = ev.slice(i + 1).find(k => k.t !== 'cross');
    if (more?.t === 'hurt' && !more.direct) return;
    for (const [w, s] of p.hits) if (s.n > 1) fx.float(tl, this.actor(w), `${s.n} 段共 ${s.lost}`, 'sum');
    await tl.wait(MS.recoil);
  }

  /** 减少动态或被跳过时，把没演到的部分汇总成停在原处的数字。 */
  recap(ev) {
    const sum = new Map(), add = (who, k, n) => { const s = sum.get(who) || {}; s[k] = (s[k] || 0) + n; sum.set(who, s); };
    const tl = this.line(), names = [];
    for (const e of ev) {
      if (e.t === 'hurt') { add(e.who, 'lost', e.lost); add(e.who, 'absorbed', e.absorbed); names.push(e.direct ? 'poison' : e.lost ? 'hit' : 'guard'); }
      else if (e.t === 'block') { add(e.who, 'block', e.n); names.push('block'); }
      else if (e.t === 'heal') { add('p', 'heal', e.n); names.push('heal'); }
      else if (e.t === 'bloom') { add('p', 'bloom', 1); names.push('bloom'); }
      else if (e.t === 'receive' || e.t === 'mail' || e.t === 'potion' || e.t === 'phase') names.push(e.t);
      else if (e.t === 'end') names.push(e.win ? 'win' : 'lose');
    }
    [...new Set(names)].slice(0, 5).forEach((n, i) => this.sound(n, { at: i * 0.07 }));
    if (!this.run?.combat) return;
    const life = tl.rate ? MS.float : 0;
    for (const [who, s] of sum) {
      const el = this.actor(who), say = (t, cls) => this.fx.float(tl, el, t, cls, { still: true });
      if (s.lost) say(`−${s.lost}`, 'dmg');
      if (s.absorbed) say(`挡下 ${s.absorbed}`, 'shieldup');
      if (s.block) say(`格挡 +${s.block}`, 'shieldup');
      if (s.heal) say(`生命 +${s.heal}`, 'good');
      if (s.bloom) say('开花', 'good');
    }
    const id = setTimeout(() => tl.cancel(), life || 1200);
    tl.timers.set(id, null);
  }

  /** 跳过：立刻对齐到已提交的状态，回收全部临时画面。 */
  skip() { this.playing?.finish(true); }

  throwCard(tl, card, to, { delay = 0, small = false } = {}) {
    if (!to || !tl.rate) return null;
    const g = this.fx.ghost(tl, card, MS.cast + delay + (small ? 20 : 160)), d = this.fx.delta(g, to, small ? 0.5 : 0.62), base = getComputedStyle(card).transform;
    tl.animate(g, small
      ? [{ transform: base, opacity: 1 }, { transform: `translate(${d}) rotate(20deg) scale(.24)`, opacity: 0.2 }]
      : [{ transform: base, opacity: 1 }, { transform: `translate(${d}) scale(.62)`, opacity: 0.95, offset: MS.cast / (MS.cast + 150) }, { transform: `translate(${d}) translateY(-14px) scale(.5)`, opacity: 0 }], { duration: small ? MS.cast : MS.cast + 150, delay, fill: 'both', easing: 'cubic-bezier(.4,0,.5,1)' });
    return g;
  }
  flyBack(tl, a, b, delay) {
    if (!a || !b) return;
    const r = a.getBoundingClientRect(), t = b.getBoundingClientRect(), m = document.createElement('i');
    m.className = 'back ghost';
    Object.assign(m.style, { left: `${r.left + r.width / 2 - 11}px`, top: `${r.top + r.height / 2 - 15}px` });
    tl.add(m, document.body, 240 + delay);
    tl.animate(m, [{ transform: 'none' }, { transform: `translate(${(t.left - r.left) / 2}px,-46px) rotate(-90deg)`, offset: 0.5 }, { transform: `translate(${t.left - r.left}px,${t.top - r.top}px) rotate(-180deg)` }], { duration: 200, delay, fill: 'both' });
  }
  pop(tl, el, s = 1.16) { if (el) tl.animate(el, [{ scale: 1 }, { scale: s, offset: 0.4 }, { scale: 1 }], { duration: 240 }); }
  banner(tl, text, life = 900) {
    const b = $('.banner', this.root);
    if (!b) return;
    b.textContent = text;
    tl.animate(b, [{ opacity: 0, transform: 'translate(-50%,8px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.2 }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,-8px)' }], { duration: life });
  }
}
