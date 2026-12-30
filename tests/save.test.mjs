// 第 6 轮：双槽存档、指针、恢复与多页协调。每种恢复都与不中断的同一串动作对照，再多走几步比较随后的随机结果。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { STREAMS } from '../src/core/rng.js';
import { Helm, Store } from '../src/save.js';
import { decide } from './agent.mjs';

const eq = assert.equal, PTR = 'fengji.helm', A = 'fengji.slot.a', B = 'fengji.slot.b';
const disk = (m = new Map()) => ({ m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } });
const ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, r.error); return r.run; };
const ptr = d => JSON.parse(d.getItem(PTR)), body = (d, s) => JSON.parse(d.getItem(`fengji.slot.${s}`));
/** 用代理走 n 步，每步都写盘。 */
const sail = (store, run, n) => { for (let i = 0; i < n && !run.result; i++) { run = ok(run, decide(run)); assert.ok(store.save(run), store.why); } return run; };
const begin = (seed = 'slot', n = 12, id = 'one') => { const d = disk(), s = new Store(d); let run = newRun({ seed, runId: id }); assert.ok(s.save(run)); run = sail(s, run, n); return { d, s, run }; };

test('两槽轮流写入，指针带航程编号、递增序号与终局标记，信封含版本与时间', () => {
  const d = disk(), s = new Store(d); let run = newRun({ seed: 'x', runId: 'one' });
  s.save(run, { ms: 7 }); eq(ptr(d).slot, 'a'); eq(ptr(d).seq, 1);
  run = ok(run, { type: 'charter', kind: 'plain' }); s.save(run); eq(ptr(d).slot, 'b'); eq(ptr(d).seq, 2);
  run = sail(s, run, 3); eq(ptr(d).seq, 5); eq(ptr(d).slot, 'a'); eq(ptr(d).done, false);
  const e = body(d, 'a');
  for (const k of ['v', 'rules', 'runId', 'seq', 'rev', 'done', 'at', 'meta', 'run']) assert.ok(k in e, k);
  eq(e.rev, run.rev); eq(body(d, 'b').rev, run.rev - 1, '另一槽留着上一步');
  assert.deepEqual(s.load().run, run);
});

test('写到一半失败，上一份原样可用，空间恢复后接着写', () => {
  const { d, s, run } = begin();
  const next = ok(run, decide(run)), was = ptr(d), keep = new Map(d.m);
  for (const [name, bad] of [
    ['写不进槽', { setItem: k => { throw new Error(k); } }],
    ['写不进指针', { setItem: (k, v) => { if (k === PTR) throw new Error('满'); d.m.set(k, v); } }],
    ['槽被截断', { setItem: (k, v) => { d.m.set(k, k === PTR ? v : v.slice(0, 200)); } }],
  ]) {
    d.m.clear(); for (const [k, v] of keep) d.m.set(k, v);
    s.storage = { ...d, ...bad };
    eq(s.save(next), false, name); eq(s.blocked, null, name); assert.ok(s.why, name); eq(s.ok, false);
    assert.deepEqual(ptr(d), was, `${name}：指针不动`); assert.deepEqual(new Store(d).load().run, run, `${name}：上一份可读`);
  }
  s.storage = d; eq(s.save(next), true); eq(s.ok, true); assert.deepEqual(new Store(d).load().run, next);
});

test('自相矛盾的状态不会切换指针', () => {
  const { d, s, run } = begin(), bad = structuredClone(run); bad.gold = -3; bad.rev++;
  eq(s.save(bad), false); assert.match(s.why, /越界/); assert.deepEqual(new Store(d).load().run, run);
});

test('主槽损坏时用同一航程的备用槽，说明原因；再存一次先补坏掉的那一槽', () => {
  for (const wreck of [() => '{oops', () => '', t => t.slice(0, 900), t => t.replace(/"gold":\d+/, '"gold":-1'), t => t.replace(/"runId":"one"/g, '"runId":"two"')]) {
    const { d, run } = begin('wreck'), { slot } = ptr(d), spare = slot === 'a' ? 'b' : 'a', prev = body(d, spare).run;
    d.setItem(`fengji.slot.${slot}`, wreck(d.getItem(`fengji.slot.${slot}`)));
    const s = new Store(d), got = s.load();
    assert.ok(got.recovered); assert.deepEqual(got.run, prev);
    s.adopt(got); const again = ok(prev, decide(prev)); eq(s.save(again), true);
    eq(ptr(d).slot, slot, '先写坏掉的那一槽'); assert.deepEqual(again, run, '重走一步与原来相同'); eq(body(d, spare).rev, prev.rev);
  }
});

