// 展示账本与已提交状态一致：四条整局记录的每一次战斗动作，逐条记完事件后，画面数值必须等于规则结果。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { digest, opening, record, visible } from '../src/ui/ledger.js';
import { ENEMIES } from '../src/data/enemies.js';
import { scene } from './helpers.mjs';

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

test('账本：临时牌、满手生成、弃牌、消耗、逆风与药水', () => {
  const s = scene({ char: 'lan', hand: ['sailknot', 'shuttle'], draw: ['shuttle', 'shuttle'], discard: ['sailknot'], turn: 30, energy: 5, enemies: ['foldfinch', 'bellorb'], foe: { poison: 30 }, run: { hp: 60 } });
  s.run.potions = ['bluebell', 'snowplume'];
  let run = s.run;
  for (const a of [{ type: 'potion', slot: 0 }, { type: 'potion', slot: 1 }, { type: 'mail', uid: run.combat.hand.find(k => k.id === 'shuttle').uid }, { type: 'endTurn' }, { type: 'endTurn' }]) {
    const r = act(run, a), base = structuredClone(run);
    assert.ok(r.ok, r.error);
    for (const e of r.ev) record(base, e);
    assert.deepEqual(visible(base), visible(r.run), a.type);
    run = r.run;
  }
});

test('敌人事件：中毒致死不出手，防守、蓄势与攻击各有动作类型', () => {
  const dead = scene({ hand: ['sailknot'], foe: { hp: 4, block: 20, poison: 4 }, enemies: ['windbun', 'bellorb'] });
  dead.end();
  const mine = dead.ev.filter(e => e.uid === dead.foe.uid || e.who === dead.foe.uid || e.by === dead.foe.uid).map(e => e.t);
  assert.ok(mine.includes('die')); assert.ok(!mine.includes('op'), '倒下的敌人没有行动');
  for (const [id, move, want] of [['windbun', 1, ['block', 'str']], ['mistbeak', 2, ['charge']], ['tideidol', 2, ['atk']], ['foldfinch', 2, ['weak']], ['bellorb', 2, ['block', 'atk']]]) {
    const s = scene({ enemies: [id], foe: { move } });
    s.end();
    assert.deepEqual(s.ev.filter(e => e.t === 'op').map(e => e.op), want, id);
    const at = s.ev.findIndex(e => e.t === 'op');
    assert.ok(s.ev.findIndex(e => e.t === 'enemyAct') < at && s.ev.findIndex(e => e.t === 'ready') > at);
  }
  const hits = scene({ enemies: ['tideidol'], foe: { move: 2 }, player: { block: 8 } });
  hits.end();
  const h = hits.ev.filter(e => e.t === 'hurt' && e.who === 'p');
  assert.deepEqual(h.map(e => [e.absorbed, e.lost]), [[6, 0], [2, 4], [0, 6]], '逐段分开格挡与失血');
});
