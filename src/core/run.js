// 整局状态机。act() 是唯一写入口：在副本上执行，成功才返回新状态。
import { CARDS, CHARACTERS, pool } from '../data/cards.js';
import { RELICS, RELIC_LIST } from '../data/relics.js';
import { POTIONS, POTION_LIST } from '../data/potions.js';
import { ENEMY_LIST, ENEMIES, GROUPS } from '../data/enemies.js';
import { CHARTERS, CHARTER_FLOOR } from '../data/acts.js';
import { EVENTS, EVENT_LIST } from '../data/events.js';
import { DIFFS, startGold } from '../data/diffs.js';
import { Battle, ChoiceNeeded, RuleError, LimitError, need, needsTarget } from './combat.js';
import { buildMap, nodeById, reachable, routesFrom } from './map.js';
import { between, choose, createStreams, roll, sample, shuffle, weighted } from './rng.js';

/** 存档结构的版本，字段变了才加，旧档逐级迁移。 */
export const SAVE_VERSION = 6;
/** 规则的版本，同一串动作会走出不同结果时才加。重放记录按它判断能不能比对。 */
export const RULES_VERSION = 6;
export const CARD_PRICE = { common: 42, fine: 68, rare: 105 };
export const RELIC_PRICE = { common: 118, rare: 162 };
export const POTION_PRICE = 38;
export const MIN_DECK = 5;
export const removePrice = run => 55 + 20 * run.removals;

export function newRun({ seed, char = 'lan', diff = 'fair', runId = 'run' }) {
  need(Object.hasOwn(DIFFS, diff), '没有这档难度');
  need(Object.hasOwn(CHARACTERS, char), '没有这名送信人');
  const who = CHARACTERS[char];
  const run = {
    v: SAVE_VERSION, runId, seed: String(seed), char, diff, rev: 0, nextUid: 1,
    act: 1, floor: 0, at: null, phase: 'charter', result: null,
    hp: who.hp, maxHp: who.hp, gold: startGold(diff), removals: 0,
    deck: [], relics: [{ id: who.relic }], potions: [0, 1].map(i => DIFFS[diff].potions[i] ?? null),
    rng: createStreams(seed), map: null, path: [],
    charter: null, enc: null, events: [], lastLog: [],
    combat: null, reward: null, shop: null, event: null, rest: null, interlude: null,
    stats: { plays: 0, mails: 0, receives: 0, mailed: {}, received: {}, damage: {}, lastHit: null, wins: 0, memories: [], picks: [], charters: [] },
  };
  for (const id of who.deck) addCard(run, id);
  openAct(run);
  return run;
}

/** 进入一幕：重绘海图，排好前两场遭遇，换一批事件，等待选委托。 */
function openAct(run) {
  run.floor = 0;
  run.at = null;
  run.map = buildMap(run, run.act);
  run.enc = { queue: shuffle(run, 'encounter', [0, 1]), last: null, elites: [] };
  run.events = EVENT_LIST.filter(e => e.act === run.act).map(e => e.id);
  run.charter = null;
}

export function act(run, action) {
  if (action.rev !== undefined && action.rev !== run.rev) return { ok: false, run, ev: [], error: '这一步已经处理过了' };
  const next = structuredClone(run);
  const ev = [];
  try {
    const fn = Object.hasOwn(HANDLERS, action.type) && HANDLERS[action.type];
    need(fn, '不认识的操作');
    checkShape(action);
    need(!next.result, '这一程已经结束');
    need(!next.combat?.pending || ['choose', 'abandon'].includes(action.type), '先选好要弃的牌');
    fn(next, action, ev);
  } catch (e) {
    if (e instanceof ChoiceNeeded) {
      // 牌已抽给玩家看，但能量、牌堆和随机游标都还停在操作前。选完后用同一起点整步重算。
      const held = structuredClone(run), card = held.combat.hand.find(k => k.uid === action.uid);
      const target = needsTarget(CARDS[card.id]) ? action.target : null;
      held.combat.pending = { action: { type: 'play', uid: action.uid, target }, ...e.shown };
      held.combat.phase = 'choice';
      held.rev++;
      return { ok: true, run: held, ev: [] };
    }
    if (e instanceof RuleError || e instanceof LimitError) return { ok: false, run, ev: [], error: e.message, limit: e instanceof LimitError };
    throw e;
  }
  next.rev++;
  return { ok: true, run: next, ev };
}

