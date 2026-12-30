// 整局状态机。act() 是唯一写入口：在副本上执行，成功才返回新状态。
import { CARDS, CHARACTERS, pool } from '../data/cards.js';
import { RELICS, RELIC_LIST } from '../data/relics.js';
import { POTIONS, POTION_LIST } from '../data/potions.js';
import { ENEMY_LIST, ENEMIES } from '../data/enemies.js';
import { EVENTS, EVENT_LIST } from '../data/events.js';
import { Battle, RuleError, LimitError, need } from './combat.js';
import { buildMap, nodeById, reachable } from './map.js';
import { between, choose, createStreams, roll, sample, weighted } from './rng.js';

export const SAVE_VERSION = 1;
export const CARD_PRICE = { common: 42, fine: 68, rare: 105 };
export const RELIC_PRICE = { common: 118, rare: 162 };
export const POTION_PRICE = 38;
export const MIN_DECK = 5;
export const removePrice = run => 55 + 20 * run.removals;

export function newRun({ seed, char = 'lan', runId = 'run' }) {
  const who = CHARACTERS[char];
  const run = {
    v: SAVE_VERSION, runId, seed: String(seed), char, diff: 'fair', rev: 0, nextUid: 1,
    act: 1, floor: 0, at: null, phase: 'map', result: null,
    hp: who.hp, maxHp: who.hp, gold: 88, removals: 0,
    deck: [], relics: [{ id: who.relic }], potions: [null, null],
    rng: createStreams(seed), map: buildMap(1), path: [],
    combat: null, reward: null, shop: null, event: null, rest: null, interlude: null,
    stats: { plays: 0, mails: 0, receives: 0, mailed: {}, damage: {}, lastHit: null, wins: 0, memories: [], picks: [] },
  };
  for (const id of who.deck) addCard(run, id);
  return run;
}

export function act(run, action) {
  if (action.rev !== undefined && action.rev !== run.rev) return { ok: false, run, ev: [], error: '这一步已经处理过了' };
  const next = structuredClone(run);
  const ev = [];
  try {
    const fn = HANDLERS[action.type];
    need(fn, '不认识的操作');
    need(!next.result, '这一程已经结束');
    fn(next, action, ev);
  } catch (e) {
    if (e instanceof RuleError || e instanceof LimitError) return { ok: false, run, ev: [], error: e.message, limit: e instanceof LimitError };
    throw e;
  }
  next.rev++;
  return { ok: true, run: next, ev };
}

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
  if (mode === 'upgrade') return canUpgrade(card) ? null : '已经升级过了';
  if (mode === 'remove') return run && run.deck.length <= MIN_DECK ? `牌组至少保留 ${MIN_DECK} 张` : null;
  if (!transformPool(card).length) return `没有其他同稀有度的${def.pool === 'shared' ? '公用' : ''}牌可换`;
  if (mode === 'transformBasic') {
    if (def.rarity !== 'basic') return '只收基础牌';
    if (card.up) return '只收未升级的牌';
  }
  return null;
}

function transformCard(run, uid, mode = 'transform') {
  const card = deckCard(run, uid);
  const why = pickReason(mode, card, run);
  need(!why, why);
  const to = choose(run, 'transform', transformPool(card));
  run.deck.splice(run.deck.indexOf(card), 1);
  addCard(run, to.id, card.up);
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
    const foe = choose(run, 'encounter', ENEMY_LIST.filter(e => e.act === run.act && e.tier === node.type));
    entry.foe = foe.id;
    run.phase = 'combat';
    Battle.start(run, node.type, [foe.id], ev);
    settleBattle(run);
  } else if (node.type === 'shop') openShop(run);
  else if (node.type === 'rest') { run.phase = 'rest'; run.rest = { done: null }; }
  else {
    const def = choose(run, 'event', EVENT_LIST.filter(e => e.act === run.act));
    entry.event = def.id;
    run.phase = 'event';
    run.event = { id: def.id, roll: def.prepare(run, helpers(run)), echo: null };
  }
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
  run.combat = null;
  if (c.result === 'lose') { finish(run, 'lose'); return; }
  run.stats.wins++;
  if (c.kind === 'boss' && run.act === 3) { finish(run, 'win'); return; }
  run.phase = 'reward';
  run.reward = buildReward(run, c.kind);
  run.gold += run.reward.gold;
}

