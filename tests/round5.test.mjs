// 第 5 轮：三路推演与表现时间线。
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/core/run.js';
import { cardCost, endPlan, mailPlan, previewAction } from '../src/core/combat.js';
import { MS, Timeline } from '../src/ui/timeline.js';
import { MOVES } from '../src/ui/motion.js';
import { ENEMY_LIST } from '../src/data/enemies.js';
import { scene } from './helpers.mjs';

const eq = assert.deepEqual;
const uid = (s, id) => s.find(id).uid;

test('寄信推演：温泡信纸与两岸邮差的即时格挡算进失血，来信费用逐次交替', () => {
  const s = scene({ hand: ['sixshears', 'shuttle'], draw: Array(8).fill('sailknot'), relics: ['bathpaper'] });
  s.c.n.receives = 1;
  const base = endPlan(s.run), v = mailPlan(s.run, uid(s, 'sixshears'));
  eq([base.after.loss, base.dawn.draw, base.dawn.letter], [6, 5, null]);
  eq([v.block, v.after.loss], [6, 0]);
  eq([v.dawn.letter.cost, v.dawn.letter.cut, v.dawn.draw, v.dawn.extra], [0, true, 4, 0]);
  s.c.powers.push({ uid: 900, id: 'twoshores', up: false, turnUses: 0 });
  assert.ok(mailPlan(s.run, uid(s, 'sixshears')).block > 6);
  s.c.n.receives = 2;
  eq(mailPlan(s.run, uid(s, 'sixshears')).dawn.letter.cost, 1);
});

test('寄信推演：双孔木笛、储存的抽牌与牌堆不足都算进张数，并与真正走到下回合一致', () => {
  for (const [name, o] of [
    ['木笛', { relics: ['twinflute'], draw: Array(9).fill('sailknot') }],
    ['驿车偶数回合少抽', { relics: ['fireflycoach'], draw: Array(9).fill('sailknot') }],
    ['牌堆不足', { relics: ['twinflute'], draw: ['sailknot'], discard: ['shuttle'] }],
    ['储存抽牌', { draw: Array(9).fill('sailknot'), next: { energy: 1, draw: 2 } }],
    ['满手', { relics: ['twinflute'], draw: Array(12).fill('sailknot'), next: { energy: 0, draw: 9 } }],
  ]) {
    const s = scene({ hand: ['shuttle', 'sailknot'], ...o }), before = JSON.stringify(s.run), id = uid(s, 'shuttle'), v = mailPlan(s.run, id), e = endPlan(s.run);
    assert.equal(JSON.stringify(s.run), before, `${name}：推演不改状态与随机游标`);
    let r = act(s.run, { type: 'mail', uid: id }).run;
    r = act(r, { type: 'endTurn' }).run;
    eq([1 + v.dawn.draw + v.dawn.extra, v.dawn.energy, v.dawn.letter.cost], [r.combat.hand.length, r.combat.energy, cardCost(r.combat.hand.find(k => k.letter))], name);
    eq(s.run.hp - v.after.loss, r.hp, name);
    const plain = act(s.run, { type: 'endTurn' }).run;
    eq([e.dawn.draw + e.dawn.extra, s.run.hp - e.after.loss], [plain.combat.hand.length, plain.hp], name);
  }
});

test('寄信推演：不能寄、会被击倒、收信触发各有结果，且不透露牌名', () => {
  const s = scene({ hand: [{ id: 'shuttle', letter: true, discount: 1 }, 'sailknot'], draw: Array(5).fill('rainbowline'), run: { hp: 5 } });
  assert.match(mailPlan(s.run, uid(s, 'shuttle')).error, /不能再寄/);
  const v = mailPlan(s.run, uid(s, 'sailknot'));
  eq([v.after.dead, v.dawn], [true, null]);
  const t = scene({ hand: ['shuttle'], draw: Array(6).fill('rainbowline'), powers: [{ uid: 901, id: 'longday', up: false, turnUses: 0 }] });
  const d = mailPlan(t.run, uid(t, 'shuttle')).dawn;
  eq([d.block, d.color], [3, 2]);
  assert.doesNotMatch(JSON.stringify(d), /rainbowline/, '不透露会抽到什么');
});

test('双目标推演互不影响：打谁，失血就按谁还在场计算', () => {
  const s = scene({ hand: ['cloudparcel'], enemies: ['foldfinch', 'bellorb'] }), [a, b] = s.c.enemies;
  a.hp = 5; b.hp = 5; a.move = 1; b.move = 1; s.c.energy = 3;
  const [x, y] = [a, b].map(e => previewAction(s.run, { type: 'play', uid: uid(s, 'cloudparcel'), target: e.uid }));
  eq([x.after.loss, y.after.loss], [5, 6]);
  eq([x.foes[0].dead, x.foes[1].dead, y.foes[0].dead, y.foes[1].dead], [true, false, false, true]);
});

test('时间线：取消后定时、动画、节点全部收回，等待立即返回，收尾恰好一次', async () => {
  let cancelled = 0, done = 0, removed = 0;
  const el = { animate: () => ({ cancel() { cancelled++; } }) }, node = { remove() { removed++; } }, box = { append() {} };
  const tl = new Timeline(1);
  const waits = [tl.wait(9999), tl.wait(9999)];
  tl.after(9999, () => assert.fail('取消后不该再执行'));
  tl.animate(el, [], { done: () => done++ }); tl.add(node, box, 9999);
  assert.ok(tl.size >= 6);
  tl.cancel(); tl.cancel();
  eq(await Promise.all(waits), [false, false]);
  eq([tl.size, cancelled, done, removed, await tl.wait(1)], [0, 1, 1, 1, false]);
  const still = new Timeline(0); let end = 0;
  assert.equal(still.animate({ animate: () => assert.fail('减少动态不应有位移') }, [], { done: () => end++ }), null); eq(end, 1);
});

test('时序与动作表：符合第 7.2 节，二十三个角色都有自己的蓄力与发力', () => {
  eq([MS.gap, MS.deal, MS.focus, MS.fold, MS.post, MS.cast, MS.prep, MS.strike, MS.back, MS.combo, MS.recoil, MS.rise, MS.node, MS.act], [45, 180, 110, 180, 160, 140, 90, 120, 160, 100, 100, 350, 280, 750]);
  const ids = ['lan', 'ling', ...ENEMY_LIST.map(e => e.id)];
  eq(Object.keys(MOVES).sort(), ids.sort());
  assert.equal(new Set(ids.map(id => JSON.stringify([MOVES[id].prep, MOVES[id].hit]))).size, ids.length, '没有两个角色共用同一套动作');
});