test('备用槽损坏不影响继续；两槽都坏则保留原文，可以重新出发', () => {
  const { d, run } = begin('both'), { slot } = ptr(d), spare = slot === 'a' ? B : A;
  d.setItem(spare, 'xx'); let got = new Store(d).load(); eq(got.recovered, undefined); assert.deepEqual(got.run, run);
  d.setItem(slot === 'a' ? A : B, 'yy'); const s = new Store(d); got = s.load();
  assert.ok(got.error); assert.deepEqual([...got.texts].sort(), ['xx', 'yy']); eq(d.getItem(spare), 'xx');
  s.adopt(got); s.keepBroken(got.texts); const fresh = newRun({ seed: 'n', runId: 'two' }); eq(s.save(fresh), true);
  assert.deepEqual(new Store(d).load().run, fresh); assert.ok(d.getItem('fengji.broken').includes('yy'));
});

test('指针损坏或丢失：取序号最大的有效槽，不会换回另一段航程', () => {
  for (const junk of [null, '{', '{"slot":"c","seq":1}', '[]', '5']) {
    const { d, run } = begin('ptr'); junk === null ? d.removeItem(PTR) : d.setItem(PTR, junk);
    const s = new Store(d), got = s.load(); assert.ok(got.recovered); assert.deepEqual(got.run, run);
    s.adopt(got); eq(s.save(ok(run, decide(run))), true);
  }
  // 两槽同时有内容，只可能是同一段未结算的航程：换航程和结算时另一槽已经清掉。
  const { d } = begin('ptr'), { slot } = ptr(d), prev = body(d, slot === 'a' ? 'b' : 'a').run; d.removeItem(PTR); d.setItem(slot === 'a' ? A : B, '{');
  const got = new Store(d).load(); assert.ok(got.recovered); assert.deepEqual(got.run, prev);
  d.setItem(slot === 'a' ? A : B, JSON.stringify({ seq: 99, runId: 'two', run: {} })); assert.ok(new Store(d).load().error, '明确属于另一段航程时不擅自恢复');
});

test('覆盖旧航程、结算、主动清档之后，备用槽都不会让旧航程复活', () => {
  let { d, s, run } = begin('old');
  const fresh = newRun({ seed: 'new', runId: 'two' }); s.adopt(s.load()); eq(s.save(fresh), true);
  d.setItem(ptr(d).slot === 'a' ? A : B, '{'); assert.ok(new Store(d).load().error, '不回到被覆盖的航程');

  ({ d, s, run } = begin('end')); const before = d.getItem(ptr(d).slot === 'a' ? A : B), end = ok(run, { type: 'abandon' }); eq(s.save(end), true);
  eq(ptr(d).done, true); eq(new Store(d).load().run.result, 'lose');
  // 即便有人把战前那一槽放回去、又弄坏结局，也不能退回战前。
  const main = ptr(d).slot; d.setItem(main === 'a' ? B : A, before); d.setItem(main === 'a' ? A : B, '{'); assert.match(new Store(d).load().error, /已经结算/);

  ({ d, s } = begin('clear')); const other = new Store(d); other.adopt(other.load()); const spare = d.getItem(A);
  eq(s.clear(), true); eq(new Store(d).load(), null); d.setItem(A, spare); eq(new Store(d).load(), null, '残留的一槽也不恢复');
  eq(other.save(newRun({ seed: 'z', runId: 'one' })), false); eq(other.blocked.kind, 'cleared');
  const n = new Store(d); n.adopt(n.load()); eq(n.save(fresh), true, '清档后可以重新出发'); assert.deepEqual(new Store(d).load().run, fresh);
});

