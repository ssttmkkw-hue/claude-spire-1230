import { act, newRun, pickReason, RULES_VERSION, SAVE_VERSION } from '../core/run.js';
import { CHARACTERS } from '../data/cards.js';
import { DIFFS } from '../data/diffs.js';
import { ENEMIES, movesFor, movesOf, phaseLine } from '../data/enemies.js';
import { EVENTS } from '../data/events.js';
import { GLOSSARY } from '../data/acts.js';
import { needsTarget, playBlocked } from '../core/combat.js';
import { formula, liveContext, moveText } from '../core/describe.js';
import { DEFS } from '../art/defs.js';
import { ACTORS } from '../art/actors.js';
import { Helm, Store } from '../save.js';
import { CombatView, foeName } from './combat.js';
import { gustNow, lasting, nextTip, related, STATUS, termNow, TIP_IDS } from './guide.js';
import { Input } from './input.js';
import { MOTIONS, MS, Timeline } from './timeline.js';
import { Audio } from '../audio/index.js';
import * as S from './screens.js';
import { $, $$, btn, CARDS, cardHtml, cardName, esc, glossary, keywordsOf, POTIONS, potionRow, relicRow, RELICS, muteBtn, shared, sortDeck, word } from './view.js';

const root = $('#app'), sheet = $('#sheet'), toastEl = $('#toast'), tipEl = $('#tip'), veil = $('#veil');
let storage;
try { storage = window.localStorage; } catch { storage = { getItem: () => null, setItem() { throw new Error('不可用'); }, removeItem() {} }; }
const store = new Store(storage);
/** 别的页面接手了航程：这一页立刻停手，不等到写入时才发现。 */
const helm = new Helm(navigator.locks, () => { if (app.screen === 'run') stale(); });
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

const app = {
  run: null, meta: { ms: 0 }, screen: 'title', saved: null, seedDraft: '', char: 'lan', diff: 'fair', pickedNode: null,
  prefs: store.prefs(),
  audio: new Audio(),
  /** 当前表现模式。选了“自动”就跟随系统的减少动态偏好。 */
  get motion() { return this.prefs.motion !== 'auto' ? this.prefs.motion : motion.matches ? 'calm' : 'std'; },
  get calm() { return this.motion === 'calm'; },
  get rate() { return MOTIONS[this.motion].rate; },
  dispatch, render, paint, score,
};
const combat = new CombatView(root, app);
let clock = Date.now(), sheetPick = null, toastTimer = 0;

/* ---------- 提交与渲染 ---------- */

function persist() {
  if (store.save(app.run, app.meta)) { setUnsaved(false); return true; }
  if (store.blocked) { conflictSheet(store.blocked); return false; }
  if (!shared.unsaved) toast('存档写不进去，本次进度仅保留在当前页面', 5200);
  setUnsaved(true);
  return true;
}
/** 写不进存档时，菜单按钮一直带着红点，菜单里写明原因。之后写成功了就撤掉。 */
function setUnsaved(v) {
  if (shared.unsaved === v) return;
  shared.unsaved = v;
  if (app.run?.combat && app.screen === 'run' && !combat.playing) combat.renderTop();
}

const CLASH = {
  cleared: '这段航程的存档已经在别处清除。', other: '别的页面已经开始了另一段航程。',
  helm: '这段航程正在另一个页面里继续。', over: '这段航程已经在别的页面结算。', newer: '这段航程已经在别的页面往前走了。',
};
/** 本页面落后于存档：停止写入，只提供重新读取。原存档不动。 */
function conflictSheet({ kind, run }) {
  openSheet('这一页已经过时', `<p>${CLASH[kind]}为免盖掉新的进度，这一页不再写入。</p>${run ? `<p>${kind === 'helm' ? '想在这里接着走，就读取最新进度，那一页会随之停下。' : '读取最新进度后可以接着走。'}</p>` : ''}`, `${btn('回到标题', 'toTitle', { cls: 'quiet' })}${run ? btn('读取最新进度', 'reread', { cls: 'gold' }) : ''}`, 'small');
}
/** 航程进行中每次行动前先核对，避免在旧局面上继续。 */
function stale() {
  const clash = app.screen === 'run' && (store.conflict() || (helm.lost && { kind: 'helm', run: app.run }));
  if (clash) { combat.skip(); conflictSheet(clash); }
  return !!clash;
}

function dispatch(action) {
  combat.skip();
  if (stale()) return false;
  const before = app.run, tip = app.prefs.helped ? null : nextTip(before, app.prefs.seen)?.id;
  const r = act(before, { rev: before.rev, ...action });
  if (!r.ok) { toast(r.error); app.audio.sfx('deny'); return false; }
  const now = Date.now();
  app.meta.ms += Math.min(now - clock, 120000);
  clock = now;
  app.run = r.run;
  if (action.type === 'travel') app.pickedNode = null;
  if (tip) seen(tip);
  if (!persist()) return false;
  if (before.combat && action.type !== 'abandon' && action.type !== 'dropPotion') {
    combat.play(before, r.ev, action, () => {
      if (app.run.combat) { combat.update(); if (action.type === 'endTurn') combat.guard = performance.now() + 350; settleFocus(); } else { render(); chime(action, before, app.run); }
    });
    score();
  } else if (before.combat && r.run.combat) { combat.sel = null; combat.update(); }
  else { render({ keep: before.phase === r.run.phase, ev: r.ev }); chime(action, before, r.run); }
  return true;
}

/** 记下看过的引导。全部看完就不再出现，菜单里可以重看。 */
function seen(id) {
  const { prefs } = app;
  if (prefs.seen.includes(id)) return;
  prefs.seen = [...prefs.seen, id];
  if (TIP_IDS.every(k => prefs.seen.includes(k))) prefs.helped = true;
  store.savePrefs(prefs);
}
/** 引导有变化时只刷新该刷新的那一块。 */
function recoach() {
  if (app.screen !== 'run') return;
  if (app.run.combat) { if (!combat.playing) combat.renderStrip(); settleFocus(); } else render({ keep: true });
}

