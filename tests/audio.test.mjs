// 声音模块：用假的音频上下文推进时钟，核对调度、上限、回收、静音与后台恢复，不需要声卡。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Audio } from '../src/audio/index.js';
import { MAX_VOICES, TRIM } from '../src/audio/engine.js';
import { SFX } from '../src/audio/sfx.js';
import { arrange, BAR, bars, SCORES } from '../src/audio/score.js';
import { cleanPrefs } from '../src/save.js';

class Param { constructor(v = 0) { this.value = v; } setValueAtTime(v) { assert.ok(Number.isFinite(v)); this.value = v; return this; } linearRampToValueAtTime(v) { return this.setValueAtTime(v); } exponentialRampToValueAtTime(v) { assert.ok(v > 0); return this; } setTargetAtTime() { return this; } cancelScheduledValues() { return this; } }
class Node { constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; for (const k of ['gain', 'frequency', 'Q', 'detune', 'threshold', 'knee', 'ratio', 'attack', 'release']) this[k] = new Param(); } connect(to) { this.to = to; this.ctx.wired.add(this); return to; } disconnect() { this.to = null; this.ctx.wired.delete(this); } start(t = 0) { assert.ok(!this.t0, '同一音源只启动一次'); this.t0 = t; this.ctx.sources.add(this); } stop(t = this.ctx.currentTime) { this.t1 = t; } }
class Fake {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.wired = new Set(); this.sources = new Set(); this.destination = new Node(this, 'out'); Fake.made++; }
  createGain() { return new Node(this, 'gain'); } createOscillator() { return new Node(this, 'osc'); } createBufferSource() { return new Node(this, 'buf'); } createBiquadFilter() { return new Node(this, 'flt'); } createDynamicsCompressor() { return new Node(this, 'limit'); }
  createBuffer(c, n) { return { getChannelData: () => (this.data = new Float32Array(n)) }; }
  resume() { this.state = 'running'; this.onstatechange?.(); return Promise.resolve(); } suspend() { this.state = 'suspended'; this.onstatechange?.(); return Promise.resolve(); }
  /** 时钟只在运行时前进，到点的音源触发结束事件。 */
  run(sec, audio) { for (let t = 0; t < sec; t += 0.03) { if (this.state !== 'running') return; this.currentTime += 0.03; for (const s of [...this.sources]) if (s.t1 <= this.currentTime) { this.sources.delete(s); s.onended?.(); } audio.music.tick(); } }
  get sounding() { return [...this.sources].filter(s => s.t0 <= this.currentTime && s.t1 > this.currentTime).length; }
}
Fake.made = 0;
const made = [];
after(() => made.forEach(a => a.hide(true))); // 断言失败时也不留下计时器
const make = () => { const a = new Audio(() => new Fake()); made.push(a); a.apply(cleanPrefs({})); return a; };
const done = a => { a.hide(true); assert.equal(a.stats.timer, false, '停下后没有遗留的计时器'); };

test('乐谱：每小节四拍，曲式 8 至 16 小节成段，相邻小节不机械重复，速度在规定范围', () => {
  for (const [name, s] of Object.entries(SCORES)) {
    if (/^act|title/.test(name)) assert.ok(s.bpm >= 76 && s.bpm <= 88, name);
    if (['normal', 'elite', 'boss'].includes(name)) assert.ok(s.bpm >= 100 && s.bpm <= 116, name);
    assert.ok(bars(s) >= 16);
    const all = Array.from({ length: bars(s) }, (_, i) => arrange(name, i, { act: 1, high: true }));
    assert.equal(new Set(all.map(b => JSON.stringify(b))).size, all.length, `${name} 没有两小节完全相同`);
    for (const e of all.flat()) assert.ok(e.at >= 0 && e.at < BAR + 0.1 && e.len > 0 && e.vel > 0 && e.vel <= 1.05 && (!e.midi || (e.midi > 30 && e.midi < 104)), `${name} ${JSON.stringify(e)}`);
    assert.deepEqual(arrange(name, 3), arrange(name, 3), '编配没有随机成分');
  }
  assert.equal(new Set(Object.values(SCORES).map(s => JSON.stringify(s.A.tune))).size, Object.keys(SCORES).length, '每个场景各有主题');
  assert.ok(arrange('boss', 2, { high: true }).some(e => e.part === 'reply') && !arrange('boss', 2).some(e => e.part === 'reply'), '第二阶段才有高音回应');
});

test('解锁前不建上下文，反复解锁只建一个', () => {
  Fake.made = 0;
  const a = make();
  a.scene('title'); a.sfx('hit');
  assert.equal(Fake.made, 0); assert.equal(a.stats.state, 'none');
  for (let i = 0; i < 10; i++) a.unlock();
  assert.equal(Fake.made, 1); assert.equal(a.stats.deck, 'title/0'); assert.equal(a.stats.decks, 1);
  done(a);
});

test('全部音效都能发声，播完后音源与节点全部断开', () => {
  const a = make();
  a.unlock();
  const { ctx } = a.engine, idle = ctx.wired.size;
  for (const name of Object.keys(SFX)) { const n = a.stats.voices; assert.ok(a.sfx(name, { n: 3, nth: 2 }), name); assert.ok(a.stats.voices > n || a.stats.voices === MAX_VOICES, `${name} 有声音`); ctx.run(1.5, a); }
  assert.ok(Object.keys(SFX).length >= 17);
  assert.equal(a.stats.voices, 0); assert.equal(ctx.wired.size, idle, '只剩母线'); assert.equal(ctx.sources.size, 0);
  assert.equal(a.sfx('没有这种声音'), false);
  done(a);
});