test('旧单槽存档：读得出就迁移，第一次写成后移走旧键；读不出则原文不动', () => {
  const saves = JSON.parse(readFileSync(new URL('./fixtures/old-saves.json', import.meta.url), 'utf8'));
  for (const [name, old] of Object.entries(saves)) {
    const d = disk(), text = JSON.stringify({ v: old.v, meta: { ms: 9 }, run: old }); d.setItem('fengji.run', text);
    const s = new Store(d), got = s.load(); eq(got.error, undefined, name); eq(got.migrated, true); eq(got.meta.ms, 9); eq(got.run.diff, old.v < 5 ? 'fair' : old.diff); eq(d.getItem('fengji.run'), text, '读取不改原文');
    s.adopt(got); eq(s.save(got.run), true); eq(d.getItem('fengji.run'), null); assert.deepEqual(new Store(d).load().run, JSON.parse(JSON.stringify(got.run)), name);
  }
  const d = disk(); d.setItem('fengji.run', '{"v":4,"run":{"v":4}}'); const s = new Store(d), got = s.load();
  assert.ok(got.error); eq(got.texts[0], d.getItem('fengji.run')); s.adopt(got); eq(s.save(newRun({ seed: 'q', runId: 'q' })), true);
});

test('两页同一时刻写入：无论先后怎样交错，留下的都是一份完整存档，且只有一页能继续', () => {
  for (let cut = 1; cut < 6; cut++) {
    const { d, run } = begin('race'), one = new Store(d), two = new Store(d); one.adopt(one.load()); two.adopt(two.load());
    const a = ok(run, { type: run.phase === 'combat' ? 'endTurn' : 'abandon' }), b = ok(run, { type: 'abandon' });
    // 甲页写到第 cut 次读写时，乙页整个插进来。
    let n = 0; const hook = f => (...x) => { if (++n === cut + 6) { n = -999; two.save(b); } return f(...x); };
    one.storage = { getItem: hook(d.getItem), setItem: hook(d.setItem), removeItem: hook(d.removeItem) };
    one.save(a); one.storage = d;
    const left = new Store(d).load(); assert.ok(left?.run || left?.error, '有明确结果');
    if (left.run) assert.ok([JSON.stringify(a), JSON.stringify(b)].includes(JSON.stringify(left.run)));
    assert.ok([one, two].filter(s => !s.conflict()).length <= 1, `第 ${cut} 种交错只留一页有效`);
  }
});

test('掌舵权：后来的一页接管，先前那页立刻得知；自己重新接手不算丢失', async () => {
  // 按网页锁的规则写的替身：steal 会让原持有者的请求失败。
  let held = null; const locks = { request: (name, o, fn) => new Promise((yes, no) => { held?.no(new Error('被接管')); const me = held = { no }; Promise.resolve(fn()).then(v => { if (held === me) held = null; yes(v); }); }) };
  const lost = [], one = new Helm(locks, () => lost.push('一')), two = new Helm(locks, () => lost.push('二')), tick = () => new Promise(r => setTimeout(r));
  one.take(); await tick(); one.take(); await tick(); assert.deepEqual(lost, []); eq(one.lost, false);
  two.take(); await tick(); assert.deepEqual(lost, ['一']); eq(one.lost, true); eq(two.lost, false);
  one.take(); await tick(); assert.deepEqual(lost, ['一', '二']); eq(one.lost, false);
  one.release(); two.release(); await tick(); eq(two.lost, false);
  const none = new Helm(undefined, () => lost.push('无')); none.take(); eq(none.lost, false);
});

test('每一步都关页重开：两名角色、三档难度，整局与不中断完全相同，随机游标一致', () => {
  for (const char of ['lan', 'ling']) for (const diff of ['novice', 'fair', 'gale']) {
    const d = disk(); let live = newRun({ seed: '31', char, diff, runId: 'r' }), kept = live; assert.ok(new Store(d).save(kept));
    for (let i = 0; i < 160 && !live.result; i++) {
      const a = decide(live); live = ok(live, a);
      const s = new Store(d), got = s.load(); s.adopt(got); kept = ok(got.run, a); assert.ok(s.save(kept), s.why);
      assert.deepEqual(kept, live);
    }
    for (const k of STREAMS) eq(kept.rng[k], live.rng[k]);
  }
});
