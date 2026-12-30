// 重放仓库内保存的整局记录。不经过代理，只把动作交给规则，逐步核对状态摘要。
// v3/、v4/、v5/ 是以前各轮的原始记录，由 replay-old.test.mjs 在旧数值下对照。差异与原因见 tests/replays/README.md。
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
  for (const v of [5, 99, undefined]) assert.match(bend(l => { l.rules = v; }), /规则版本/);
  assert.match(bend(l => { l.expect.hp = 5; }), /终局的 hp/);
});

test('统计：四类结局互斥，决策上限会记成超限，最后一张终结牌也计入出牌峰值', () => {
  const stuck = drive(newRun({ seed: '1' }), run => (run.phase === 'charter' ? { type: 'charter', kind: 'gold' } : run.phase === 'combat' ? { type: 'dropPotion', slot: 0 } : decide(run)));
  assert.equal(stuck.end, 'error');
  let last = null; const r = playRun('1003', { char: 'ling', watch: (a, was, now, ev) => { if (was.combat && !now.combat) last = { a, ev }; } });
  assert.equal(r.end, 'win'); assert.equal(last.a.type === 'play' ? last.ev.some(e => e.t === 'play') : true, true);
});
