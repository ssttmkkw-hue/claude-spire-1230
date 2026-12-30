// 重放仓库内保存的整局记录。不经过代理，只把动作交给规则，终局必须与记录一致。
// 规则或数值有意改动后，用 docs/progress.md 里的命令重新生成。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { validateRun } from '../src/save.js';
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
