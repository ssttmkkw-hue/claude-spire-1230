// 存档校验。只有能安全继续的状态才放行：类型、范围、引用、阶段与牌区关系都要对得上。
// 返回给玩家看的损坏原因，正常返回 null。
import { CARDS, CHARACTERS } from './data/cards.js';
import { RELICS } from './data/relics.js';
import { POTIONS } from './data/potions.js';
import { ENEMIES, movesOf } from './data/enemies.js';
import { CHARTERS, CHARTER_FLOOR, NODE } from './data/acts.js';
import { EVENTS } from './data/events.js';
import { DIFFS, foeHp } from './data/diffs.js';
import { act, charterTargets, MIN_DECK, SAVE_VERSION } from './core/run.js';
import { LIMITS } from './core/combat.js';
import { STREAMS } from './core/rng.js';
import { mapFault, nodeById } from './core/map.js';

class Broken extends Error {}
const must = (cond, why) => { if (!cond) throw new Broken(why); };

const MAX = 1e6;
const int = (n, lo = 0, hi = MAX) => Number.isInteger(n) && n >= lo && n <= hi;
const bool = x => typeof x === 'boolean';
const text = (s, max = 400) => typeof s === 'string' && s.length <= max;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const list = (a, ok, max = 400) => Array.isArray(a) && a.length <= max && a.every(ok);
const unique = a => new Set(a).size === a.length;
const maybe = (x, ok) => x === undefined || x === null || ok(x);
const tally = (o, key, max = MAX) => o && typeof o === 'object' && !Array.isArray(o) && Object.entries(o).every(([k, n]) => key(k) && int(n, 0, max));

const FIGHTS = ['normal', 'elite', 'boss'];
/** 各阶段必须停在哪种节点上，以及必须带着哪份节点数据。 */
const PHASES = {
  charter: { at: null }, interlude: { at: null, data: 'interlude' }, map: {}, over: {},
  delivery: { at: ['rest'] }, rest: { at: ['rest'], data: 'rest' }, shop: { at: ['shop'], data: 'shop' }, event: { at: ['event'], data: 'event' },
  combat: { at: FIGHTS, data: 'combat' }, reward: { at: FIGHTS, data: 'reward' },
};
const NODE_DATA = ['combat', 'reward', 'shop', 'event', 'rest', 'interlude'];

export function validateRun(run) {
  try {
    must(run && typeof run === 'object', '存档结构不完整');
    must(run.v === SAVE_VERSION, `存档版本 ${String(run.v).slice(0, 12)} 无法读取`);
    checkBasics(run);
    checkRoute(run);
    checkStats(run);
    const data = PHASES[run.phase].data;
    for (const k of NODE_DATA) must(k === data ? run[k] && typeof run[k] === 'object' : run[k] === null, k === data ? '节点数据缺失' : '航程阶段与节点数据不符');
    ({ combat: checkCombat, reward: checkReward, shop: checkShop, event: checkEvent, rest: checkRest, interlude: checkInterlude, delivery: checkDelivery })[run.phase]?.(run);
    return null;
  } catch (e) {
    return e instanceof Broken ? e.message : '存档结构不完整';
  }
}

/** 本局可以拥有的永久牌。 */
const mine = (run, id) => has(CARDS, id) && [run.char, 'shared'].includes(CARDS[id].pool);
const permanent = (run, id) => mine(run, id) && CARDS[id].rarity !== 'temp';
const relicOk = (run, id) => has(RELICS, id) && (RELICS[id].rarity !== 'start' || id === CHARACTERS[run.char].relic);
const loot = id => has(RELICS, id) && RELICS[id].rarity !== 'start';
const potion = id => has(POTIONS, id);

