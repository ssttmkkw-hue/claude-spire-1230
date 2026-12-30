// 三档难度：数值样例、执行次序、意图与执行一致、界面与校验读同一份定义。
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, newRun } from '../src/core/run.js';
import { Battle, chargedHit, forecast } from '../src/core/combat.js';
import { ENEMY_LIST, moveOf, movesFor, movesOf, phaseLine } from '../src/data/enemies.js';
import { DIFFS } from '../src/data/diffs.js';
import { validateRun } from '../src/validate.js';
import { select } from '../src/ui/screens.js';

const eq = assert.equal;
/** 指定难度、敌人和战斗状态的局面。 */
function fight(diff, foes, { foe = {}, player = {}, char = 'lan', kind = 'normal' } = {}) {
  const run = newRun({ seed: 'diff', char, diff }); run.phase = 'combat'; Battle.start(run, kind, foes);
  Object.assign(run.combat.enemies[0], foe); Object.assign(run.combat.player, player);
  return run;
}
const end = run => { const ev = []; new Battle(run, { ev }).endTurn(); return ev; };

test('固定样例：风扣团子与吞霞风琴船在三档下的生命、首击与阈值', () => {
  const want = { novice: [37, 8, 141, 70, 11, 88, 1], fair: [44, 9, 166, 83, 12, 88, 0], gale: [49, 10, 186, 93, 13, 68, 0] };
  for (const [diff, [bun, hit, ship, line, first, gold, dew]] of Object.entries(want)) for (const char of ['lan', 'ling']) {
    const run = newRun({ seed: 'x', char, diff });
    eq(run.gold, gold); eq(run.potions.filter(p => p === 'honeydew').length, dew); eq(validateRun(run), null);
    const a = fight(diff, ['windbun'], { char }).combat.enemies[0], b = fight(diff, ['organship'], { char }).combat.enemies[0];
    eq(a.maxHp, bun); eq(a.hp, bun); eq(moveOf(a)[0].n, hit); eq(b.maxHp, ship); eq(phaseLine(b), line); eq(moveOf(b)[0].n, first);
  }
  assert.throws(() => newRun({ seed: 'x', diff: '__proto__' })); assert.throws(() => newRun({ seed: 'x', diff: 'constructor' }));
});

test('每段攻击都改，至少为 1；格挡、力量与状态层数不变；顺风与原表相同', () => {
  for (const def of ENEMY_LIST) for (const phase of def.phase ? [0, 1] : [0]) {
    const base = (phase ? def.phase : def).moves;
    assert.deepEqual(movesFor(def.id, phase, 'fair'), base);
    for (const diff of ['novice', 'gale']) movesFor(def.id, phase, diff).forEach((m, i) => m.forEach((op, j) => {
      const o = base[i][j]; if (op.op === 'atk') { eq(op.n, Math.max(1, o.n + DIFFS[diff].atk)); eq(op.t, o.t); } else assert.deepEqual(op, o);
    }));
  }
});

test('修正先于力量与倍率，多段逐段生效', () => {
  // 盐花螺第二招 8×2。凌风：floor((8 + 1 + 2) × 1.4) = 15；见习：floor((8 − 1 + 2) × 1.4) = 12。
  for (const [diff, n] of [['novice', 12], ['fair', 14], ['gale', 15]]) {
    const run = fight(diff, ['saltconch'], { foe: { move: 1, str: 2 }, player: { vuln: 2 } }), f = forecast(run), uid = run.combat.enemies[0].uid;
    assert.deepEqual(f.foes[uid].hits, [n, n]); const hp = run.hp, ev = end(run);
    assert.deepEqual(ev.filter(e => e.t === 'hurt').map(e => e.dmg), [n, n]); eq(hp - run.hp, n * 2);
  }
});

test('蓄势预告、转阶段与实际命中一致', () => {
  for (const [diff, big, n] of [['novice', 31, 26], ['fair', 32, 27], ['gale', 33, 28]]) {
    const run = fight(diff, ['mistbeak'], { foe: { move: 2 } }), e = run.combat.enemies[0];
    eq(chargedHit(run, e).n, big); end(run); eq(moveOf(e)[0].n, big); assert.deepEqual(end(run).filter(x => x.t === 'hurt').map(x => x.dmg), [big]);
    const boss = fight(diff, ['organship'], { kind: 'boss' }), b = boss.combat.enemies[0]; b.hp = phaseLine(b) + 1;
    const x = new Battle(boss); x.hurt(b, 1); eq(b.pending, true); end(boss); eq(b.phase, 1); eq(chargedHit(boss, b).n, n); eq(movesOf(b)[1][0].n, n);
  }
});

test('校验：难度与敌人必须一致，改难度的存档会被拒绝', () => {
  for (const diff of Object.keys(DIFFS)) {
    let run = act(newRun({ seed: '9', diff }), { type: 'charter', kind: 'plain' }).run; run = act(run, { type: 'travel', node: '1-1-m' }).run;
    eq(validateRun(run), null);
    const swap = structuredClone(run); swap.diff = diff === 'fair' ? 'gale' : 'fair'; assert.ok(validateRun(swap));
    const one = structuredClone(run); one.combat.enemies[0].maxHp++; assert.ok(validateRun(one));
  }
});

test('难度不影响抽牌、地图、奖励与意图的随机结果', () => {
  const runs = Object.keys(DIFFS).map(diff => { let r = act(newRun({ seed: '12', diff }), { type: 'charter', kind: 'gold' }).run; r = act(r, { type: 'travel', node: '1-1-m' }).run; r = act(r, { type: 'endTurn' }).run; return JSON.stringify([r.map, r.rng, r.combat.hand, r.combat.draw, r.combat.enemies.map(e => [e.id, e.move])]); });
  eq(new Set(runs).size, 1);
});

test('选角页写明三档难度，用的是同一份说明', () => {
  const html = select({ char: 'lan', diff: 'gale', seedDraft: '' });
  for (const d of Object.values(DIFFS)) { assert.ok(html.includes(d.name)); assert.ok(html.includes(d.text)); }
  assert.match(html, /data-diff="gale" aria-pressed="true"/); assert.match(html, /<b>68<\/b>/);
});