/** 动作参数只收整数编号与已知选项名，类型不对的一律在动手前拒绝。 */
const INTS = ['uid', 'target', 'slot', 'index', 'potion'];
function checkShape(a) {
  for (const k of INTS) need(a[k] === undefined || a[k] === null || Number.isInteger(a[k]), '操作参数无效');
  need(a.uids === undefined || (Array.isArray(a.uids) && a.uids.every(Number.isInteger)), '操作参数无效');
}
/** 按下标取一项，越界返回 undefined。 */
const nth = (list, i) => (Number.isInteger(i) ? list[i] : undefined);

/* ---------- 牌组与库存 ---------- */

function addCard(run, id, up = false) {
  const card = { uid: run.nextUid++, id, up: !!up };
  run.deck.push(card);
  return card;
}

const deckCard = (run, uid) => {
  const card = run.deck.find(c => c.uid === uid);
  need(card, '牌组里没有这张牌');
  return card;
};

export const canUpgrade = card => !card.up && CARDS[card.id].rarity !== 'temp';
const upgradable = run => run.deck.some(canUpgrade);

/** 变形候选：基础牌换成本角色普通牌，其余在同来源同稀有度里换。 */
function transformPool(card) {
  const def = CARDS[card.id];
  return pool(def.pool, def.rarity === 'basic' ? 'common' : def.rarity).filter(c => c.id !== def.id);
}

/** 选牌界面与规则共用的不可选原因，可选返回 null。 */
export function pickReason(mode, card, run) {
  const def = CARDS[card.id];
  if (mode === 'upgrade' || mode === 'upgradeBasic' || mode === 'charter') {
    if (!canUpgrade(card)) return '已经升级过了';
    if (mode === 'upgradeBasic' && def.rarity !== 'basic') return '只收基础牌';
    return mode === 'charter' && def.rarity === 'basic' ? '基础牌不在委托范围内' : null;
  }
  if (mode === 'copy') return def.rarity === 'rare' ? '稀有牌不能复制' : null;
  if (mode === 'remove') return run && run.deck.length <= MIN_DECK ? `牌组至少保留 ${MIN_DECK} 张` : null;
  if (!transformPool(card).length) return `没有其他同稀有度的${def.pool === 'shared' ? '公用' : ''}牌可换`;
  if (mode === 'transformBasic') {
    if (def.rarity !== 'basic') return '只收基础牌';
    if (card.up) return '只收未升级的牌';
  }
  return null;
}

function transformCard(run, uid, mode = 'transform', upgrade = false) {
  const card = deckCard(run, uid);
  const why = pickReason(mode, card, run);
  need(!why, why);
  const to = choose(run, 'transform', transformPool(card));
  run.deck.splice(run.deck.indexOf(card), 1);
  addCard(run, to.id, card.up || upgrade);
  return { from: card.id, to: to.id };
}

function addPotion(run, id, slot) {
  let i = run.potions.indexOf(null);
  if (i < 0) {
    need(Number.isInteger(slot) && slot >= 0 && slot < run.potions.length, '药水槽已满，请选择要替换的一瓶');
    i = slot;
  }
  run.potions[i] = id;
}

function pay(run, n) {
  need(run.gold >= n, `还差 ${n - run.gold} 金`);
  run.gold -= n;
}

const relicPool = (run, rarity, except = []) =>
  RELIC_LIST.filter(r => r.rarity === rarity && !run.relics.some(o => o.id === r.id) && !except.includes(r.id)).map(r => r.id);
