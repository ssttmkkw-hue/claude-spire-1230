import { act, newRun, pickReason, SAVE_VERSION } from '../core/run.js';
import { CHARACTERS } from '../data/cards.js';
import { ENEMIES, movesOf, phaseLine } from '../data/enemies.js';
import { EVENTS } from '../data/events.js';
import { GLOSSARY } from '../data/acts.js';
import { needsTarget } from '../core/combat.js';
import { formula, liveContext } from '../core/describe.js';
import { DEFS } from '../art/defs.js';
import { ACTORS } from '../art/actors.js';
import { Store } from '../save.js';
import { CombatView, moveText } from './combat.js';
import * as S from './screens.js';
import { $, $$, btn, CARDS, cardHtml, cardName, esc, glossary, keywordsOf, POTIONS, potionRow, relicRow, RELICS, sortDeck } from './view.js';

const root = $('#app'), sheet = $('#sheet'), toastEl = $('#toast');
let storage;
try { storage = window.localStorage; } catch { storage = { getItem: () => null, setItem() { throw new Error('不可用'); }, removeItem() {} }; }
const store = new Store(storage);
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

const app = {
  run: null, meta: { ms: 0 }, screen: 'title', saved: null, seedDraft: '', char: 'lan', pickedNode: null,
  prefs: store.prefs(),
  get calm() { return this.prefs.calm || motion.matches; },
  dispatch, render, paint,
};
const combat = new CombatView(root, app);
let clock = Date.now(), warned = false, sheetPick = null, toastTimer = 0;

/* ---------- 提交与渲染 ---------- */

function persist() {
  if (store.save(app.run, app.meta)) return true;
  if (store.blocked) { conflictSheet(store.blocked); return false; }
  if (!warned) {
    warned = true;
    toast('浏览器不允许写入存档，本次进度仅保留在当前页面');
  }
  return true;
}

const CLASH = {
  cleared: '这段航程的存档已经在别处清除。', other: '别的页面已经开始了另一段航程。',
  over: '这段航程已经在别的页面结算。', newer: '这段航程已经在别的页面往前走了。',
};
/** 本页面落后于存档：停止写入，只提供重新读取。原存档不动。 */
function conflictSheet({ kind, run }) {
  openSheet('这一页已经过时', `<p>${CLASH[kind]}为免盖掉新的进度，这一页不再写入。</p>${run ? '<p>读取最新进度后可以接着走。</p>' : ''}`, `${btn('回到标题', 'toTitle', { cls: 'quiet' })}${run ? btn('读取最新进度', 'reread', { cls: 'gold' }) : ''}`, 'small');
}
/** 航程进行中每次行动前先核对，避免在旧局面上继续。 */
function stale() {
  const clash = app.screen === 'run' && store.conflict();
  if (clash) { combat.skip(); conflictSheet(clash); }
  return !!clash;
}

function dispatch(action) {
  combat.skip();
  if (stale()) return false;
  const before = app.run;
  const r = act(before, { rev: before.rev, ...action });
  if (!r.ok) { toast(r.error); return false; }
  const now = Date.now();
  app.meta.ms += Math.min(now - clock, 120000);
  clock = now;
  app.run = r.run;
  if (action.type === 'travel') app.pickedNode = null;
  if (before.combat && !r.run.combat && !r.run.result && !app.prefs.helped) { app.prefs.helped = true; store.savePrefs(app.prefs); }
  if (!persist()) return false;
  if (before.combat && action.type !== 'abandon' && action.type !== 'dropPotion') {
    combat.play(r.ev, action, () => {
      if (app.run.combat) { combat.update(); if (action.type === 'endTurn') combat.guard = performance.now() + 350; } else render();
    });
  } else if (before.combat && r.run.combat) { combat.sel = null; combat.update(); }
  else render({ keep: before.phase === r.run.phase });
  return true;
}

