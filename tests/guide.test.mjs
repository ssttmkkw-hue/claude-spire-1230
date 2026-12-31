// 引导、查词、航线预估与统计口径。
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, newRun } from '../src/core/run.js';
import { forecast, playBlocked, mailBlocked, previewAction, shownMoves } from '../src/core/combat.js';
import { GLOSSARY } from '../src/data/acts.js';
import { lasting, nextTip, related, termNow, TIP_IDS } from '../src/ui/guide.js';
import { prospect } from '../src/ui/screens.js';
import { nodeById, routesFrom } from '../src/core/map.js';
import { decide } from './agent.mjs';
import { batch, playRun } from './simulate.mjs';
import { scene } from './helpers.mjs';

const eq = assert.equal;
/** 从选择器里取出它指的那张手牌。 */
const pointed = (run, tip) => run.combat?.hand.find(k => tip.at?.includes(`.card[data-uid="${k.uid}"]`));

test('引导只提示做得到的事，不改局面，每名角色两百步里九条都会出现', () => {
  for (const char of ['lan', 'ling']) {
    const met = new Set();
    for (const seed of ['3', '4', '5']) {
      let run = newRun({ seed, char }), seen = [];
      for (let i = 0; i < 200 && !run.result; i++) {
        const before = JSON.stringify(run), tip = nextTip(run, seen);
        eq(JSON.stringify(run), before, '只读');
        if (tip) {
          met.add(tip.id); assert.ok(TIP_IDS.includes(tip.id)); assert.ok(!seen.includes(tip.id)); assert.ok(tip.text.length < 130, tip.text); assert.doesNotMatch(tip.text, /undefined|NaN|\[object/);
          const card = pointed(run, tip);
          if (tip.id === 'attack' || (tip.id === 'block' && card)) eq(playBlocked(run, card), null);
          if (tip.id === 'block' && card) { const v = previewAction(run, { type: 'play', uid: card.uid, target: run.combat.enemies.find(e => e.hp > 0).uid }); assert.ok(tip.text.includes(`从 ${forecast(run).loss} 降到 ${v.after.loss}`)); }
          if (tip.id === 'mail') assert.ok(run.combat.hand.some(k => !mailBlocked(run, k)));
          if (tip.id === 'letter') assert.ok(card.letter);
          seen = [...seen, tip.id];
        }
        run = act(run, decide(run)).run;
      }
    }
    assert.deepEqual([...met].sort(), [...TIP_IDS].sort(), char);
  }
  eq(nextTip(newRun({ seed: '1' }), []), null, '选委托时不打扰');
});

test('意图提示写计入状态后的数值，与敌人头顶一致', () => {
  const say = (foe, player = {}) => { const s = scene({ hand: ['shuttle'], foe, player }), was = JSON.stringify(s.run), t = nextTip(s.run, []).text; eq(JSON.stringify(s.run), was); return t; };
  assert.match(say({}), /攻击 6。/); assert.match(say({ str: 3 }), /攻击 9。/); assert.match(say({ str: 3, weak: 1 }), /攻击 6。/); assert.match(say({ str: 1 }, { vuln: 1 }), /攻击 9。/);
  assert.match(say({ hp: 2, poison: 5 }), /行动前就会倒下/);
  // 逐段相同，且等于真正挨到的每一段。
  const s = scene({ hand: ['shuttle'], foe: { str: 2 }, player: { vuln: 1 } }), seen = forecast(s.run).foes[s.foe.uid], shown = shownMoves(s.run, s.foe, seen).find(o => o.op === 'atk');
  const hits = act(s.run, { type: 'endTurn' }).ev.filter(e => e.t === 'hurt' && e.who === 'p' && e.by === s.foe.uid).map(e => e.dmg);
  assert.deepEqual(hits, Array(shown.t).fill(shown.n));
});

test('禾铃的格挡提示会说明自动开花的那一份', () => {
  const tip = buds => nextTip(scene({ char: 'ling', hand: ['naphouse'], buds, foe: { move: 2 } }).run, ['intent']).text;
  assert.match(tip(1), /得 5 格挡，还凑满 3 盏芽灯，回合结束会自动开花再加格挡。.*从 9 降到 0/);
  assert.doesNotMatch(tip(0), /凑满/);
});

test('寄信提示不点名这回合还能挡下失血的牌', () => {
  const seen = TIP_IDS.filter(k => k !== 'mail'), say = (hand, patch) => { const s = scene({ hand, energy: 1, ...patch }); return [s, nextTip(s.run, seen)]; };
  let [s, tip] = say(['sailknot', 'shuttle']); assert.match(tip.text, /晴梭掠/); eq(s.run.combat.hand.length, 2);
  [s, tip] = say(['sailknot']); eq(tip, null);
  [s, tip] = say(['sailknot'], { player: { block: 30 } }); assert.match(tip.text, /帆边结/);
});

test('没有合适的牌时改用说明，不点名手牌', () => {
  const s = scene({ hand: ['shuttle'], energy: 0 }), tip = nextTip(s.run, ['intent']);
  eq(tip.id, 'block'); eq(tip.at, '.energy'); assert.notEqual(nextTip(s.run, ['intent', 'block'])?.id, 'attack');
});

test('查词：层数、剩余轮数与下一次失血都和结算一致', () => {
  const s = scene({ hand: ['cloudparcel'], energy: 3, player: { poison: 3, weak: 2 }, foe: { hp: 32, poison: 4 } });
  assert.match(termNow(s.run, '中毒')[0], /失去 3 生命，之后剩 2 层/); const hp = s.run.hp; s.foe.move = 1;
  s.play('cloudparcel'); eq(s.foe.vuln, 1); assert.match(lasting(s.foe, 'vuln', false), /2 轮你的出牌（刚施加/);
  s.end(); eq(hp - s.run.hp, 3); eq(s.p.poison, 2); eq(s.foe.vuln, 1); assert.match(lasting(s.foe, 'vuln', false), /1 轮你的出牌$/); s.foe.move = 1; s.end(); eq(s.foe.vuln, 0);
  assert.deepEqual(termNow(newRun({ seed: '1' }), '中毒'), []);
  for (const k of Object.keys(GLOSSARY)) { assert.ok(Array.isArray(termNow(s.run, k))); for (const r of related(k)) assert.ok(GLOSSARY[r]); }
});

test('航线预估：最少与最多取自全部可走路线', () => {
  const run = act(newRun({ seed: '6' }), { type: 'charter', kind: 'gold' }).run, node = nodeById(run.map, '1-1-m'), html = prospect(run, node);
  const n = routesFrom(run.map, node.next.map(id => nodeById(run.map, id))).map(r => r.filter(k => k.type === 'elite' && k.floor < 9).length), lo = Math.min(...n), hi = Math.max(...n);
  assert.ok(hi > 0 && html.includes(`精英战 <b>${lo === hi ? hi : `${lo} 至 ${hi}`}</b>`));
});

test('统计：四类结局之和等于局数，分母对得上，同样设置结果相同，保命用药不混入基线', () => {
  const opt = { char: 'lan', start: 1000, runs: 6, quiet: true }, a = batch({ ...opt, policy: 'base' }), b = batch({ ...opt, policy: 'base' }), g = batch({ ...opt, policy: 'guard' });
  assert.deepEqual(a, b); assert.notDeepEqual(a, g);
  for (const t of [a, g]) {
    eq(Object.values(t.end).reduce((x, y) => x + y), 6); eq(t.end.error + t.end.limit, 0); eq(t.negative, 0);
    assert.ok(t.mailed <= t.mailChance && t.skips <= t.rewards && t.receives <= t.mails); eq(t.mailed, t.mails);
    for (const [k, n] of Object.entries(t.took)) assert.ok(n <= t.seen[k], k);
  }
  eq(Object.keys(a.potion.used).length, 0); assert.ok(Object.keys(g.potion.used).length > 0);
});

test('统计：终结战斗的那张牌也算进单回合出牌数', () => {
  // 直接数每回合的出牌事件，与统计给出的峰值对照。
  let best = 0, n = 0, key = '';
  playRun('1000', { policy: 'base', watch: (a, was, now, ev) => { const k = was.combat ? `${was.path.length}/${was.combat.turn}` : ''; if (k !== key) { key = k; n = 0; } n += ev.filter(e => e.t === 'play').length; best = Math.max(best, n); } });
  eq(batch({ char: 'lan', policy: 'base', start: 1000, runs: 1, quiet: true }).busiest.plays, best);
});