function checkBasics(run) {
  must(has(PHASES, run.phase), '航程阶段无效');
  must(text(run.runId, 80) && text(run.seed, 200) && has(DIFFS, run.diff), '航程信息无效');
  must(int(run.rev) && int(run.nextUid, 1) && int(run.removals, 0, 99), '数值越界');
  must(has(CHARACTERS, run.char), '送信人无效');
  must(int(run.act, 1, 3) && int(run.floor, 0, 10), '航线数据无效');
  must(int(run.maxHp, 1, 999) && int(run.hp, 0, run.maxHp) && int(run.gold), '数值越界');
  must([null, 'win', 'lose'].includes(run.result) && (run.phase === 'over') === !!run.result, '航程阶段无效');
  if (!run.result) must(run.hp > 0, '生命已经归零，却没有结算');
  if (run.result === 'win') must(run.hp > 0 && run.act === 3 && run.floor === 10, '航程阶段无效');
  if (run.result === 'lose') must(run.hp === 0 || run.stats?.abandoned === true, '航程阶段无效');
  must(run.rng && STREAMS.every(s => int(run.rng[s], 0, 0xffffffff)), '随机数游标无效');
  must(list(run.deck, c => c && has(CARDS, c.id)) && run.deck.length >= MIN_DECK, '牌组含未知卡牌');
  must(run.deck.every(c => permanent(run, c.id)), '牌组混入了别人的牌');
  must(run.deck.every(c => int(c.uid, 1, run.nextUid - 1) && bool(c.up)) && unique(run.deck.map(c => c.uid)), '牌组编号无效');
  must(list(run.relics, r => r && relicOk(run, r.id), 30) && unique(run.relics.map(r => r.id)), '遗物无效');
  must(list(run.potions, p => p === null || potion(p), 2) && run.potions.length === 2, '药水无效');
  must(list(run.lastLog, logLine, 100), '战斗记录无效');
}
const logLine = l => l && int(l.turn, 0, 999) && text(l.text);

function checkRoute(run) {
  const { map, phase } = run, bad = '航线数据无效';
  must(map && map.act === run.act && list(map.nodes, n => n && has(NODE, n.type) && int(n.floor, 1, 10) && ['l', 'm', 'r'].includes(n.lane) && n.id === `${run.act}-${n.floor}-${n.lane}` && list(n.next, id => text(id, 12), 3), 40), bad);
  must(unique(map.nodes.map(n => n.id)) && map.nodes.every(n => n.next.every(id => nodeById(map, id)?.floor === n.floor + 1)) && !mapFault(map), bad);
  const here = run.at === null ? null : nodeById(map, run.at), want = PHASES[phase].at;
  must(run.at === null ? run.floor === 0 : here && here.floor === run.floor, '所在节点不存在');
  must(want === undefined || (want === null ? !here : here && want.includes(here.type)), '航程阶段与所在节点不符');
  must(list(run.path, p => p && int(p.act, 1, run.act) && int(p.floor, 1, 10) && has(NODE, p.type) && text(p.id, 12) && maybe(p.event, id => has(EVENTS, id))
    && (!FIGHTS.includes(p.type) || (list(p.foes, id => has(ENEMIES, id), 4) && p.foes.length && maybe(p.hp, n => int(n, 1, 999))))
    && ['turns', 'receives', 'taken', 'healed', 'mended', 'end'].every(k => maybe(p[k], n => int(n))) && maybe(p.net, n => int(n, -MAX)), 40), '走过的路线无效');
  if (here && phase !== 'over') must(run.path.at(-1)?.id === run.at, '走过的路线无效');
  if (['combat', 'reward', 'over'].includes(phase) && here && FIGHTS.includes(here.type)) must(FIGHTS.includes(run.path.at(-1)?.type), '走过的路线无效');
  must(run.enc && list(run.enc.queue, i => int(i, 0, 3), 4) && maybe(run.enc.last, i => int(i, 0, 3)) && list(run.enc.elites, id => has(ENEMIES, id), 10), bad);
  must(list(run.events, id => has(EVENTS, id) && EVENTS[id].act === run.act, 3) && unique(run.events), bad);
  const ch = run.charter;
  if (['charter', 'interlude'].includes(phase)) must(ch === null, '委托无效');
  if (ch !== null) must(ch && has(CHARTERS, ch.kind) && ['open', 'ready', 'done', 'missed'].includes(ch.state) && list(ch.nodes, id => !!nodeById(map, id), 10) && unique(ch.nodes) && maybe(ch.gold, n => int(n, 0, 99)) && maybe(ch.card, id => permanent(run, id)), '委托无效');
}