test('同时发声不超过 24 路，要紧的命中声挤得进来，连击逐次放轻', () => {
  const a = make();
  a.scene('boss', { act: 3, high: true }); a.unlock();
  const { ctx } = a.engine;
  let top = 0;
  for (let i = 0; i < 400; i++) {
    a.sfx(['gather', 'shatter', 'bloom', 'reward', 'shuffle'][i % 5], { n: 4 });
    if (i % 4 === 0) assert.ok(a.sfx('hit'), '命中声没有被丢掉');
    ctx.run(0.03, a);
    top = Math.max(top, ctx.sounding);
  }
  assert.ok(top <= MAX_VOICES + 3, `同一时刻 ${top} 路（含 20 毫秒内正在淡出的）`); assert.ok(a.stats.peak <= MAX_VOICES, `峰值 ${a.stats.peak}`); assert.ok(top > 12, '确实压满过');
  const gains = [], voice = a.engine.voice.bind(a.engine);
  a.engine.voice = o => { gains.push(o.gain); return voice(o); };
  ctx.run(1, a); gains.length = 0;
  a.effects.play('tap'); const first = gains[0]; ctx.run(0.06, a); gains.length = 0; a.effects.play('tap');
  assert.ok(gains.includes(first * 0.8));
  done(a);
});

test('换场交叉淡化 0.6 秒：至多两首，旧的一首随后完全释放', () => {
  const a = make();
  a.unlock();
  const { ctx } = a.engine;
  a.scene('act1'); ctx.run(3, a);
  a.scene('normal', { act: 1 }); assert.equal(a.stats.decks, 2);
  ctx.run(0.8, a); assert.equal(a.stats.decks, 1);
  assert.ok([...a.engine.voices].every(v => v.owner === a.music.deck.id));
  a.scene('normal', { act: 1 }); assert.equal(a.stats.decks, 1, '同一首不重来');
  const bar = a.music.deck; a.scene('normal', { act: 1, high: true }); assert.equal(a.music.deck, bar);
  for (let i = 0; i < 50; i++) { a.scene(['title', 'act1', 'act2', 'elite', 'boss', 'win'][i % 6]); ctx.run(0.1, a); assert.ok(a.stats.decks <= 2); }
  ctx.run(2, a);
  assert.equal(a.stats.decks, 1); assert.ok(a.stats.voices <= MAX_VOICES);
  assert.equal([...ctx.wired].filter(n => n.kind === 'gain' && n.to === a.engine.music).length, 1, '连续换场 50 次后只剩一首的母线');
  done(a);
});

test('静音、切后台各十次：立刻归零，时钟冻结，不叠播也不补播', () => {
  const a = make();
  a.scene('act2'); a.unlock();
  const { ctx } = a.engine;
  ctx.run(2, a);
  for (let i = 0; i < 10; i++) {
    a.apply(cleanPrefs({ muted: true })); assert.equal(a.engine.master.gain.value, 0); assert.equal(ctx.state, 'suspended'); assert.equal(a.stats.timer, false); assert.equal(a.sfx('hit'), false);
    a.apply(cleanPrefs({})); a.unlock(); assert.equal(ctx.state, 'running'); ctx.run(0.5, a);
    a.hide(true); assert.equal(ctx.state, 'suspended'); const at = a.music.deck.bar; a.hide(false); assert.equal(a.music.deck.bar, at); ctx.run(0.5, a);
    assert.equal(a.stats.decks, 1); assert.ok(a.stats.voices < 16, `${a.stats.voices}`);
  }
  assert.equal(a.music.serial, 1, '始终是同一首');
  a.apply(cleanPrefs({ volume: 0.5, music: 0, sfx: 1 }));
  assert.deepEqual([a.engine.master, a.engine.music, a.engine.sfx].map(g => g.gain.value), [0.25, 0, TRIM.sfx]);
  done(a);
});

test('不支持或创建失败时静音继续', () => {
  const a = new Audio(() => { throw new Error('没有声卡'); });
  a.apply(cleanPrefs({})); a.scene('title');
  for (let i = 0; i < 3; i++) { a.unlock(); assert.equal(a.sfx('hit'), false); }
  assert.equal(a.stats.failed, true); a.hide(true); a.hide(false);
});

test('偏好：旧版开关换算，坏值回到默认', () => {
  assert.equal(cleanPrefs({ calm: true, helped: true }).motion, 'calm');
  assert.deepEqual(cleanPrefs({ volume: 9, music: 'x', sfx: 0, motion: '__proto__', muted: 1 }), { helped: false, muted: false, seen: [], motion: 'auto', volume: 0.8, music: 0.6, sfx: 0 });
  assert.equal(cleanPrefs(null).motion, 'auto');
});

test('声音与表现代码不碰玩法随机流，也不取外部资源', () => {
  for (const f of ['audio/engine', 'audio/music', 'audio/score', 'audio/sfx', 'audio/index', 'ui/timeline', 'ui/motion', 'ui/effects', 'ui/ledger', 'ui/input']) {
    const text = readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /core\/rng|Math\.random|\bfetch\(|XMLHttpRequest|decodeAudioData|https?:\/\/(?!www\.w3\.org)/, f);
  }
});