const pickRelic = (run, stream, rarity, except) => {
  const list = relicPool(run, rarity, except);
  return list.length ? choose(run, stream, list) : null;
};

const RANK = ['common', 'fine', 'rare'];
const UP_CHANCE = [0, 12, 24];

/** 逐格抽牌奖。缺货时先换来源，再按稀有度距离由近到远、先低后高。 */
export function drawCardOffer(run, weights, count = 3) {
  const out = [];
  while (out.length < count) {
    const want = weighted(run, 'loot', weights);
    const shared = roll(run, 'loot', 100) < 15;
    const own = run.char;
    const tries = [[shared ? 'shared' : own, want], [shared ? own : 'shared', want]];
    for (const d of [1, 2]) for (const r of [want - d, want + d]) if (RANK[r]) tries.push([own, r], ['shared', r]);
    let found = null;
    for (const [p, r] of tries) {
      const list = pool(p, RANK[r]).filter(c => !out.some(o => o.id === c.id));
      if (list.length) { found = choose(run, 'loot', list); break; }
    }
    if (!found) break;
    out.push({ id: found.id, up: roll(run, 'loot', 100) < UP_CHANCE[run.act - 1] });
  }
  return out;
}

/* ---------- 节点 ---------- */

function enterNode(run, node, ev) {
  run.at = node.id;
  run.floor = node.floor;
  const entry = { act: run.act, floor: node.floor, id: node.id, type: node.type };
  run.path.push(entry);
  if (['normal', 'elite', 'boss'].includes(node.type)) {
    entry.foes = pickFoes(run, node.type);
    entry.hp = run.hp;
    run.phase = 'combat';
    Battle.start(run, node.type, entry.foes, ev);
    settleBattle(run);
  } else if (node.type === 'shop') openShop(run);
  else if (node.type === 'rest') {
    if (node.floor === CHARTER_FLOOR && run.charter?.state === 'open') { settleCharter(run); run.phase = 'delivery'; } else openRest(run);
  } else {
    if (!run.events.length) run.events = EVENT_LIST.filter(e => e.act === run.act).map(e => e.id);
    const def = EVENTS[choose(run, 'event', run.events)];
    run.events = run.events.filter(id => id !== def.id);
    entry.event = def.id;
    run.phase = 'event';
    run.event = { id: def.id, roll: def.prepare?.(run, helpers(run)) || {}, echo: null };
  }
}

function openRest(run) { run.phase = 'rest'; run.rest = { done: null }; }

/** 普通战前两场各用一次前两组，之后排除上一组再抽。精英优先未遇者。 */
function pickFoes(run, tier) {
  if (tier === 'normal') {
    const { enc } = run, groups = GROUPS[run.act];
    const i = enc.queue.length ? enc.queue.shift() : choose(run, 'encounter', groups.map((_, k) => k).filter(k => k !== enc.last));
    enc.last = i;
    return [...groups[i]];
  }
  const all = ENEMY_LIST.filter(e => e.act === run.act && e.tier === tier).map(e => e.id);
  const fresh = all.filter(id => !run.enc.elites.includes(id));
  const id = choose(run, 'encounter', fresh.length ? fresh : all);
  if (tier === 'elite') run.enc.elites.push(id);
  return [id];
}

/* ---------- 委托 ---------- */

export const charterTargets = run => run.deck.filter(c => !pickReason('charter', c, run));
export const charterMet = ch => ch.nodes.length >= CHARTERS[ch.kind].need;

/** 战斗胜利时凭节点编号记一次。首领战不计入。 */
function noteCharter(run, node, receives) {
  const ch = run.charter;
  if (!ch || ch.state !== 'open' || node.floor >= CHARTER_FLOOR || !receives || ch.nodes.includes(node.id)) return;
  if (ch.kind === 'gold' && node.type !== 'elite') return;
  ch.nodes.push(node.id);
}

