// 浏览器检查共用的局面。都由规则一步步走出来，或在规则给出的局面上改成边界值，再过一遍存档校验。
import assert from 'node:assert/strict';
import { act, newRun } from '../../src/core/run.js';
import { templateMap } from '../../src/core/map.js';
import { EVENT_LIST } from '../../src/data/events.js';
import { ENEMIES } from '../../src/data/enemies.js';
import { foeHp } from '../../src/data/diffs.js';
import { validateRun } from '../../src/validate.js';

export const step = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${a.type} ${r.error}`); return r.run; };
const sound = run => { assert.equal(validateRun(run), null, '测试局面要能通过存档校验'); return run; };

/** 站在某类节点门口再走进去。 */
export function door(type, { actNo = 1, char = 'lan', diff = 'fair', floor = 0, events, ...patch } = {}) {
  const r = newRun({ seed: '8', char, diff, runId: `scene-${type}` });
  Object.assign(r, { act: actNo, phase: 'map', map: templateMap(actNo), gold: 300, events: events || EVENT_LIST.filter(e => e.act === actNo).map(e => e.id), ...patch });
  const to = r.map.nodes.find(n => n.type === type && (!floor || n.floor === floor));
  r.at = r.map.nodes.find(n => n.next.includes(to.id))?.id ?? null; r.floor = to.floor - 1;
  return step(r, { type: 'travel', node: to.id });
}
export const duo = (opt = {}) => door('normal', { ...opt, enc: { queue: [2], last: null, elites: [] } });
export const setHand = (run, ids) => { run.combat.hand = ids.map(id => ({ uid: run.nextUid++, id: id.replace('+', ''), up: id.endsWith('+'), src: null })); return run; };

/** 双敌、10 张手牌、双方状态齐全、满药水。最挤的一屏。 */
export function crowd(char = 'lan', diff = 'fair') {
  const run = duo({ char, diff }), c = run.combat;
  setHand(run, char === 'lan' ? ['sevenwindow', 'sixshears+', 'longday', 'kitedock+', 'bluesail', 'cloudparcel', 'sevenwindow+', 'thousandsails', 'plume', 'shuttle'] : ['veinrub', 'moonshears+', 'summerhall', 'bellfeast+', 'glassroots', 'petalrise', 'airing+', 'rainpick', 'petal', 'dewsling']);
  const [a, b] = c.enemies, hp = foeHp(ENEMIES.tideidol.hp, diff);
  Object.assign(a, { str: 1, weak: 2, vuln: 1, poison: 12, block: 6 }); Object.assign(b, { id: 'tideidol', hp, maxHp: hp, move: 2, str: 2, vuln: 2, weak: 1, block: 12, poison: 5 });
  Object.assign(c.player, { str: 3, dex: 2, weak: 2, vuln: 1, poison: 3, block: 14 });
  Object.assign(c, { energy: 4, ...(char === 'lan' ? { color: 5 } : { buds: 6 }), powers: [{ uid: run.nextUid++, id: char === 'lan' ? 'ribbon' : 'vinecabin', up: false, turnUses: 0 }] });
  run.potions = ['emberwash', 'silverfizz'];
  return sound(run);
}
/** 本场第二封来信刚回手，减 1 费，又能再寄。 */
export function letter() {
  const run = duo(), c = run.combat; c.n.receives = 1; c.n.mails = 1; run.stats.mails = 1; run.stats.receives = 1; run.stats.received = { shuttle: 1 }; run.stats.mailed = { shuttle: 1 };
  return sound(step(step(run, { type: 'mail', uid: c.hand.find(k => k.id === 'sailknot')?.uid ?? c.hand[0].uid }), { type: 'endTurn' }));
}
/** 温棚换气的强制续选，8 张候选。 */
export function choice() {
  const run = setHand(duo({ char: 'ling' }), ['airing+', 'veinrub', 'moonshears', 'reedcape', 'bellfeast', 'dewsling']);
  return sound(step(run, { type: 'play', uid: run.combat.hand[0].uid }));
}
export function boss(actNo, phase = 1, diff = 'fair') {
  const run = door('boss', { actNo, diff }), e = run.combat.enemies[0]; e.hp = Math.floor(e.maxHp / 2) - 3;
  if (phase) e.phase = 1; else e.pending = true;
  return sound(run);
}
const kill = run => { for (const e of run.combat.enemies) Object.assign(e, { hp: 1, block: 0 }); setHand(run, ['twinkites']); return step(run, { type: 'play', uid: run.combat.hand[0].uid }); };
/** 打赢一场。满药水，奖励里另给一瓶。 */
export function reward(type = 'elite', opt = {}) {
  const run = kill(door(type, { potions: ['honeydew', 'silverfizz'], ...opt }));
  if (type !== 'boss') run.reward.potion = 'wisteria';
  return sound(run);
}
export const interlude = () => sound(step(step(step(reward('boss'), { type: 'skipCard' }), { type: 'skipRelic' }), { type: 'leaveReward' }));
export function delivery(kind = 'gold', nodes = ['1-4-r']) {
  const run = newRun({ seed: '8' }); Object.assign(run, { phase: 'map', map: templateMap(1), at: '1-8-l', floor: 8, charter: { kind, nodes, state: 'open' } });
  run.deck.push({ uid: run.nextUid++, id: 'ribbon', up: false });
  return sound(step(run, { type: 'travel', node: '1-9-m' }));
}
export const over = win => { const run = door('boss', { actNo: win ? 3 : 2, hp: win ? 40 : 1 }); return sound(win ? kill(run) : step(setHand(Object.assign(run, { }), ['shuttle']), { type: 'abandon' })); };
/** 真正被打倒的败局，带最后一次失血明细。 */
export function fallen(diff = 'fair') { let run = door('elite', { diff, hp: 5, enc: { queue: [], last: null, elites: ['mistbeak'] } }); while (!run.result) run = step(run, { type: 'endTurn' }); return sound(run); }
