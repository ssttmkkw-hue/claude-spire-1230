// 重放仓库内保存的整局记录。不经过代理，只把动作交给规则，终局必须与记录一致。
// v3/ 存放第 3 轮的原始记录，只读不改。差异与原因见 tests/replays/README.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { validateRun } from '../src/validate.js';
import { record, replay } from './simulate.mjs';

const dir = new URL('./replays/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.json'));

test('每名角色至少一胜一败', () => {
  for (const char of ['lan', 'ling']) for (const end of ['win', 'lose']) assert.ok(files.some(f => f.startsWith(`${char}-`) && f.endsWith(`-${end}.json`)), `${char} ${end}`);
});

for (const file of files) {
  const log = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  test(`重放 ${file}`, () => {
    const r = replay(log);
    assert.equal(r.end, log.end, r.error);
    assert.deepEqual(record(log.seed, log.char, log.policy, r).expect, log.expect);
  });
  test(`${file}：每步存取一次，结果与不中断相同，战斗副本与牌组隔离`, () => {
    let run = newRun({ seed: log.seed, char: log.char });
    for (const a of log.actions) {
      run = act(JSON.parse(JSON.stringify(run)), a).run;
      assert.equal(validateRun(run), null);
      const c = run.combat;
      if (!c) continue;
      const own = new Set(run.deck.map(k => k.uid));
      for (const k of [...c.hand, ...c.draw, ...c.discard, ...c.exhaust, ...c.powers]) assert.ok(!own.has(k.uid));
      for (const n of [c.energy, c.color, c.buds, c.player.block, run.gold, run.hp]) assert.ok(Number.isInteger(n) && n >= 0);
    }
    assert.deepEqual(record(log.seed, log.char, log.policy, { run, end: run.result, actions: log.actions }).expect, log.expect);
  });
}

// 第 3 轮的记录在新规则下只应有两处不同：首领奖励改为先牌后遗物，最后一次失血按实际扣掉的生命计。
for (const file of readdirSync(new URL('v3/', dir))) {
  test(`第 3 轮原始记录 ${file}：调换首领奖励顺序后，除失血口径外完全一致`, () => {
    const old = JSON.parse(readFileSync(new URL(`v3/${file}`, dir), 'utf8')), now = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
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
    const { lastHit, ...rest } = record(old.seed, old.char, old.policy, { run, end: run.result, actions: [] }).expect, { lastHit: was, ...restWas } = old.expect;
    assert.deepEqual(rest, restWas);
    assert.deepEqual([lastHit.source, lastHit.dmg, lastHit.absorbed, lastHit.turn], [was.source, was.dmg, was.absorbed, was.turn]);
    assert.equal(lastHit.lost + lastHit.over, was.lost, '旧记录把过量伤害也算进了失血');
    assert.deepEqual({ ...rest, lastHit }, now.expect, '与新记录一致');
  });
}