/** 抵达第 9 层时核验，仅一次。金笺有可选目标时停在 ready，等玩家选牌。 */
function settleCharter(run) {
  const ch = run.charter, ok = charterMet(ch);
  if (!ok) ch.state = 'missed';
  else if (ch.kind === 'gold' && charterTargets(run).length) ch.state = 'ready';
  else {
    ch.state = 'done';
    ch.gold = ch.kind === 'gold' ? 40 : 32;
    run.gold += ch.gold;
  }
  run.stats.charters.push({ act: run.act, kind: ch.kind, ok });
}

/** 从给定节点继续走，委托是否还有可能完成。starts 为下一步的节点编号。 */
export function charterOpen(run, starts = reachable(run)) {
  const ch = run.charter;
  if (!ch || ch.state !== 'open') return false;
  const left = CHARTERS[ch.kind].need - ch.nodes.length;
  if (left <= 0) return true;
  return routesFrom(run.map, starts.map(id => nodeById(run.map, id))).some(route =>
    route.filter(n => n.floor < CHARTER_FLOOR && (n.type === 'elite' || (ch.kind === 'plain' && n.type === 'normal'))).length >= left);
}

function battle(run, ev) {
  need(run.phase === 'combat' && run.combat, '现在不在战斗中');
  return new Battle(run, { ev });
}

function settleBattle(run) {
  const c = run.combat;
  if (!c?.result) return;
  const last = run.path.at(-1);
  last.turns = c.turn;
  last.receives = c.n.receives;
  // 实际受伤、战斗内治疗、战后治疗分开记，净变化另列，互不抵消。
  Object.assign(last, { taken: c.n.taken, healed: c.n.healed, mended: 0, end: run.hp, net: run.hp - last.hp });
  run.lastLog = c.log.slice(-60);
  run.combat = null;
  if (c.result === 'lose') { finish(run, 'lose'); return; }
  run.stats.wins++;
  noteCharter(run, last, c.n.receives);
  if (c.n.receives >= 3 && run.relics.some(r => r.id === 'amberpost')) {
    const n = Math.min(5, run.maxHp - run.hp);
    run.hp += n;
    last.mended += n;
    run.lastLog.push({ turn: c.turn, text: `“琥珀邮筒”触发，回复 ${n} 生命` });
  }
  if (c.kind === 'boss' && run.act === 3) { finish(run, 'win'); return; }
  run.phase = 'reward';
  run.reward = buildReward(run, c.kind);
  run.gold += run.reward.gold;
}

function finish(run, result) {
  run.result = result;
  run.phase = 'over';
  for (const k of ['combat', 'reward', 'shop', 'event', 'rest', 'interlude']) run[k] = null;
}

function buildReward(run, kind) {
  if (kind === 'boss') {
    const relics = relicPool(run, 'beacon');
    return { kind, gold: 50, cards: drawCardOffer(run, [0, 0, 100]), relics: sample(run, 'loot', relics, 3), potion: null };
  }
  const elite = kind === 'elite';
  let gold = elite ? between(run, 'loot', 26, 36) : between(run, 'loot', 12, 20);
  if (!elite && run.relics.some(r => r.id === 'gullledger')) gold += 5;
  const reward = { kind, gold, cards: drawCardOffer(run, elite ? [35, 50, 15] : [65, 30, 5]), relics: [], potion: null };
  if (elite) {
    const first = roll(run, 'loot', 100) < 70 ? 'common' : 'rare';
    const relic = pickRelic(run, 'loot', first) || pickRelic(run, 'loot', first === 'common' ? 'rare' : 'common');
    if (relic) reward.relics = [relic];
    else { reward.gold += 45; reward.relicGold = 45; }
  }
  if (roll(run, 'loot', 100) < (elite ? 50 : 30)) reward.potion = choose(run, 'loot', POTION_LIST).id;
  return reward;
}

