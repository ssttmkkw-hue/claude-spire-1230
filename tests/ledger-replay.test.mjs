// 展示账本与已提交状态一致：每份现行整局记录的每一次战斗动作，逐条记完事件后，画面数值必须等于规则结果。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { digest, opening, record, visible } from '../src/ui/ledger.js';
import { ENEMIES } from '../src/data/enemies.js';

const dir = new URL('./replays/', import.meta.url);
for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  test(`账本：${file}`, () => {
    const saved = JSON.parse(readFileSync(new URL(file, dir)));
    let run = newRun({ seed: saved.seed, char: saved.char, diff: saved.diff }), checked = 0;
    for (const a of saved.actions) {
      const r = act(run, a);
      assert.ok(r.ok, r.error);
      const base = run.combat ? structuredClone(run) : r.run.combat ? opening(r.run) : null;
      if (base && r.ev.length) {
        if (base.combat.pending) { base.combat.pending = null; base.combat.phase = 'player'; }
        for (const e of r.ev) record(base, e);
        if (r.run.combat) assert.deepEqual(visible(base), visible(r.run), `第 ${run.rev} 步 ${a.type}`);
        else assert.ok(r.ev.at(-1).t === 'end' || r.ev.some(e => e.t === 'end'), '战斗结束有收尾事件');
        assert.doesNotMatch(digest(r.ev, u => ENEMIES[base.combat.enemies.find(e => e.uid === u).id].name), /undefined|NaN|\[object/);
        checked++;
      }
      run = r.run;
    }
    assert.ok(checked > 100, `核对了 ${checked} 次战斗动作`);
  });
}