function checkStats(run) {
  const s = run.stats, bad = '航程统计无效', card = id => has(CARDS, id);
  must(s && ['plays', 'mails', 'receives', 'wins'].every(k => int(s[k])) && tally(s.mailed, card) && tally(s.received, card) && tally(s.damage, k => text(k, 40)), bad);
  must(list(s.memories, m => m && int(m.act, 1, 3) && text(m.text, 80), 60) && list(s.picks, card, 200) && maybe(s.abandoned, bool), bad);
  must(list(s.charters, c => c && int(c.act, 1, 3) && has(CHARTERS, c.kind) && bool(c.ok), 3), bad);
  const h = s.lastHit;
  must(h === null || (text(h.source, 40) && ['lost', 'dmg', 'absorbed', 'turn'].every(k => int(h[k])) && maybe(h.over, n => int(n)) && int(h.act, 1, 3) && int(h.floor, 1, 10)), bad);
}

function checkCombat(run) {
  const c = run.combat, who = CHARACTERS[run.char], { stat, block, poison } = LIMITS;
  must(c.kind === nodeById(run.map, run.at).type && int(c.turn, 1, 999) && c.result === null && ['player', 'choice'].includes(c.phase), '战斗阶段无效');
  const body = b => b && int(b.block, 0, block) && int(b.str, 0, stat) && int(b.weak, 0, poison) && int(b.vuln, 0, poison) && int(b.poison, 0, poison) && bool(b.vulnFresh);
  must(body(c.player) && int(c.player.dex, 0, stat), '数值越界');
  must(int(c.energy, 0, LIMITS.energy) && int(c.color, 0, who.colorCap) && int(c.buds, 0, who.budCap), '数值越界');
  must(c.next && int(c.next.energy, 0, 99) && int(c.next.draw, 0, 99), '数值越界');
  must(['plays', 'attacks', 'spent', 'spends', 'received', 'dealt', 'gained', 'poisons', 'blooms'].every(k => int(c.t[k])) && bool(c.t.mailed) && maybe(c.t.lampmoth, bool), '战斗计数无效');
  must(['receives', 'mails', 'powers', 'plays', 'letters', 'blooms', 'taken', 'healed'].every(k => int(c.n[k])), '战斗计数无效');
  must(list(c.log, logLine, 100), '战斗记录无效');

  const zones = ['hand', 'draw', 'discard', 'exhaust', 'limbo', 'powers'];
  must(zones.every(z => list(c[z], k => k && typeof k === 'object')), '战斗牌区无效');
  must(c.hand.length <= LIMITS.hand && !c.limbo.length, '战斗牌区无效');
  const cards = [...zones.flatMap(z => c[z]), ...(c.envelope ? [c.envelope] : [])];
  must(cards.every(k => has(CARDS, k.id)), '战斗牌区含未知卡牌');
  must(cards.every(k => mine(run, k.id)), '战斗牌区混入了别人的牌');
  must(cards.every(k => int(k.uid, 1, run.nextUid - 1) && bool(k.up) && maybe(k.letter, bool) && maybe(k.discount, n => int(n, 0, 1)) && maybe(k.src, n => int(n))), '战斗牌区无效');
  must(c.powers.every(k => CARDS[k.id].type === 'power') && (!c.envelope || CARDS[c.envelope.id].rarity !== 'temp'), '战斗牌区无效');
  const uids = [...cards, ...run.deck, ...(Array.isArray(c.enemies) ? c.enemies : [])].map(k => k?.uid);
  must(unique(uids), '同一张牌出现在两个牌区');

  must(list(c.enemies, e => body(e) && int(e.uid, 1, run.nextUid - 1) && has(ENEMIES, e.id) && ENEMIES[e.id].act === run.act && e.diff === run.diff && e.maxHp === foeHp(ENEMIES[e.id].hp, run.diff) && int(e.hp, 0, e.maxHp)
    && [0, 1].includes(e.phase) && (!e.phase || !!ENEMIES[e.id].phase) && bool(e.pending) && int(e.move) && !!movesOf(e)[e.move] && !!e.dead === (e.hp === 0), 4), '敌人数据无效');
  must(c.enemies.some(e => e.hp > 0), '敌人已经全部倒下，却没有结算');
  must((c.phase === 'choice') === !!c.pending, '选牌状态无效');
  if (c.pending) checkPending(run);
}