function openShop(run) {
  const cards = [
    ...sample(run, 'shop', pool(run.char, 'common'), 2),
    ...sample(run, 'shop', pool(run.char, 'fine'), 1),
    ...sample(run, 'shop', pool(run.char, 'rare'), 1),
    ...sample(run, 'shop', Object.values(CARDS).filter(c => c.pool === 'shared'), 1),
  ].map(c => ({ id: c.id, price: CARD_PRICE[c.rarity], sold: false }));
  const sale = roll(run, 'shop', cards.length);
  cards[sale].price = Math.floor((cards[sale].price * 7) / 10);
  cards[sale].sale = true;
  run.phase = 'shop';
  run.shop = {
    cards,
    relics: ['common', 'rare'].map(rarity => {
      const id = pickRelic(run, 'shop', rarity);
      return { id, rarity, price: RELIC_PRICE[rarity], sold: !id };
    }),
    potions: [0, 1].map(() => ({ id: choose(run, 'shop', POTION_LIST).id, price: POTION_PRICE, sold: false })),
    removed: false,
  };
}

/** 安睡回复量，未计当前缺失的生命。 */
export function sleepBase(run) {
  let n = Math.ceil((run.maxHp * 28) / 100);
  if (run.relics.some(r => r.id === 'portcushion')) n += 6;
  if (run.relics.some(r => r.id === 'dawnport')) n = Math.ceil(n / 2);
  return n;
}
export const sleepAmount = run => Math.min(sleepBase(run), run.maxHp - run.hp);

/** 所有选牌动作的唯一校验：数量、互不重复、都在牌组里、符合用途。通过后才允许改动状态。 */
function chosen(run, uids, mode, min = 1, max = min) {
  need(uids.length, '请先选牌');
  need(new Set(uids).size === uids.length, '不能重复选择同一张牌');
  need(uids.length >= min && uids.length <= max, `请选 ${min === max ? min : `${min} 至 ${max}`} 张牌`);
  if (mode === 'remove') need(run.deck.length - uids.length >= MIN_DECK, `牌组至少保留 ${MIN_DECK} 张`);
  return uids.map(uid => {
    const card = deckCard(run, uid), why = pickReason(mode, card, run);
    need(!why, why);
    return card;
  });
}

function helpers(run) {
  return {
    need, pickReason: (mode, card) => pickReason(mode, card, run),
    roll: (stream, n) => roll(run, stream, n),
    samplePotions: (stream, n) => sample(run, stream, POTION_LIST, n).map(p => p.id),
    sampleRelic: (stream, rarity) => pickRelic(run, stream, rarity),
    sampleCard: (stream, rarity) => choose(run, stream, pool(run.char, rarity)).id,
    transform: ([c], mode, upgrade) => transformCard(run, c.uid, mode, upgrade),
    /** 以下三项收到的都是已经核验过的牌，返回牌名。 */
    upgrade: cards => cards.map(c => { c.up = true; return CARDS[c.id].name; }),
    remove: cards => { run.deck = run.deck.filter(c => !cards.includes(c)); return cards.map(c => CARDS[c.id].name); },
    copy: ([c]) => { addCard(run, c.id, c.up); return CARDS[c.id].name; },
    addCard: (id, up) => addCard(run, id, up),
    takePotion: slot => {
      const id = nth(run.potions, slot);
      need(id, '请先选一瓶药水');
      run.potions[slot] = null;
      return id;
    },
    heal: n => { const got = Math.min(n, run.maxHp - run.hp); run.hp += got; return got; },
    pay: n => pay(run, n),
    gainGold: n => { run.gold += n; },
    addPotion: (id, slot) => addPotion(run, id, slot),
    addRelic: id => run.relics.push({ id }),
    raiseMaxHp: n => { run.maxHp += n; run.hp = Math.min(run.maxHp, run.hp + n); },
    loseLife: (n, source) => {
      need(run.hp > n, '生命不足');
      run.hp -= n;
      run.stats.damage[source] = (run.stats.damage[source] || 0) + n;
    },
    cardName: id => CARDS[id].name, relicName: id => `“${RELICS[id].name}”`, potionName: id => `“${POTIONS[id].name}”`,
  };
}

