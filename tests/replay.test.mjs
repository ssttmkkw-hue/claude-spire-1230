// 重放仓库内保存的整局记录。不经过代理，只把动作交给规则，逐步核对状态摘要。
// v3/、v4/ 是第 3、4 轮的原始记录，只读不改。差异与原因见 tests/replays/README.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, newRun, RULES_VERSION } from '../src/core/run.js';
import { validateRun } from '../src/validate.js';
import { drive, record, replay } from './replay.mjs';
import { decide } from './agent.mjs';
import { playRun } from './simulate.mjs';

const dir = new URL('./replays/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const files = readdirSync(dir).filter(f => f.endsWith('.json'));

test('每名角色至少一胜一败', () => {
  for (const char of ['lan', 'ling']) for (const end of ['win', 'lose']) assert.ok(files.some(f => f.startsWith(`${char}-`) && f.endsWith(`-${end}.json`)), `${char} ${end}`);
});

for (const file of files) {
  const log = read(file);
  test(`重放 ${file}：逐步一致，存取一次不改变结果`, () => {
    const r = replay(log); assert.ok(r.ok, r.problem);
    let run = newRun({ seed: log.seed, char: log.char, diff: log.diff });
    for (const a of log.actions) {
      run = act(JSON.parse(JSON.stringify(run)), a).run;
      assert.equal(validateRun(run), null);
      const c = run.combat;
      if (!c) continue;
      const own = new Set(run.deck.map(k => k.uid));
      for (const k of [...c.hand, ...c.draw, ...c.discard, ...c.exhaust, ...c.powers]) assert.ok(!own.has(k.uid));
      for (const n of [c.energy, c.color, c.buds, c.player.block, run.gold, run.hp]) assert.ok(Number.isInteger(n) && n >= 0);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(record(log, { run, end: run.result, actions: log.actions }))), log);
  });
  test(`${file}：代理按同样的设置重新跑，得到同一份记录`, () => {
    const r = playRun(log.seed, { char: log.char, policy: log.policy, diff: log.diff });
    assert.deepEqual(JSON.parse(JSON.stringify(record(log, r))), log);
  });
}

test('重放会指出最早的分歧：步号、动作、字段、数值与随机游标', () => {
  const log = read('ling-plan-1003-win.json'), bend = f => { const l = structuredClone(log); f(l); return replay(l); };
  // 把第 41 步记录里的生命改掉，应当恰好停在第 41 步的生命字段。
  let r = bend(l => { const s = l.steps[40].split('|'); s[2] = '1/70'; l.steps[40] = s.join('|'); });
  assert.equal(r.ok, false); assert.equal(r.at.step, 41); assert.equal(r.at.field, '生命'); assert.equal(r.at.want, '1/70'); assert.deepEqual(r.at.action, log.actions[40]); assert.equal(Object.keys(r.at.rng).length, 7);
  // 换掉一个动作：从那一步起不同。
  const i = log.actions.findIndex(a => a.type === 'mail'); r = bend(l => { l.actions[i] = { type: 'endTurn' }; });
  assert.equal(r.at.step, i + 1); assert.match(r.problem, /首次分歧/);
});

test('多余、缺失的动作和不符的规则版本都会报错', () => {
  const log = read('lan-base-1001-lose.json'), bend = f => { const l = structuredClone(log); f(l); return replay(l).problem; };
  assert.match(bend(l => { l.actions.push({ type: 'endTurn' }); l.steps.push('x'); l.count++; }), /多出 1 个动作/);
  assert.match(bend(l => { l.actions.push({ type: 'endTurn' }); }), /写明 \d+ 个动作，实际有/);
  assert.match(bend(l => { l.actions.pop(); l.steps.pop(); l.count--; }), /没有结束/);
  assert.match(bend(l => { l.steps.pop(); }), /份摘要/);
  assert.match(bend(l => { l.actions[3] = { type: 'play', uid: 9999 }; }), /第 4 步 .* 被规则拒绝/);
  for (const v of [4, 99, undefined]) assert.match(bend(l => { l.rules = v; }), /规则版本/);
  assert.match(bend(l => { l.expect.hp = 5; }), /终局的 hp/);
});

test('统计：四类结局互斥，决策上限会记成超限，最后一张终结牌也计入出牌峰值', () => {
  const stuck = drive(newRun({ seed: '1' }), run => (run.phase === 'charter' ? { type: 'charter', kind: 'gold' } : run.phase === 'combat' ? { type: 'dropPotion', slot: 0 } : decide(run)));
  assert.equal(stuck.end, 'error');
  let last = null; const r = playRun('1003', { char: 'ling', watch: (a, was, now, ev) => { if (was.combat && !now.combat) last = { a, ev }; } });
  assert.equal(r.end, 'win'); assert.equal(last.a.type === 'play' ? last.ev.some(e => e.t === 'play') : true, true);
});

/* ---------- 历史记录 ---------- */

// 第 5 版规则只加了难度。顺风下，第 4 版记录的每个动作都应得到同样的结局。
for (const file of readdirSync(new URL('v4/', dir))) {
  test(`第 4 版记录 ${file}：在第 ${RULES_VERSION} 版规则的顺风难度下结局完全相同，动作序列也相同`, () => {
    const old = read(`v4/${file}`), now = read(file);
    assert.deepEqual(now.actions, old.actions); assert.deepEqual(now.expect, old.expect); assert.equal(now.end, old.end);
  });
}

// 第 3 轮的记录在新规则下只应有两处不同：首领奖励改为先牌后遗物，最后一次失血按实际扣掉的生命计。
for (const file of readdirSync(new URL('v3/', dir))) {
  test(`第 3 轮原始记录 ${file}：调换首领奖励顺序后，除失血口径外完全一致`, () => {
    const old = read(`v3/${file}`), now = read(file);
    let run = newRun({ seed: old.seed, char: old.char }), swaps = 0;
    const queue = [...old.actions];
    while (queue.length) {
      const r = run.reward;
      if (r?.kind === 'boss' && r.cards && queue[0].type === 'takeRelic') { assert.match(queue[1].type, /^(take|skip)Card$/); [queue[0], queue[1]] = [queue[1], queue[0]]; swaps++; }
      const out = act(run, queue.shift());
      assert.ok(out.ok, out.error); run = out.run;
    }
    assert.equal(run.result, old.end);
    assert.equal(swaps, run.stats.charters.length > 2 ? 2 : 1);
    const { lastHit, ...rest } = record(old, { run, end: run.result, actions: [] }).expect, { lastHit: was, ...restWas } = old.expect;
    assert.deepEqual(rest, restWas);
    assert.deepEqual([lastHit.source, lastHit.dmg, lastHit.absorbed, lastHit.turn], [was.source, was.dmg, was.absorbed, was.turn]);
    assert.equal(lastHit.lost + lastHit.over, was.lost, '旧记录把过量伤害也算进了失血');
    assert.deepEqual({ ...rest, lastHit }, now.expect, '与新记录一致');
  });
}