/** 整页换新，但同一场景的背景沿用原来的节点，免得每次点按都重新解码、闪一下。 */
function paint(html) {
  const old = $('.backdrop[data-scene]', root);
  root.innerHTML = html;
  const now = $('.backdrop[data-scene]', root);
  if (old && now?.dataset.scene === old.dataset.scene) now.replaceWith(old);
}

/** 非战斗动作的提示音，由前后状态的差别决定。 */
function chime(action, before, after) {
  const { audio } = app, up = r => r.deck.filter(c => c.up).length;
  if (after.result) return; // 结局由配乐接手
  if (['travel', 'sail'].includes(action.type)) audio.sfx('sail');
  else if (up(after) > up(before) && after.deck.length === before.deck.length) audio.sfx('upgrade');
  else if (after.relics.length > before.relics.length) audio.sfx('reward');
  else if (after.hp > before.hp && !before.combat) audio.sfx(action.type === 'sleep' ? 'rest' : 'heal');
  else if (after.hp < before.hp && !before.combat) audio.sfx('hurt');
  else if (before.combat && after.phase === 'reward') audio.sfx('coin', { at: 0.35 });
  else if (after.gold !== before.gold) audio.sfx('coin');
  else if (after.deck.length > before.deck.length) audio.sfx('receive');
  else if (after.deck.length < before.deck.length) audio.sfx('exhaust');
  else if (after.potions.some((p, i) => p && p !== before.potions[i])) audio.sfx('potion');
}

/** 当前画面该放哪一首。同一首只换层次，由音频模块判断。 */
function score() {
  const { run } = app;
  if (app.screen !== 'run') { app.audio.scene('title'); return; }
  if (run.result) app.audio.scene(run.result === 'win' ? 'win' : 'lose');
  else if (run.combat) app.audio.scene(run.combat.kind, { act: run.act, high: (combat.face?.combat ?? run.combat).enemies.some(e => e.phase) });
  else app.audio.scene(`act${run.act}`);
}