/** 事件选项当前不可选的原因。 */
export const optionBlocked = (run, opt) => opt.blocked?.(run, helpers(run), run.event.roll) || null;

/** 首领奖励分两步：先定稀有牌，再看航标对新牌组的影响。 */
const needCardFirst = r => need(r.kind !== 'boss' || !r.cards, '先决定要不要这张稀有牌');

const inPhase = (run, phase) => need(run.phase === phase, '现在不能这样做');

const PICK_MODES = ['upgrade', 'upgradeBasic', 'remove', 'copy', 'transform', 'transformBasic'];
const HANDLERS = {
  charter(run, a) {
    inPhase(run, 'charter');
    need(Object.hasOwn(CHARTERS, a.kind), '没有这封委托');
    run.charter = { kind: a.kind, nodes: [], state: 'open' };
    run.phase = 'map';
  },
  deliver(run, a) {
    inPhase(run, 'delivery');
    need(run.charter.state === 'ready', '这封委托已经交付过了');
    const [card] = chosen(run, [a.uid], 'charter');
    card.up = true;
    run.charter.card = card.id;
    run.charter.state = 'done';
  },
  leaveDelivery(run) {
    inPhase(run, 'delivery');
    need(run.charter.state !== 'ready', '先选一张要升级的牌');
    openRest(run);
  },
  travel(run, a, ev) {
    inPhase(run, 'map');
    need(reachable(run).includes(a.node), '这里还到不了');
    enterNode(run, nodeById(run.map, a.node), ev);
  },
  play(run, a, ev) { battle(run, ev).play(a.uid, a.target); settleBattle(run); },
  /** 完成强制续选。此前那次出牌在这里一次结清。 */
  choose(run, a, ev) {
    const c = run.combat, held = c?.pending;
    need(held, '现在不需要选牌');
    need(held.hand.some(k => k.uid === a.uid), '这张牌不在可选范围里');
    c.pending = null;
    c.phase = 'player';
    new Battle(run, { ev, pick: a.uid }).play(held.action.uid, held.action.target);
    settleBattle(run);
  },
  mail(run, a, ev) { battle(run, ev).mail(a.uid); settleBattle(run); },
  endTurn(run, a, ev) { battle(run, ev).endTurn(); settleBattle(run); },
  potion(run, a, ev) { battle(run, ev).potion(a.slot, a.target); settleBattle(run); },
  dropPotion(run, a) {
    need(nth(run.potions, a.slot), '这个药水槽是空的');
    run.potions[a.slot] = null;
  },

  takeCard(run, a) {
    inPhase(run, 'reward');
    const r = run.reward;
    need(r.cards, '牌奖已经处理过了');
    const card = nth(r.cards, a.index);
    need(card, '没有这张牌');
    addCard(run, card.id, card.up);
    run.stats.picks.push(card.id);
    r.cards = null;
    r.cardDone = card.id;
  },
  skipCard(run) {
    inPhase(run, 'reward');
    need(run.reward.cards, '牌奖已经处理过了');
    run.reward.cards = null;
    run.reward.cardDone = 'skip';
  },
  takeRelic(run, a) {
    inPhase(run, 'reward');
    needCardFirst(run.reward);
    const id = nth(run.reward.relics, a.index);
    need(id, '没有这件遗物');
    run.relics.push({ id });
    run.reward.relics = [];
    run.reward.relicDone = id;
  },
  skipRelic(run) {
    inPhase(run, 'reward');
    needCardFirst(run.reward);
    need(run.reward.relics.length, '遗物已经处理过了');
    run.reward.relics = [];
    run.reward.relicDone = 'skip';
  },
  takePotion(run, a) {
    inPhase(run, 'reward');
    need(run.reward.potion, '药水已经处理过了');
    addPotion(run, run.reward.potion, a.slot);
    run.reward.potionDone = run.reward.potion;
    run.reward.potion = null;
  },
  leaveReward(run) {
    inPhase(run, 'reward');
    const boss = run.reward.kind === 'boss';
    run.reward = null;
    const fight = run.path.at(-1);
    if (!boss) { run.phase = 'map'; return; }
    const healed = Math.ceil(((run.maxHp - run.hp) * 40) / 100);
    run.hp += healed;
    fight.mended += healed;
    run.interlude = { from: run.act, healed };
    run.act++;
    openAct(run);
    run.phase = 'interlude';
  },
  sail(run) { inPhase(run, 'interlude'); run.interlude = null; run.phase = 'charter'; },

  buyCard(run, a) {
    inPhase(run, 'shop');
    const item = nth(run.shop.cards, a.index);
    need(item && !item.sold, '已经售出');
    pay(run, item.price);
    item.sold = true;
    addCard(run, item.id);
  },
  buyRelic(run, a) {
    inPhase(run, 'shop');
    const item = nth(run.shop.relics, a.index);
    need(item && !item.sold, '已经售罄');
    pay(run, item.price);
    item.sold = true;
    run.relics.push({ id: item.id });
  },
  buyPotion(run, a) {
    inPhase(run, 'shop');
    const item = nth(run.shop.potions, a.index);
    need(item && !item.sold, '已经售出');
    pay(run, item.price);
    addPotion(run, item.id, a.slot);
    item.sold = true;
  },
  removeCard(run, a) {
    inPhase(run, 'shop');
    need(!run.shop.removed, '这家店已经帮你删过一张牌了');
    const [card] = chosen(run, [a.uid], 'remove');
    pay(run, removePrice(run));
    run.deck.splice(run.deck.indexOf(card), 1);
    run.removals++;
    run.shop.removed = true;
  },
  leaveShop(run) { inPhase(run, 'shop'); run.shop = null; run.phase = 'map'; },

  sleep(run) {
    inPhase(run, 'rest');
    need(!run.rest.done, '已经休息过了');
    const n = sleepAmount(run);
    need(n > 0, '生命已满，不需要安睡');
    run.hp += n;
    run.rest.done = { type: 'sleep', n };
  },
  forge(run, a) {
    inPhase(run, 'rest');
    need(!run.rest.done, '已经休息过了');
    const [card] = chosen(run, [a.uid], 'upgrade');
    card.up = true;
    run.rest.done = { type: 'forge', id: card.id };
  },
  leaveRest(run) {
    inPhase(run, 'rest');
    need(run.rest.done || (sleepAmount(run) <= 0 && !upgradable(run)), '先选安睡或描金');
    run.rest = null;
    run.phase = 'map';
  },

  event(run, a) {
    inPhase(run, 'event');
    need(!run.event.echo, '已经选过了');
    const opt = EVENTS[run.event.id].options.find(o => o.id === a.option);
    need(opt, '没有这个选项');
    const why = optionBlocked(run, opt);
    need(!why, why);
    // 选牌类选项先按张数与用途统一核验，再付代价。不需要选牌的选项不接受牌号。
    const picks = a.uids || (a.uid === undefined || a.uid === null ? [] : [a.uid]);
    need(a.uids === undefined || a.uid === undefined, '操作参数无效');
    const cards = PICK_MODES.includes(opt.pick) ? chosen(run, picks, opt.pick, ...(opt.count?.(run) || [1, 1])) : (need(!picks.length, '这个选项不需要选牌'), []);
    const out = opt.apply(run, helpers(run), run.event.roll, { cards, slot: a.slot, potion: a.potion });
    run.event.echo = out.echo;
    run.stats.memories.push({ act: run.act, text: out.memory });
  },
  leaveEvent(run) { inPhase(run, 'event'); run.event = null; run.phase = 'map'; },
  abandon(run) {
    if (run.combat) run.lastLog = run.combat.log.slice(-60);
    run.stats.abandoned = true;
    finish(run, 'lose');
  },
};
export { ENEMIES };