/** 整页换新，但同一场景的背景沿用原来的节点，免得每次点按都重新解码、闪一下。 */
function paint(html) {
  const old = $('.backdrop[data-scene]', root);
  root.innerHTML = html;
  const now = $('.backdrop[data-scene]', root);
  if (old && now?.dataset.scene === old.dataset.scene) now.replaceWith(old);
}

function render({ keep = false } = {}) {
  document.body.classList.toggle('calm', app.calm);
  const { run } = app;
  const y = keep ? $('.body', root)?.scrollTop : 0;
  if (app.screen === 'title') { app.saved = store.load(); paint(S.title(app)); }
  else if (app.screen === 'select') paint(S.select(app));
  else if (run.phase === 'combat') combat.mount();
  else paint(run.phase === 'over' ? S.over(run, app.meta) : S[run.phase](run, app));
  if (app.screen === 'run' && ['map', 'charter'].includes(run.phase)) {
    const sc = $('.scroller', root), at = $('.node.picked', root) || $('.node.can', root);
    sc.scrollTop = at ? at.offsetTop - sc.clientHeight * 0.62 : sc.scrollHeight;
  } else if (y) $('.body', root).scrollTop = y;
  window.scrollTo(0, 0);
}

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

/* ---------- 弹层 ---------- */

function openSheet(head, body, footer = '', cls = '') {
  sheet.className = cls;
  sheet.innerHTML = `<header><h2>${head}</h2><button class="btn quiet" data-do="close">关闭</button></header><div class="content">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}`;
  if (!sheet.open) sheet.showModal();
  $('.content', sheet).scrollTop = 0;
}
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('close', () => { sheetPick = null; sheet.innerHTML = ''; });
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

const cycle = (moves, now, head) => `<h3>${head}</h3><ol class="moves">${moves.map((m, i) => `<li class="${i === now ? 'now' : ''}">${m.map(moveText).join('，')}${i === now ? '（下一步）' : ''}</li>`).join('')}</ol>`;

const HELP = `<p>你是晴邮局最后一班船的送信人。穿过三片云海，打倒守住风站的首领，把灯点亮。</p>
<h3>一个回合</h3><p>每回合有 3 点能量，通常抽 5 张牌。选牌后按“打出”，攻击牌也可以直接点敌人。敌人头顶写着下一步要做什么，数字已经算好各种加减。没打出的手牌在回合结束时弃掉。</p>
<h3>寄给明天</h3><p>每回合可以免费寄出一张手牌。它下回合必定回到手里，占掉一张抽牌数。每收到第二封，那封信当回合减 1 费。敌人防守时，把贵的牌寄出去很划算。</p>
<h3>委托</h3><p>每幕开始会收到两封委托，选一封带上。抵达第 9 层时核对一次，完成就有报酬，没完成也不受罚。海图旁边随时能看到进度，以及走哪条路还来得及。</p>
<h3>词语</h3>${glossary()}`;

/* ---------- 操作表 ---------- */