function finish(run, result) {
  run.result = result;
  run.phase = 'over';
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

export function sleepAmount(run) {
  let n = Math.ceil((run.maxHp * 28) / 100);
  if (run.relics.some(r => r.id === 'dawnport')) n = Math.ceil(n / 2);
  return Math.min(n, run.maxHp - run.hp);
}

function helpers(run) {
  return {
    need, pickReason: (mode, card) => pickReason(mode, card, run),
    roll: (stream, n) => roll(run, stream, n),
    samplePotions: (stream, n) => sample(run, stream, POTION_LIST, n).map(p => p.id),
    sampleRelic: (stream, rarity) => pickRelic(run, stream, rarity),
    transform: (uid, mode) => transformCard(run, uid, mode),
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

const inPhase = (run, phase) => need(run.phase === phase, '现在不能这样做');

const HANDLERS = {
  travel(run, a, ev) {
    inPhase(run, 'map');
    need(reachable(run).includes(a.node), '这里还到不了');
    enterNode(run, nodeById(run.map, a.node), ev);
  },
  play(run, a, ev) { battle(run, ev).play(a.uid, a.target); settleBattle(run); },
  mail(run, a, ev) { battle(run, ev).mail(a.uid); settleBattle(run); },
  endTurn(run, a, ev) { battle(run, ev).endTurn(); settleBattle(run); },
  potion(run, a, ev) { battle(run, ev).potion(a.slot, a.target); settleBattle(run); },
  dropPotion(run, a) {
    need(run.potions[a.slot], '这个药水槽是空的');
    run.potions[a.slot] = null;
  },

  takeCard(run, a) {
    inPhase(run, 'reward');
    const r = run.reward;
    need(r.cards, '牌奖已经处理过了');
    const card = r.cards[a.index];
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
    const id = run.reward.relics[a.index];
    need(id, '没有这件遗物');
    run.relics.push({ id });
    run.reward.relics = [];
    run.reward.relicDone = id;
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
    if (!boss) { run.phase = 'map'; return; }
    const healed = Math.ceil(((run.maxHp - run.hp) * 40) / 100);
    run.hp += healed;
    run.interlude = { from: run.act, healed };
    run.act++;
    run.floor = 0;
    run.at = null;
    run.map = buildMap(run.act);
    run.phase = 'interlude';
  },
  sail(run) { inPhase(run, 'interlude'); run.interlude = null; run.phase = 'map'; },

  buyCard(run, a) {
    inPhase(run, 'shop');
    const item = run.shop.cards[a.index];
    need(item && !item.sold, '已经售出');
    pay(run, item.price);
    item.sold = true;
    addCard(run, item.id);
  },
  buyRelic(run, a) {
    inPhase(run, 'shop');
    const item = run.shop.relics[a.index];
    need(item && !item.sold, '已经售罄');
    pay(run, item.price);
    item.sold = true;
    run.relics.push({ id: item.id });
  },
  buyPotion(run, a) {
    inPhase(run, 'shop');
    const item = run.shop.potions[a.index];
    need(item && !item.sold, '已经售出');
    pay(run, item.price);
    addPotion(run, item.id, a.slot);
    item.sold = true;
  },
  removeCard(run, a) {
    inPhase(run, 'shop');
    need(!run.shop.removed, '这家店已经帮你删过一张牌了');
    const card = deckCard(run, a.uid);
    const why = pickReason('remove', card, run);
    need(!why, why);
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
    const card = deckCard(run, a.uid);
    need(canUpgrade(card), '这张牌已经升级过了');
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
    const out = opt.apply(run, helpers(run), run.event.roll, a);
    run.event.echo = out.echo;
    run.stats.memories.push({ act: run.act, text: out.memory });
  },
  leaveEvent(run) { inPhase(run, 'event'); run.event = null; run.phase = 'map'; },
  abandon(run) {
    run.combat = null;
    run.stats.abandoned = true;
    finish(run, 'lose');
  },
};
export { ENEMIES };
