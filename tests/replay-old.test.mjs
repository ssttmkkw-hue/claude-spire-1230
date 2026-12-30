// 历史整局记录。先载入第 6 轮的数值快照，再重放：结算规则没有变，旧记录在旧数值下必须逐步一致。
import './patches/round6.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { record, replay } from './replay.mjs';
import { playRun } from './simulate.mjs';

const dir = new URL('./replays/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));

for (const file of readdirSync(new URL('v5/', dir))) test(`第 5 版记录 ${file}：在旧数值下逐步一致，原代理也走出同样的动作`, () => {
  const log = read(`v5/${file}`), r = replay(log, { rules: 5 }); assert.ok(r.ok, r.problem);
  assert.deepEqual(playRun(log.seed, { char: log.char, policy: log.policy, diff: log.diff }).actions, log.actions);
  assert.match(replay(log).problem, /规则版本/);
});

// 第 5 版规则只加了难度。顺风下，第 4 版记录的每个动作都应得到同样的结局。
for (const file of readdirSync(new URL('v4/', dir))) {
  test(`第 4 版记录 ${file}：在第 5 版规则的顺风难度下结局完全相同，动作序列也相同`, () => {
    const old = read(`v4/${file}`), now = read(`v5/${file}`);
    assert.deepEqual(now.actions, old.actions); assert.deepEqual(now.expect, old.expect); assert.equal(now.end, old.end);
  });
}

// 第 3 轮的记录在新规则下只应有两处不同：首领奖励改为先牌后遗物，最后一次失血按实际扣掉的生命计。
for (const file of readdirSync(new URL('v3/', dir))) {
  test(`第 3 轮原始记录 ${file}：调换首领奖励顺序后，除失血口径外完全一致`, () => {
    const old = read(`v3/${file}`), now = read(`v5/${file}`);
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