const begin = (seed, char) => {
  const s = String(seed || '').trim() || String(Math.floor(Math.random() * 90000000) + 10000000);
  app.run = newRun({ seed: s, char, runId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` });
  app.meta = { ms: 0 };
  clock = Date.now();
  app.screen = 'run';
  app.pickedNode = null;
  if (persist()) render();
};
const startNew = (seed, char) => {
  const saved = store.load();
  store.adopt(saved); // 以确认框里给玩家看到的这份为准，确认前若又变了就会拒写
  if (saved?.run && !saved.run.result || saved?.error) {
    confirmSheet('放下现在的航程？', saved.error ? '旧存档无法读取。重新出发会开始新的航程，读不出来的原文另存一份。' : `${CHARACTERS[saved.run.char].name}已经走到第 ${saved.run.act} 幕${saved.run.floor ? `第 ${saved.run.floor} 层` : '起点'}。重新出发会覆盖这份进度。`, '重新出发', () => { closeSheet(); if (saved.error) store.keepBroken(saved.text); begin(seed, char); });
  } else begin(seed, char);
};

const DO = {
  title() { app.screen = 'title'; render(); },
  select() { app.seedDraft = ''; app.screen = 'select'; render(); },
  begin() { startNew($('#seed').value, app.char); },
  pickChar(d) { app.seedDraft = $('#seed').value; app.char = d.char; const y = $('.body', root).scrollTop; render(); $('.body', root).scrollTop = y; $(`[data-char="${d.char}"]`, root).focus({ preventScroll: true }); },
  retry() { startNew(app.run.seed, app.run.char); },
  continue() {
    const s = store.load();
    if (!s?.run) { toast('没有可以继续的航程'); render(); return; }
    store.adopt(s);
    app.run = s.run; app.meta = { ms: 0, ...s.meta }; clock = Date.now(); app.screen = 'run'; app.pickedNode = null; render();
  },
  reread() { closeSheet(); DO.continue(); },
  help() { openSheet('航海小抄', HELP); },
  menu() {
    openSheet('菜单', `<div class="menu">${btn('航海小抄', 'help')}<button class="btn" data-do="calm" aria-pressed="${app.prefs.calm}">减少动态效果：${app.prefs.calm ? '开' : '关'}</button>${btn('回到标题（自动保存）', 'toTitle')}${btn('结束这次航程', 'abandonAsk', { cls: 'danger' })}</div><p class="dimtext">送信人：${CHARACTERS[app.run.char].name}　种子：${esc(app.run.seed)}　存档版本 ${SAVE_VERSION}</p>`, '', 'small');
  },
  calm() { app.prefs.calm = !app.prefs.calm; store.savePrefs(app.prefs); document.body.classList.toggle('calm', app.calm); DO.menu(); },
  toTitle() { combat.skip(); closeSheet(); DO.title(); },
  abandonAsk() { confirmSheet('结束这次航程？', '这一程会直接结算，不能继续。', '结束航程', () => { closeSheet(); dispatch({ type: 'abandon' }); }); },
  close: closeSheet,
  sheetConfirm() { const p = sheetPick; if (!p || (p.mode && p.uids.length < p.min)) return; p.fn(p.mode ? p.uids[0] : undefined, p.uids); },
  viewDeck() { deckSheet(`牌组 ${app.run.deck.length} 张`, app.run.deck); },
  viewStarter() { deckSheet('起始牌组', CHARACTERS[app.char].deck.map((id, i) => ({ uid: i, id, up: false }))); },
  viewMap() { openSheet('航线', `<div class="scroller">${S.mapPanel(app.run, null, true)}</div>`, '', 'large mapsheet'); $('.node.here', sheet)?.scrollIntoView({ block: 'center' }); },
  relics(d) {
    openSheet(`遗物 ${app.run.relics.length} 件`, app.run.relics.map(r => relicRow(r.id, app.run.combat, r)).join(''));
    const row = d.relic && $(`[data-row="${d.relic}"]`, sheet);
    if (row) { row.classList.add('focus'); row.scrollIntoView({ block: 'nearest' }); }
  },
  term(d) { openSheet(d.term, `<p>${GLOSSARY[d.term]}</p>`, '', 'small'); },
  powers() { deckSheet('生效中的能力', app.run.combat.powers.map(p => ({ ...p }))); },
  pile(d) {
    const c = combat.view;
    deckSheet({ draw: '抽牌堆', discard: '弃牌堆', exhaust: '消耗牌堆' }[d.pile] + ` ${c[d.pile].length} 张`, c[d.pile], d.pile === 'draw' ? '按名称排列，不代表抽牌顺序。' : '');
  },
  log() { openSheet('战斗记录', `<ol class="log">${(app.run.combat?.log || app.run.lastLog).slice(-60).reverse().map(l => `<li><i>${l.turn}</i>${esc(l.text)}</li>`).join('')}</ol>`); },
  cardInfo(d) {
    const card = d.id ? { id: d.id, up: d.up === '1' } : combat.hand.find(k => k.uid === combat.sel?.uid);
    if (!card) return;
    const base = { id: card.id, up: false }, up = { id: card.id, up: true }, temp = CARDS[card.id].rarity === 'temp';
    openSheet(cardName(card), temp ? `<div class="cards pair">${cardHtml(base)}</div><p>临时牌，不能升级，也不能寄出。回合结束时没打出就会消耗。</p>${glossary(keywordsOf(card))}` : `<div class="cards pair"><figure>${cardHtml(base)}<figcaption>原版</figcaption></figure><figure>${cardHtml(up)}<figcaption>升级后</figcaption></figure></div>${CARDS[card.id].note ? `<p class="note">${CARDS[card.id].note}</p>` : ''}${sumsOf(card)}${glossary(keywordsOf(card))}`);
  },
  foe(d) {
    if (combat.sel && combat.selNeedsTarget()) { DO.target(d); return; }
    const e = app.run.combat.enemies.find(k => k.uid === Number(d.uid)), def = ENEMIES[e.id], seen = combat.seen.foes[e.uid];
    openSheet(def.name, `<div class="foeinfo"><div class="portrait">${ACTORS[e.id]}</div><div><p>${def.note}</p><p>生命 ${e.hp}/${e.maxHp}，格挡 ${e.block}，力量 ${e.str}</p><p>${seen.hits.length ? `本次攻击合计 <b>${seen.hits.reduce((a, b) => a + b, 0)}</b>，预计穿过格挡 <b>${seen.through}</b>。` : '本次不攻击。'}</p></div></div>${cycle(def.moves, e.phase ? -1 : e.move, def.phase ? '第一段行动循环' : '行动循环')}${def.phase ? `<p class="turning">${e.phase ? `已变招：${def.phase.title}` : e.pending ? `生命已过半，做完${movesOf(e)[e.move].some(o => o.op === 'charge') ? '蓄势和预告的那一击' : '这次行动'}就变招` : `生命首次降到 ${phaseLine(e)} 或以下时变招：${def.phase.title}`}。${def.phase.hint}</p>${cycle(def.phase.moves, e.phase ? e.move : -1, '第二段行动循环')}` : ''}<p class="dimtext">循环里写的是基础数值，头顶的数字已计入力量、虚弱与易伤。</p>`);
  },

  /* 战斗 */
  card(d) { combat.toggleCard(Number(d.uid)); },
  target(d) {
    combat.aimed = Number(d.uid);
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
  forge() { pickCard({ head: '给哪一张描金', mode: 'upgrade', note: '升级后本局一直有效。', fn: uid => { closeSheet(); dispatch({ type: 'forge', uid }); } }); },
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
  leaveEvent() { dispatch({ type: 'leaveEvent' }); },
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

document.addEventListener('click', e => {
  if (combat.playing?.blocking && !sheet.open) { e.preventDefault(); e.stopPropagation(); combat.skip(); return; }
  const el = e.target.closest('[data-do]');
  if (!el) return;
  if (el.getAttribute('aria-disabled') === 'true') { toast($('em', el.parentElement)?.textContent || '现在不能选'); return; }
  DO[el.dataset.do]?.(el.dataset, el);
}, true);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !sheet.open && combat.sel && app.run?.combat) combat.select(null);
});
document.addEventListener('contextmenu', e => {
  if (app.run?.combat && combat.sel && !sheet.open) { e.preventDefault(); combat.select(null); }
});
// 指向敌人时按该目标刷新预览。
document.addEventListener('pointerover', e => {
  const uid = Number(e.target.closest?.('.foe')?.dataset.who);
  if (uid && app.run?.combat && combat.sel && !combat.playing && combat.aimed !== uid) { combat.aimed = uid; combat.renderStrip(); }
});
// 别的页面写了存档，或本页从后台回来时，立即核对是否已经过时。
window.addEventListener('storage', stale);
document.addEventListener('visibilitychange', () => { if (!document.hidden) stale(); });
window.addEventListener('pageshow', stale);
motion.addEventListener('change', () => document.body.classList.toggle('calm', app.calm));
window.addEventListener('error', () => toast('出了点小状况，刷新后可从上一步继续'));

$('#defs').innerHTML = DEFS;
render();
export { app, RELICS };