/** 强制续选：从操作前的状态重新推演一遍，候选牌与展示内容必须完全相同。 */
function checkPending(run) {
  const bad = '选牌状态无效', { action } = run.combat.pending;
  must(action?.type === 'play' && int(action.uid, 1) && maybe(action.target, n => int(n)), bad);
  const again = act({ ...run, combat: { ...run.combat, pending: null, phase: 'player' } }, action);
  must(again.ok && JSON.stringify(again.run.combat?.pending) === JSON.stringify(run.combat.pending), bad);
}

function checkReward(run) {
  const r = run.reward, bad = '奖励数据无效', kind = nodeById(run.map, run.at).type;
  must(r.kind === kind && int(r.gold, 0, 999) && maybe(r.relicGold, n => int(n, 0, 99)), bad);
  must(r.cards === null ? r.cardDone === 'skip' || permanent(run, r.cardDone)
    : r.cardDone === undefined && list(r.cards, c => c && permanent(run, c.id) && CARDS[c.id].rarity !== 'basic' && bool(c.up), 3) && r.cards.length && unique(r.cards.map(c => c.id)), bad);
  must(list(r.relics, id => loot(id) && !run.relics.some(o => o.id === id), 3) && unique(r.relics), bad);
  must(maybe(r.relicDone, id => id === 'skip' || run.relics.some(o => o.id === id)) && (!r.relicDone || !r.relics.length), bad);
  must(maybe(r.potion, potion) && maybe(r.potionDone, potion) && !(r.potion && r.potionDone), bad);
}

function checkShop(run) {
  const s = run.shop, price = i => i && int(i.price, 1, 999) && bool(i.sold);
  must(list(s.cards, i => price(i) && permanent(run, i.id) && CARDS[i.id].rarity !== 'basic' && maybe(i.sale, bool), 5) && s.cards.length === 5
    && list(s.relics, i => price(i) && ['common', 'rare'].includes(i.rarity) && (i.id === null ? i.sold : loot(i.id) && (i.sold || !run.relics.some(o => o.id === i.id))), 2) && s.relics.length === 2
    && list(s.potions, i => price(i) && potion(i.id), 2) && s.potions.length === 2 && bool(s.removed), '商店数据无效');
}

const ROLLS = {
  twins: r => list(r.potions, potion, 3) && r.potions.length === 3, flowerclock: (r, run) => permanent(run, r.card), rainbath: r => bool(r.lucky),
  lampbreeze: r => r.relic === null || loot(r.relic), observatory: r => r.relic === null || loot(r.relic),
};
function checkEvent(run) {
  const e = run.event;
  must(has(EVENTS, e.id) && EVENTS[e.id].act === run.act && e.roll && typeof e.roll === 'object' && (!ROLLS[e.id] || ROLLS[e.id](e.roll, run)) && (e.echo === null || text(e.echo)), '事件无效');
}
function checkRest(run) {
  const d = run.rest.done;
  must(d === null || (d?.type === 'sleep' && int(d.n, 1, 999)) || (d?.type === 'forge' && permanent(run, d.id)), '休息数据无效');
}
function checkInterlude(run) { must(run.interlude.from === run.act - 1 && int(run.interlude.healed, 0, 999), '航线数据无效'); }
function checkDelivery(run) {
  const ch = run.charter;
  must(run.floor === CHARTER_FLOOR && ch && ch.state !== 'open' && (ch.state !== 'ready' || charterTargets(run).length), '委托无效');
}