/** 换场的遮片只盖在新画面上，不挡操作；被打断就直接撤掉。 */
let crossing = null, where = '';
function cross(place, act) {
  const from = where;
  where = place;
  if (!from || from === place) return;
  crossing?.cancel();
  veil.className = '';
  if (!app.rate) return;
  const tl = crossing = new Timeline(app.rate), grand = act !== null && act !== Number(from.split('/')[1] || act) && place !== 'title/' && !from.startsWith('title');
  veil.className = grand ? 'chart' : 'mark';
  const done = () => { if (crossing === tl) veil.className = ''; };
  if (grand) {
    for (const [el, x] of [[veil.children[0], -101], [veil.children[1], 101]]) tl.animate(el, [{ transform: 'none' }, { transform: 'none', offset: 0.25 }, { transform: `translateX(${x}%)` }], { duration: MS.act, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards', done });
    tl.animate(veil.children[2], [{ transform: 'translate(-50%,-50%) rotate(-24deg) scale(1.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-10deg) scale(1)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-50%) rotate(-10deg) scale(1)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%,-50%) rotate(-4deg) scale(.9)', opacity: 0 }], { duration: MS.act, fill: 'forwards' });
  } else {
    tl.animate(veil.children[0], [{ transform: 'none' }, { transform: 'translateX(-103%) skewX(-4deg)' }], { duration: MS.node, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards', done });
    tl.animate(veil.children[2], [{ transform: 'translate(-50%,-50%) rotate(-10deg)', opacity: 1 }, { transform: 'translate(-140%,-50%) rotate(-22deg)', opacity: 0 }], { duration: MS.node, fill: 'forwards' });
  }
}

/** 键盘玩家在画面重绘后仍有落点。鼠标和触屏不受影响。 */
function settleFocus() {
  if (input.kind !== 'key' || sheet.open) return;
  const at = document.activeElement;
  if (at && at !== document.body && at.isConnected && !at.closest('.foe')) return;
  const fight = $('.combat', root);
  (fight ? $('.hand .card:not(.dim)', root) || $('.end', root) : input.first(root))?.focus({ preventScroll: !!fight });
}

function render({ keep = false, ev = null } = {}) {
  document.body.classList.toggle('calm', app.calm);
  combat.flush(); combat.playing = null; combat.shown = null; root.removeAttribute('aria-busy');
  untip();
  const { run } = app;
  cross(app.screen === 'run' ? `${run.phase}/${run.act}/${run.at}` : `${app.screen}/`, app.screen === 'run' ? run.act : null);
  const y = keep ? $('.body', root)?.scrollTop : 0;
  if (app.screen !== 'run') helm.release();
  if (app.screen === 'title') { app.saved = store.load(); paint(S.title(app)); }
  else if (app.screen === 'select') paint(S.select(app));
  else if (run.phase === 'combat') combat.mount(ev);
  else paint(run.phase === 'over' ? S.over(run, app.meta) : S[run.phase](run, app));
  if (app.screen === 'run' && ['map', 'charter'].includes(run.phase)) {
    const sc = $('.scroller', root), at = $('.node.picked', root) || $('.node.can', root);
    centerMap(sc, at);
  } else if (y) $('.body', root).scrollTop = y;
  window.scrollTo(0, 0);
  if (!keep) input.turned();
  score();
  settleFocus();
}

const centerMap = (sc, at) => { sc.scrollTop = at ? at.offsetTop - sc.clientHeight * 0.62 : sc.scrollHeight; };
/** 旋转或改变窗口大小：版面由样式重排，这里只重算依赖高度的几处。选中的牌、弹层和已提交的局面都不动。 */
let turning = 0;
function refit() {
  cancelAnimationFrame(turning);
  turning = requestAnimationFrame(() => {
    untip();
    if (app.screen !== 'run') return;
    if (app.run.combat && $('.combat', root)) { combat.level(); $('.hand .card.picked', root)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    const sc = $('.mapscreen .scroller', root);
    if (sc) centerMap(sc, $('.node.picked', root) || $('.node.can', root));
  });
}
window.addEventListener('resize', refit);

/* ---------- 悬停说明（只给鼠标） ---------- */

let tipTimer = 0;
function untip() { clearTimeout(tipTimer); tipEl.className = ''; }
function tip(el) {
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => {
    if (!el.isConnected || sheet.open || combat.playing) return;
    if (el.dataset.do === 'card' && combat.sel) return; // 说明栏正写着效果与推演，提示框会盖住它
    const d = el.dataset, who = el.closest('.actor')?.dataset.who, c = combat.run?.combat, r = root.getBoundingClientRect();
    let html = '';
    if (d.do === 'card' && c) { const card = combat.hand.find(k => k.uid === Number(d.uid)); if (card) html = glossary(keywordsOf(card)) + sumsOf(card); } else if (el.matches('.chip.power')) html = `<b>能力</b>${[...new Set(c.powers.map(p => cardName(p)))].map(n => `<p>${n}</p>`).join('')}`;
    else if (d.term) html = `<b>${d.term}</b><p>${GLOSSARY[d.term]}</p>${termNow(app.run, d.term, e => foeName(c, e)).filter(t => !who || t.startsWith(who === 'p' ? '你' : foeName(c, c.enemies.find(e => e.uid === Number(who))))).map(t => `<p class="now">${t}</p>`).join('')}`;
    else if (d.relic) { const own = app.run.relics.find(k => k.id === d.relic); html = relicRow(d.relic, app.run.combat, own); } else if (d.slot) html = potionRow(app.run.potions[Number(d.slot)]);
    else if (d.do === 'foe' && c) { const e = c.enemies.find(k => k.uid === Number(d.uid)); html = `<b>${foeName(c, e)}</b><p>${ENEMIES[e.id].note}</p><p>点开查看完整行动循环。</p>`; }
    if (!html || html === glossary([])) return;
    tipEl.innerHTML = html;
    tipEl.className = 'show';
    const a = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    tipEl.style.left = `${Math.max(8, Math.min(r.width - w - 8, a.left + a.width / 2 - w / 2))}px`;
    tipEl.style.top = `${a.top - h - 12 > 4 ? a.top - h - 12 : a.bottom + 10}px`;
  }, 380);
}

function toast(text, life = 2600) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), life);
}

/* ---------- 弹层 ---------- */

/** nest 为真且已有弹层时，把原来那页收起来，看完词条还能回去。 */
let pages = [];
function openSheet(head, body, footer = '', cls = '', nest = false) {
  if (nest && sheet.open) { const y = $('.content', sheet)?.scrollTop ?? 0, held = document.createDocumentFragment(); held.append(...sheet.childNodes); pages.push({ held, cls: sheet.className, y, pick: sheetPick }); } else pages = [];
  sheet.className = cls;
  sheet.innerHTML = `<header><h2 id="sheet-title">${head}</h2><span class="acts">${pages.length ? btn('返回', 'back', { cls: 'quiet' }) : ''}<button class="btn quiet" data-do="close">关闭</button></span></header><div class="content">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}`;
  untip();
  if (!sheet.open) sheet.showModal();
  $('.content', sheet).scrollTop = 0;
  if (input.kind === 'key') input.first(sheet)?.focus();
}
function backSheet() {
  const p = pages.pop();
  if (!p) { closeSheet(); return; }
  sheet.className = p.cls; sheet.replaceChildren(p.held); sheetPick = p.pick;
  $('.content', sheet).scrollTop = p.y;
  if (input.kind === 'key') input.first(sheet)?.focus();
}
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('close', () => { if (sheet.open) return; sheetPick = null; pages = []; sheet.innerHTML = ''; settleFocus(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

function confirmSheet(head, text, label, fn) {
  openSheet(head, `<p>${text}</p>`, `${btn('再想想', 'close', { cls: 'quiet' })}${btn(label, 'sheetConfirm', { cls: 'gold' })}`, 'small');
  sheetPick = { fn };
}

/** 选牌：先看差异，再确认，关闭即取消。count 大于 1 时可多选，fn 收到编号数组。 */
function pickCard({ head, mode, note, fn, count = [1, 1] }) {
  const { run } = app;
  openSheet(head, `<p>${note}</p><div class="cards">${sortDeck(run.deck).map(c => { const why = pickReason(mode, c, run); return `<div class="ware">${cardHtml(c, `data-do="pickCard" data-uid="${c.uid}"`, { disabled: why })}${why ? `<em>${why}</em>` : ''}</div>`; }).join('')}</div>`,
    `<div class="compare" aria-live="polite"><span>还没有选牌</span></div>${btn('确认', 'sheetConfirm', { cls: 'gold', off: '先选牌' })}`, 'large');
  sheetPick = { mode, fn, uids: [], min: count[0], max: count[1] };
}

function pickSlot(id, fn) {
  if (app.run.potions.includes(null)) { fn(undefined); return; }
  openSheet('药水槽已满', `<p>要收下“${POTIONS[id].name}”，得换掉一瓶。关闭则保留原来的药水，也不会扣钱。</p><div class="choices">${app.run.potions.map((p, i) => `<button class="pick" data-do="pickSlot" data-slot="${i}">${potionRow(p)}<em>换掉这瓶</em></button>`).join('')}</div>`);
  sheetPick = { fn };
}

const deckSheet = (head, list, note = '') => openSheet(head, `${note ? `<p>${note}</p>` : ''}${list.length ? `<div class="cards">${sortDeck(list).map(c => cardHtml(c, `data-do="cardInfo" data-id="${c.id}" data-up="${c.up ? 1 : 0}"`)).join('')}</div>` : '<p>这里还没有牌。</p>'}`, '', 'large');

/** 战斗中查看手牌详情时，列出当前加成的完整算式。 */
const sumsOf = card => {
  const { combat: c } = app.run || {};
  if (app.screen !== 'run' || !c || !card.uid) return '';
  const sums = formula(card.id, card.up, liveContext(app.run, needsTarget(CARDS[card.id]) ? c.enemies.find(e => e.uid === combat.target()) : null, card));
  return sums.length ? `<h3>现在打出</h3>${sums.map(t => `<p class="sum">${t}。</p>`).join('')}` : '';
};

/** 状态一行一条：层数、还剩多久，词语可以点开。 */
const statusList = (who, mine) => { const l = STATUS.filter(([k]) => who[k] > 0); return l.length ? `<dl class="gloss links">${l.map(([k, n]) => `<dt>${word(n)}</dt><dd>${lasting(who, k, mine)}。</dd>`).join('')}</dl>` : ''; };
const cycle = (moves, now, head) => `<h3>${head}</h3><ol class="moves">${moves.map((m, i) => `<li class="${i === now ? 'now' : ''}">${m.map(moveText).join('，')}${i === now ? '（下一步）' : ''}</li>`).join('')}</ol>`;

const HELP = `<p>你是晴邮局最后一班船的送信人。穿过三片云海，打倒守住风站的首领，把灯点亮。</p>
<h3>一个回合</h3><p>每回合有 3 点能量，通常抽 5 张牌。选牌后按“打出”，攻击牌也可以直接点敌人，用鼠标还能把牌拖过去。按钮下方写着打出、寄出和现在结束各会失去多少生命。敌人头顶写着下一步要做什么，数字已经算好各种加减。没打出的手牌在回合结束时弃掉。</p>
<h3>寄给明天</h3><p>每回合可以免费寄出一张手牌。它下回合必定回到手里，占掉一张抽牌数。每收到第二封，那封信当回合减 1 费。敌人防守时，把贵的牌寄出去很划算。</p>
<h3>委托</h3><p>每幕开始会收到两封委托，选一封带上。抵达第 9 层时核对一次，完成就有报酬，没完成也不受罚。海图旁边随时能看到进度，以及走哪条路还来得及。</p>
<h3>操作</h3><p>触屏：点一下选牌，再点敌人或按钮；按住牌或敌人约半秒看详情，点人物下方的血条看全部状态。横屏时点“展开手牌”看完整牌面。鼠标：悬停看说明，点选或拖出牌面，右键取消。键盘：方向键移动，回车确认，数字键选牌，M 寄信，E 结束回合，Esc 取消或关闭。动画播放时点任意处可以跳过。</p>
<h3>难度</h3>${Object.values(DIFFS).map(d => `<p><b>${d.name}</b>　${d.text}</p>`).join('')}
<h3>词语</h3>${glossary(null, true)}`;

/* ---------- 操作表 ---------- */

const begin = (seed, char, diff) => {
  const s = String(seed || '').trim() || String(Math.floor(Math.random() * 90000000) + 10000000);
  app.run = newRun({ seed: s, char, diff, runId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` });
  app.meta = { ms: 0 };
  clock = Date.now();
  app.screen = 'run';
  app.pickedNode = null;
  helm.take();
  if (persist()) render();
};
const startNew = (seed, char, diff) => {
  const saved = store.load();
  store.adopt(saved); // 以确认框里给玩家看到的这份为准，确认前若又变了就会拒写
  if (saved?.run && !saved.run.result || saved?.error) {
    confirmSheet('放下现在的航程？', saved.error ? '旧存档无法读取。重新出发会开始新的航程，读不出来的原文另存一份。' : `${CHARACTERS[saved.run.char].name}已经走到第 ${saved.run.act} 幕${saved.run.floor ? `第 ${saved.run.floor} 层` : '起点'}。重新出发会覆盖这份进度。`, '重新出发', () => { closeSheet(); if (saved.error) store.keepBroken(saved.texts); begin(seed, char, diff); });
  } else begin(seed, char, diff);
};

const DO = {
  title() { app.screen = 'title'; render(); },
  select() { app.seedDraft = ''; app.screen = 'select'; render(); },
  begin() { startNew($('#seed').value, app.char, app.diff); },
  pickChar(d) { app.seedDraft = $('#seed').value; app.char = d.char; render({ keep: true }); $(`[data-char="${d.char}"]`, root).focus({ preventScroll: true }); },
  pickDiff(d) { app.seedDraft = $('#seed').value; app.diff = d.diff; render({ keep: true }); $(`[data-diff="${d.diff}"]`, root).focus({ preventScroll: true }); },
  retry() { startNew(app.run.seed, app.run.char, app.run.diff); },
  continue() {
    const s = store.load();
    // 存档写不进去时，这一页手里的进度比存档新，不能拿旧的盖回来。
    if (shared.unsaved && app.run && !store.conflict()) { helm.take(); app.screen = 'run'; clock = Date.now(); render(); return; }
    if (!s?.run) { toast('没有可以继续的航程'); render(); return; }
    if (s.recovered && s.texts.length) store.keepBroken(s.texts);
    store.adopt(s); helm.take(); setUnsaved(false);
    app.run = s.run; app.meta = { ms: 0, ...s.meta }; clock = Date.now(); app.screen = 'run'; app.pickedNode = null; render();
    if (s.recovered) toast('最新的一份存档读不出来，已从能读的一份继续', 5200);
  },
  reread() { closeSheet(); DO.continue(); },
  help() { openSheet('航海小抄', HELP); },
  menu() {
    openSheet('菜单', `<div class="menu">${btn('航海小抄', 'help')}${btn('声音与动画', 'settings')}${btn(app.prefs.helped ? '重看新手引导' : '从头再看引导', 'tipReplay')}${btn(shared.unsaved ? '回到标题' : '回到标题（自动保存）', 'toTitle')}${btn('结束这次航程', 'abandonAsk', { cls: 'danger' })}</div>${shared.unsaved ? `<p class="warn">本次进度仅保留在当前页面。${esc(store.why || '浏览器不允许写入')}。可以照常玩下去，但刷新或关闭页面后会丢失。</p>` : ''}<p class="dimtext">送信人：${CHARACTERS[app.run.char].name}　难度：${DIFFS[app.run.diff].name}　种子：${esc(app.run.seed)}<br>存档版本 ${SAVE_VERSION}　规则版本 ${RULES_VERSION}</p>`, '', 'small');
  },
  settings() {
    const { prefs } = app, bar = (k, name) => `<label class="slide"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(prefs[k] * 100)}" data-vol="${k}" aria-label="${name}"><output>${Math.round(prefs[k] * 100)}</output></label>`;
    openSheet('声音与动画', `<h3>声音</h3><button class="btn wide" data-do="muteHere" aria-pressed="${prefs.muted}">${prefs.muted ? '已静音，点按打开声音' : '声音已开，点按静音'}</button>${bar('volume', '总音量')}${bar('music', '音乐')}${bar('sfx', '音效')}
      <h3>动画</h3><div class="modes" role="group" aria-label="动画速度">${Object.entries(MOTIONS).map(([k, m]) => `<button class="btn" data-do="motion" data-motion="${k}" aria-pressed="${app.motion === k}">${m.name}</button>`).join('')}</div>
      <p class="dimtext">${prefs.motion === 'auto' ? `还没有选过，现在跟随系统设置：${MOTIONS[app.motion].name}。` : '已按你的选择固定。'}减少动态会去掉位移和粒子，数字与文字照常显示。</p>${prefs.motion === 'auto' ? '' : btn('改回跟随系统', 'motion', { cls: 'quiet', data: 'data-motion="auto"' })}
      ${app.screen === 'run' ? '' : `<h3>其他</h3><div class="menu">${btn('重看新手引导', 'tipReplay')}${btn('清除航程存档', 'wipeAsk', { cls: 'danger', off: app.saved ? null : '现在没有航程存档' })}</div>`}`, '', 'small');
  },
  motion(d) { app.prefs.motion = d.motion; store.savePrefs(app.prefs); document.body.classList.toggle('calm', app.calm); combat.skip(); DO.settings(); $(`[data-motion="${d.motion === 'auto' ? app.motion : d.motion}"]`, sheet)?.focus(); },
  mute() { setMuted(!app.prefs.muted); },
  muteHere() { setMuted(!app.prefs.muted); DO.settings(); },
  toTitle() { combat.skip(); closeSheet(); DO.title(); },
  abandonAsk() { confirmSheet('结束这次航程？', '这一程会直接结算，不能继续。', '结束航程', () => { closeSheet(); dispatch({ type: 'abandon' }); }); },
  close: closeSheet,
  back: backSheet,
  tipNext() { const id = nextTip(app.run, app.prefs.seen)?.id; if (id) seen(id); recoach(); },
  tipSkip() { app.prefs.helped = true; store.savePrefs(app.prefs); recoach(); toast('引导已关闭，菜单里可以重看'); },
  tipReplay() { app.prefs.helped = false; app.prefs.seen = []; store.savePrefs(app.prefs); closeSheet(); recoach(); toast(app.screen === 'run' && app.run.combat ? '引导从头开始' : '引导会在下一场战斗里从头开始'); },
  wipeAsk() { confirmSheet('清除航程存档？', '正在进行的航程和上次的明信片都会清掉，不能找回。声音与动画设置不受影响。', '清除', () => { const done = store.clear(); app.run = null; setUnsaved(false); closeSheet(); render(); toast(done ? '航程存档已清除' : '浏览器不允许改动存档'); }); },
  sheetConfirm() { const p = sheetPick; if (!p || (p.mode && p.uids.length < p.min)) return; p.fn(p.mode ? p.uids[0] : undefined, p.uids); },
  viewDeck() { deckSheet(`牌组 ${app.run.deck.length} 张`, app.run.deck); },
  viewStarter() { deckSheet('起始牌组', CHARACTERS[app.char].deck.map((id, i) => ({ uid: i, id, up: false }))); },
  viewMap() { openSheet('航线', `<div class="scroller">${S.mapPanel(app.run, null, true)}</div>`, '', 'large mapsheet'); $('.node.here', sheet)?.scrollIntoView({ block: 'center' }); },
  relics(d) {
    openSheet(`遗物 ${app.run.relics.length} 件`, app.run.relics.map(r => relicRow(r.id, app.run.combat, r)).join(''));
    const row = d.relic && $(`[data-row="${d.relic}"]`, sheet);
    if (row) { row.classList.add('focus'); row.scrollIntoView({ block: 'nearest' }); }
  },
  term(d) {
    const c = app.screen === 'run' && app.run?.combat, now = c ? termNow(app.run, d.term, e => foeName(c, e)) : [], more = related(d.term);
    openSheet(d.term, `<p>${GLOSSARY[d.term]}</p>${now.length ? `<h3>现在</h3>${now.map(t => `<p class="now">${t}</p>`).join('')}` : ''}${more.length ? `<h3>相关词语</h3><p class="words">${more.map(word).join('')}</p>` : ''}`, '', 'small', true);
  },
  /** 自己的全部状态：层数、还剩多久、能力牌与逆风。 */
  status() {
    const { run } = app, c = run.combat, v = combat.view, { res, name } = CHARACTERS[run.char];
    openSheet(name, `<p>生命 <b>${run.hp}/${run.maxHp}</b>，格挡 <b>${c.player.block}</b>，${res.name} <b>${v[res.key]}/${res.cap}</b></p>${statusList(c.player, true)}
      <p class="words">${word('格挡')}${word(res.name)}${run.char === 'ling' ? word('开花') : ''}${word('寄信')}${word('逆风')}</p>
      ${c.powers.length ? `<h3>生效中的能力</h3><div class="cards">${sortDeck(c.powers).map(p => cardHtml(p, `data-do="cardInfo" data-id="${p.id}" data-up="${p.up ? 1 : 0}"`)).join('')}</div>` : '<p class="dimtext">还没有打出能力牌。</p>'}<h3>逆风</h3><p>${gustNow(c.turn)}</p>`);
  },
  /** 完整牌面的手牌。横屏的手牌只显示牌名和牌文，要看卡图、类型和稀有度就从这里看。 */
  hand() {
    const { run } = app, live = liveContext(combat.face), held = run.combat.pending;
    openSheet(`手牌 ${combat.hand.length} 张`, combat.hand.length ? `<p class="dimtext">点一张就选中它，按住看升级前后和词语。</p><div class="cards">${combat.hand.map(k => { const why = held ? null : playBlocked(run, k); return `<div class="ware">${cardHtml(k, `data-do="handPick" data-uid="${k.uid}"`, { live })}${why ? `<em>${why}</em>` : ''}</div>`; }).join('')}</div>` : '<p>手里没有牌。</p>', '', 'large');
  },
  handPick(d) { closeSheet(); if (!combat.playing?.blocking) combat.select({ uid: Number(d.uid) }); $('.hand .card.picked', root)?.scrollIntoView({ block: 'nearest', inline: 'center' }); },
  pile(d) {
    const c = combat.view;
    deckSheet({ draw: '抽牌堆', discard: '弃牌堆', exhaust: '消耗牌堆' }[d.pile] + ` ${c[d.pile].length} 张`, c[d.pile], d.pile === 'draw' ? '按名称排列，不代表抽牌顺序。' : '');
  },
  log() { openSheet('战斗记录', `<ol class="log">${(app.run.combat?.log || app.run.lastLog).slice(-60).reverse().map(l => `<li><i>${l.turn}</i>${esc(l.text)}</li>`).join('')}</ol>`); },
  cardInfo(d) {
    const card = d.id ? { id: d.id, up: d.up === '1', ...(d.uid ? combat.hand.find(k => k.uid === Number(d.uid)) : {}) } : combat.hand.find(k => k.uid === combat.sel?.uid);
    if (!card) return;
    const base = { id: card.id, up: false }, up = { id: card.id, up: true }, temp = CARDS[card.id].rarity === 'temp';
    openSheet(cardName(card), temp ? `<div class="cards pair">${cardHtml(base)}</div><p>临时牌，不能升级，也不能寄出。回合结束时没打出就会消耗。</p>${glossary(keywordsOf(card), true)}` : `<div class="cards pair"><figure>${cardHtml(base)}<figcaption>原版</figcaption></figure><figure>${cardHtml(up)}<figcaption>升级后</figcaption></figure></div>${CARDS[card.id].note ? `<p class="note">${CARDS[card.id].note}</p>` : ''}${sumsOf(card)}${glossary(keywordsOf(card), true)}`, '', '', true);
  },
  foe(d) {
    if (combat.sel && combat.selNeedsTarget() && !d.peek) { DO.target(d); return; }
    const e = app.run.combat.enemies.find(k => k.uid === Number(d.uid)), def = ENEMIES[e.id], seen = combat.seen.foes[e.uid];
    openSheet(def.name, `<div class="foeinfo"><div class="portrait">${ACTORS[e.id]}</div><div><p>${def.note}</p><p>生命 ${e.hp}/${e.maxHp}，格挡 ${e.block}，力量 ${e.str}</p><p>${seen.hits.length ? `这次攻击合计 <b>${seen.hits.reduce((a, b) => a + b, 0)}</b>，预计穿过格挡 <b>${seen.through}</b>。` : '这次不攻击。'}</p></div></div>${statusList(e, false)}${cycle(movesFor(e.id, 0, e.diff), e.phase ? -1 : e.move, def.phase ? '第一段行动循环' : '行动循环')}${def.phase ? `<p class="turning">${e.phase ? `已变招：${def.phase.title}` : e.pending ? `生命已过半，做完${movesOf(e)[e.move].some(o => o.op === 'charge') ? '蓄势和预告的那一击' : '这次行动'}就变招` : `生命首次降到 ${phaseLine(e)} 或以下时变招：${def.phase.title}`}。${def.phase.hint}</p>${cycle(movesFor(e.id, 1, e.diff), e.phase ? e.move : -1, '第二段行动循环')}` : ''}<h3>逆风</h3><p>${gustNow(app.run.combat.turn)}</p><p class="dimtext">循环里写的是${DIFFS[e.diff].name}难度的基础数值，头顶的数字还计入了力量、虚弱与易伤。</p>`);
  },

  /* 战斗 */
  card(d) {
    combat.toggleCard(Number(d.uid));
    if (input.kind !== 'key' || !combat.sel) return;
    (combat.selNeedsTarget() ? $(`.foe .fig[data-uid="${combat.target()}"]`, root) : $('.strip [data-do="confirm"]:not(:disabled)', root))?.focus({ preventScroll: true });
  },
  target(d) {
    if (!combat.sel || !combat.selNeedsTarget()) combat.aimed = Number(d.uid);
    if (combat.sel && combat.selNeedsTarget()) combat.confirm(Number(d.uid));
    else DO.foe(d);
  },
  confirm() { combat.confirm(); },
  cancel() { combat.select(null); },
  mail() {
    if (app.run.combat.pending) { toast('先选好要弃的牌'); return; }
    if (app.run.combat.envelope) { DO.term({ term: '寄信' }); return; }
    if (!combat.sel?.uid) { toast('先选一张手牌，再寄出'); return; }
    dispatch({ type: 'mail', uid: combat.sel.uid });
  },
  endTurn() { if (app.run.combat.pending) toast('先选好要弃的牌'); else if (performance.now() >= combat.guard) dispatch({ type: 'endTurn' }); },
  potion(d) {
    const slot = Number(d.slot), id = app.run.potions[slot];
    if (app.run.combat?.pending) { toast('先选好要弃的牌'); return; }
    if (app.run.combat) { combat.select(combat.sel?.slot === slot ? null : { slot }); return; }
    openSheet('药水', `${potionRow(id)}<p class="dimtext">药水只能在战斗中使用。</p>`, btn('丢弃这瓶', 'dropPotion', { cls: 'danger', data: `data-slot="${slot}"` }), 'small');
  },
  dropPotion(d) {
    const slot = Number(d.slot);
    confirmSheet('丢弃药水？', `“${POTIONS[app.run.potions[slot]].name}”会被倒掉，不能找回。`, '丢弃', () => { closeSheet(); dispatch({ type: 'dropPotion', slot }); });
  },

  /* 航行 */
  charter(d) { dispatch({ type: 'charter', kind: d.kind }); },
  deliver() { pickCard({ head: '给哪一张描金', mode: 'charter', note: '委托的报酬：免费升级一张非基础牌。', fn: uid => { closeSheet(); dispatch({ type: 'deliver', uid }); } }); },
  leaveDelivery() { dispatch({ type: 'leaveDelivery' }); },
  node(d) { if (sheet.open) return; const y = $('.scroller', root).scrollTop; app.pickedNode = d.node; render(); $('.scroller', root).scrollTop = y; $(`[data-node="${d.node}"]`, root)?.focus({ preventScroll: true }); },
  travel() { dispatch({ type: 'travel', node: app.pickedNode }); },
  takeCard(d) { dispatch({ type: 'takeCard', index: Number(d.index) }); },
  skipRelic() { dispatch({ type: 'skipRelic' }); },
  skipCard() { dispatch({ type: 'skipCard' }); },
  takeRelic(d) { dispatch({ type: 'takeRelic', index: Number(d.index) }); },
  takePotion() { pickSlot(app.run.reward.potion, slot => { closeSheet(); dispatch({ type: 'takePotion', slot }); }); },
  leaveReward() {
    const r = app.run.reward, left = [r.cards && '牌奖', r.relics.length && '遗物', r.potion && '药水'].filter(Boolean);
    if (left.length) confirmSheet('还有东西没拿', `${left.join('、')}还没有处理，离开后就拿不到了。`, '直接离开', () => { closeSheet(); dispatch({ type: 'leaveReward' }); });
    else dispatch({ type: 'leaveReward' });
  },
  buyCard(d) { dispatch({ type: 'buyCard', index: Number(d.index) }); },
  buyRelic(d) { dispatch({ type: 'buyRelic', index: Number(d.index) }); },
  buyPotion(d) { const index = Number(d.index); pickSlot(app.run.shop.potions[index].id, slot => { closeSheet(); dispatch({ type: 'buyPotion', index, slot }); }); },
  removeCard() { pickCard({ head: '删掉哪一张', mode: 'remove', note: '选中的牌会从牌组里永久移除。', fn: uid => { closeSheet(); dispatch({ type: 'removeCard', uid }); } }); },
  leaveShop() { dispatch({ type: 'leaveShop' }); },
  sleep() { dispatch({ type: 'sleep' }); },
  forge() { pickCard({ head: '给哪一张描金', mode: 'upgrade', note: '升级后，这一程一直有效。', fn: uid => { closeSheet(); dispatch({ type: 'forge', uid }); } }); },
  leaveRest() { dispatch({ type: 'leaveRest' }); },
  option(d) {
    const opt = EVENTS[app.run.event.id].options.find(o => o.id === d.option), go = extra => { closeSheet(); dispatch({ type: 'event', option: opt.id, ...extra }); };
    if (opt.pick === 'potion') {
      openSheet('选一瓶风', `<div class="choices">${app.run.event.roll.potions.map((id, i) => `<button class="pick" data-do="pickPotion" data-index="${i}">${potionRow(id)}</button>`).join('')}</div><p class="dimtext">选好才会付 35 金。</p>`);
      sheetPick = { fn: potion => pickSlot(app.run.event.roll.potions[potion], slot => go({ potion, slot })) };
    } else if (opt.pick === 'ownPotion') {
      openSheet('交出哪一瓶', `<div class="choices">${app.run.potions.map((p, i) => (p ? `<button class="pick" data-do="pickSlot" data-slot="${i}">${potionRow(p)}</button>` : '')).join('')}</div>`);
      sheetPick = { fn: slot => go({ slot }) };
    } else if (opt.pick) pickCard({ head: opt.label, mode: opt.pick, note: `${opt.cost(app.run, app.run.event.roll)}。${opt.note}`, count: opt.count?.(app.run), fn: (uid, uids) => go(opt.count ? { uids } : { uid }) });
    else go({});
  },
  leaveEvent() { const { id, echo } = app.run.event; if (dispatch({ type: 'leaveEvent' }) && !echo) toast(EVENTS[id].bye, 3200); },
  sail() { dispatch({ type: 'sail' }); },

  /* 弹层内的选择 */
  pickCard(d, el) {
    const { run } = app, uid = Number(d.uid), card = run.deck.find(c => c.uid === uid), why = pickReason(sheetPick.mode, card, run);
    if (why) { toast(why); return; }
    const p = sheetPick, on = p.uids.includes(uid);
    if (p.max > 1) {
      if (!on && p.uids.length >= p.max) { toast(`最多选 ${p.max} 张，先取消一张`); return; }
      p.uids = on ? p.uids.filter(u => u !== uid) : [...p.uids, uid];
    } else {
      p.uids = [uid];
      $$('.card.picked', sheet).forEach(c => c.classList.remove('picked'));
    }
    el.classList.toggle('picked', p.uids.includes(uid));
    el.setAttribute('aria-pressed', p.uids.includes(uid));
    const list = p.uids.map(u => run.deck.find(c => c.uid === u)), same = run.deck.filter(c => c.id === card.id).length;
    const ups = ['upgrade', 'upgradeBasic', 'charter'].includes(p.mode);
    $('.compare', sheet).innerHTML = !list.length ? '<span>还没有选牌</span>'
      : p.max > 1 ? `<span>已选 ${list.length} 张：${list.map(c => `“${cardName(c)}”`).join('、')}${list.length < p.min ? `，还要选 ${p.min - list.length} 张` : ''}</span>`
        : ups ? `<div class="cards pair">${cardHtml(card)}<b>→</b>${cardHtml({ id: card.id, up: true })}</div><span>牌组里共有 ${same} 张“${CARDS[card.id].name}”，只升级这一张。</span>`
          : `<span>已选“${cardName(card)}”，牌组里共有 ${same} 张同名牌。</span>`;
    $('footer [data-do="sheetConfirm"]', sheet).disabled = list.length < p.min;
  },
  pickSlot(d) { sheetPick?.fn(Number(d.slot)); },
  pickPotion(d) { sheetPick?.fn(Number(d.index)); },
};

/* ---------- 输入 ---------- */

/** 点了会发声的控件。出牌、寄信、结束回合有自己的声音，这里只管其余按钮。 */
const QUIET = new Set(['confirm', 'mail', 'endTurn', 'travel', 'target', 'mute', 'sleep']);
const input = new Input({ root, sheet, combat, act: {
  tap(el) {
    if (el.getAttribute('aria-disabled') === 'true') { toast($('em', el.parentElement)?.textContent || '现在不能选'); app.audio.sfx('deny'); return; }
    if (!QUIET.has(el.dataset.do)) app.audio.sfx('tap');
    DO[el.dataset.do]?.(el.dataset, el);
  },
  /** 拖起一张牌等于选中它，预览照常显示。 */
  lift(uid) {
    if (app.run.combat.pending) { toast('先选好要弃的牌'); return false; }
    combat.select({ uid });
    return true;
  },
  drop(uid, zone) {
    if (!combat.sel || combat.sel.uid !== uid || !zone) { combat.select(null); return; }
    const aim = combat.selNeedsTarget();
    if (zone.kind === 'mail') DO.mail();
    else if (aim && zone.kind === 'foe') combat.confirm(zone.uid);
    else if (!aim) combat.confirm();
    else combat.select(null);
  },
  /** 触屏长按：手牌看牌面与词语，敌人看行动循环，其余牌看升级前后。 */
  hold(el) {
    const { run } = app;
    if (el.matches('.hand .card')) { const card = combat.hand.find(k => k.uid === Number(el.dataset.uid)); if (card) DO.cardInfo({ id: card.id, up: card.up ? '1' : '0', uid: card.uid }); } else if (el.matches('.foe') && !sheet.open) DO.foe({ uid: el.dataset.who, peek: true });
    else if (el.matches('.relic')) DO[el.dataset.do]?.(el.dataset, el);
    else if (el.matches('.hero') && !sheet.open) DO.status();
    else if (el.dataset.do === 'handPick') { const card = combat.hand.find(k => k.uid === Number(el.dataset.uid)); if (card) DO.cardInfo({ id: card.id, up: card.up ? '1' : '0', uid: card.uid }); }
    else if (el.matches('.slot') && run.potions[el.dataset.slot] && !sheet.open) openSheet('药水', potionRow(run.potions[el.dataset.slot]), '', 'small');
    else if (el.matches('.card') && !sheet.open) {
      const i = Number(el.dataset.index), id = { takeCard: run.reward?.cards?.[i], buyCard: run.shop?.cards[i] }[el.dataset.do];
      if (id) DO.cardInfo({ id: id.id, up: id.up ? '1' : '0' });
    }
  },
  cancel() { if (combat.sel && app.run?.combat) combat.select(null); },
  tip, untip,
} });

function setMuted(v) {
  app.prefs.muted = shared.muted = v;
  store.savePrefs(app.prefs);
  app.audio.apply(app.prefs);
  for (const b of $$('.mute')) b.outerHTML = muteBtn();
  if (!v) { app.audio.unlock(); app.audio.sfx('tap'); }
}
sheet.addEventListener('input', e => {
  const k = e.target.dataset?.vol;
  if (!k) return;
  app.prefs[k] = Number(e.target.value) / 100;
  $('output', e.target.parentElement).textContent = e.target.value;
  app.audio.apply(app.prefs);
});
sheet.addEventListener('change', e => { if (e.target.dataset?.vol) { store.savePrefs(app.prefs); app.audio.sfx('coin'); } });
// 浏览器只允许在用户操作里开声音，之后每次操作顺便确认一下是否被系统打断。
for (const type of ['pointerup', 'keydown', 'click']) document.addEventListener(type, () => { if (!app.prefs.muted) app.audio.unlock(); }, true);
/** 切到后台：声音挂起，画面直接对齐到已提交的状态。回来时接着放同一首。 */
function shade() { app.audio.hide(document.hidden); if (document.hidden) { combat.skip(); combat.flush(); crossing?.cancel(); veil.className = ''; } }
document.addEventListener('visibilitychange', shade);
window.addEventListener('pagehide', () => app.audio.hide(true));

// 别的页面写了存档，或本页从后台回来时，立即核对是否已经过时。
window.addEventListener('storage', stale);
document.addEventListener('visibilitychange', () => { if (!document.hidden) stale(); });
window.addEventListener('pageshow', () => { app.audio.hide(document.hidden); stale(); });
motion.addEventListener('change', () => document.body.classList.toggle('calm', app.calm));
window.addEventListener('error', () => toast('出了点小状况，刷新后可从上一步继续'));

$('#defs').innerHTML = DEFS;
shared.muted = app.prefs.muted;
app.audio.apply(app.prefs);
render();
export { app, combat, input, RELICS };
