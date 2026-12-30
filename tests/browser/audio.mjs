// 声音实听的替代：在真实 Chrome 里用离线上下文把每首配乐和每个音效渲染出来，量响度、峰值与差异。
// 用法：node tests/browser/audio.mjs [导出 wav 的目录]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';

const dir = process.argv[2];
if (dir) await mkdir(dir, { recursive: true });
const site = await serve(fileURLToPath(new URL('../../', import.meta.url))), page = await launch();
try {
  await page.goto(site.url);
  await page.eval(`(async () => {
    const { Engine } = await import('./src/audio/engine.js'), { Music } = await import('./src/audio/music.js'), { Sfx, SFX } = await import('./src/audio/sfx.js'), { SCORES } = await import('./src/audio/score.js');
    const RATE = 22050;
    // 离线上下文没有实时时钟：逐段挂起，在挂起点调度下一小段，与实机的提前量一致。
    window.render = async (sec, go) => {
      const ctx = new OfflineAudioContext(1, sec * RATE, RATE), g = new Engine(() => ctx);
      g.sync = () => {}; g.unlock();
      const step = go(g);
      for (let t = 0.05; t < sec - 0.05; t += 0.05) ctx.suspend(t).then(() => { step?.(); ctx.resume(); });
      step?.();
      const d = (await ctx.startRendering()).getChannelData(0);
      let peak = 0, sum = 0, cross = 0, clip = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); peak = Math.max(peak, a); sum += a * a; if (a >= 1) clip++; if (i && (d[i] < 0) !== (d[i - 1] < 0)) cross++; }
      window.last = d;
      return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), cross: Math.round(cross / sec), clip, voices: g.peak };
    };
    window.tune = (name, high, sec) => render(sec, g => { const m = new Music(g); clearInterval(m.timer); m.scene(name, { act: 1, high }); clearInterval(m.timer); m.timer = 1; return () => m.tick(); });
    window.shot = name => render(1.6, g => { new Sfx(g).play(name, { n: 3, nth: 2 }); });
    window.names = { tunes: Object.keys(SCORES), shots: Object.keys(SFX) };
  })()`);
  const save = async name => {
    if (!dir) return;
    const text = await page.eval('(() => { const b = new Uint8Array(new Int16Array(Array.from(window.last, v => Math.max(-1, Math.min(1, v)) * 32767)).buffer); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); })()');
    const pcm = Buffer.from(text, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(22050, 24); h.writeUInt32LE(44100, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    await writeFile(`${dir}/${name}.wav`, Buffer.concat([h, pcm]));
  };
  const { tunes, shots } = await page.eval('names'), rows = {};
  for (const [name, high] of [...tunes.map(t => [t, false]), ['boss', true]]) {
    const r = rows[`配乐 ${name}${high ? '·第二阶段' : ''}`] = await page.eval(`tune('${name}', ${high}, 24)`);
    await save(`${name}${high ? '-2' : ''}`);
    assert.ok(r.rms > 0.01 && r.rms < 0.3, `${name} 响度 ${r.rms}`); assert.equal(r.clip, 0, `${name} 削波`); assert.ok(r.voices <= 24);
  }
  assert.notEqual(rows['配乐 boss'].rms, rows['配乐 boss·第二阶段'].rms);
  for (const name of shots) {
    const r = rows[`音效 ${name}`] = await page.eval(`shot('${name}')`);
    await save(`sfx-${name}`);
    assert.equal(r.clip, 0, `${name} 削波`);
  }
  console.table(rows);
  assert.deepEqual(shots.filter(n => rows[`音效 ${n}`].peak < 0.03), [], '这些音效太轻');
  assert.deepEqual(page.errors, []);
  console.log(`通过｜${tunes.length} 首配乐、首领第二阶段与 ${shots.length} 个音效都有输出，无削波`);
} catch (e) { console.error('失败｜', e.message, page.errors); process.exitCode = 1; } finally { await page.close(); site.close(); }
