// 第 8 轮回归：帧时间与重绘、连续换场、长战斗、旧档迁移、触控边界、无障碍。
// 用法：node tests/browser/round8.mjs [截图目录]     ONLY=1,3 可只跑某几段
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';
import { auditor } from './audit.mjs';
import * as X from './scenes.mjs';
import { act } from '../../src/core/run.js';
import { migrateRun } from '../../src/save.js';
import { decide } from '../agent.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const only = process.env.ONLY?.split(',').map(Number), part = n => !only || only.includes(n);
const site = await serve(root), page = await launch(), click = s => page.click(s), report = [];
const say = t => { report.push(t); console.log(`通过｜${t}`); };
const snap = async name => { if (shots) await writeFile(`${shots}/${name}.png`, await page.shot()); };
const prefs = p => page.eval(`localStorage.setItem('fengji.prefs', '${JSON.stringify({ helped: true, motion: 'std', ...p })}')`);
const hook = () => page.eval("import('./src/ui/app.js').then(m => { window.__app = m; })");
const plain = o => JSON.parse(JSON.stringify(o)), load = () => page.eval('__run()');
const put = async run => { await page.eval(`__put(${JSON.stringify(run)})`); await page.reload(); await click('[data-do="continue"]'); await page.wait('!document.querySelector(".title")'); await hook(); };
const size = (w, h, dpr = 1) => page.size(w, h, w < 1000).then(() => page.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: w < 1000 }));
const open = 'document.querySelector("dialog[open]")';

/* ---------- 测量 ---------- */

/** 用 requestAnimationFrame 逐帧取间隔。during 在采样期间执行。 */
const FRAMES = ms => `new Promise(ok => { const l = []; let last = 0; const end = performance.now() + ${ms}, f = t => { if (last) l.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else ok(l); }; requestAnimationFrame(f); })`;
async function frames(ms, during) {
  const going = page.eval(FRAMES(ms)); await during?.();
  const l = (await going).sort((a, b) => a - b), q = p => +l[Math.min(l.length - 1, Math.floor(l.length * p))].toFixed(1);
  return { n: l.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) };
}
/** 整机占用百分比。同一台机器上别的程序会挤占处理器，帧时间只在空闲时才有意义。 */
const ticks = () => cpus().reduce(([i, n], { times: t }) => [i + t.idle, n + t.idle + t.user + t.nice + t.sys + t.irq], [0, 0]);
async function busy(ms) { const a = ticks(); await page.sleep(ms); const b = ticks(); return Math.round(100 * (1 - (b[0] - a[0]) / (b[1] - a[1]))); }
/** 整段合计最多等 90 秒。等不到也照测，不放宽上限，只把占用写进结果。原来每个场景各等三分钟，机器忙时光等就要近一小时。 */
let patience = 90;
async function idle() { let v = await busy(1000); while (v >= 25 && patience-- > 0) v = await busy(1000); return v; }
/** 从性能记录里取光栅化总耗时。它在别的线程上，帧间隔里看不出来，手机却会因此发热掉帧。 */
async function raster(ms, during) {
  await page.cmd('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: ['disabled-by-default-devtools.timeline', 'devtools.timeline', 'cc'], excludedCategories: ['*'] } });
  await during?.(); await page.sleep(ms);
  const done = new Promise(r => { page.onTrace = r; });
  await page.cmd('Tracing.end');
  const { stream } = await done; let text = '';
  for (;;) { const c = await page.cmd('IO.read', { handle: stream, size: 1 << 20 }); text += c.data; if (c.eof) break; }
  await page.cmd('IO.close', { handle: stream });
  return Math.round(JSON.parse(text).traceEvents.filter(e => e.name === 'RasterTask' && e.dur).reduce((s, e) => s + e.dur / 1000, 0) / (ms / 1000));
}
/** 回收垃圾之后的常驻数量。 */
async function census() {
  for (let i = 0; i < 2; i++) await page.cmd('HeapProfiler.collectGarbage');
  const m = Object.fromEntries((await page.cmd('Performance.getMetrics')).metrics.map(k => [k.name, k.value]));
  const app = await page.eval(`(() => { const { app, combat } = window.__app, s = app.audio.stats; return { voices: s.voices, decks: s.decks, debris: combat.debris, lines: combat.lines.size, motes: document.querySelectorAll('.mote, .ghost, .float, .arc, .aura, .pellet').length, anims: document.getAnimations().length }; })()`);
  return { nodes: m.Nodes, listeners: m.JSEventListeners, docs: m.Documents, heap: +(m.JSHeapUsedSize / 1048576).toFixed(2), ...app };
}
/** 直接换上一份局面并走正常的整页渲染，含换场遮片与配乐。null 为标题，'select' 为选角。 */
const show = run => page.eval(`(() => { const { app, combat } = window.__app; combat.skip(); app.run = ${run && run !== 'select' ? JSON.stringify(run) : 'app.run'}; app.screen = ${run === 'select' ? "'select'" : run ? "'run'" : "'title'"}; app.render(); })()`);

try {
  await page.cmd('Performance.enable'); await page.cmd('HeapProfiler.enable');
  console.log(`环境｜${cpus()[0].model}，${cpus().length} 线程，${(await page.cmd('Browser.getVersion').catch(() => ({}))).product || await page.eval('navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]')}，软件渲染，Node ${process.version}`);

  /* 一、帧时间与重绘 */
  if (part(1)) {
    const maps = X.step(X.reward('normal'), { type: 'leaveReward' });
    for (const [label, w, h, dpr, cpu, cap] of [['桌面 1440×900', 1440, 900, 1, 1, 17.5], ['窄屏 390×844，2 倍像素，处理器降速 4 倍', 390, 844, 2, 4, 33]]) {
      await size(w, h, dpr); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs(); await page.reload();
      const line = []; let load = 0;
      const measure = async (name, budget, during, before) => {
        await page.sleep(1300);
        load = Math.max(load, await idle()); const heat = await raster(2000, during); await before?.();
        await page.cmd('Emulation.setCPUThrottlingRate', { rate: cpu });
        const f = await frames(4000, during);
        await page.cmd('Emulation.setCPUThrottlingRate', { rate: 1 });
        line.push(`${name} ${f.p50}/${f.p95}/${f.max}，光栅 ${heat}`);
        assert.ok(f.p95 <= cap, `${label} ${name}：第 95 百分位 ${f.p95} 毫秒，上限 ${cap}，整机占用 ${load}%`);
        assert.ok(heat <= budget, `${label} ${name}：每秒光栅化 ${heat} 毫秒，上限 ${budget}`);
      };
      await measure('标题', 250);
      await put(maps); await measure('航线', 40);
      await put(X.interlude()); await measure('幕间', 300);
      await put(X.over(true)); await measure('归航', 300);
      await put(X.crowd('ling')); await measure('双敌满手待机', 40);
      await click('.hand .card'); await measure('选中瞄准', 80);
      for (const char of ['lan', 'ling']) { const run = X.crowd(char); run.hp = run.maxHp = 400; await put(run); await measure(`${char === 'lan' ? '岚沐' : '禾铃'}敌方回合`, 260, () => click('.end'), async () => { await put(run); await page.sleep(900); }); }
      const last = X.boss(3); last.hp = last.maxHp = 400; await put(last); await measure('第三幕首领连击', 260, () => click('.end'), async () => { await put(last); await page.sleep(900); });
      if (w < 1000) {
        await put(X.crowd('lan'));
        await measure('横滑手牌', 200, async () => { for (const d of [-900, 900, -900]) await page.cmd('Input.synthesizeScrollGesture', { x: 200, y: 640, xDistance: d, yDistance: 0, speed: 1600, gestureSourceType: 'touch' }); });
      }
      say(`${label}：帧间隔中位/第 95/最大（毫秒）与每秒光栅耗时（毫秒）｜${line.join('；')}｜各场景开测前整机占用最高 ${load}%`);
    }
  }

  /* 二、连续换场 50 次 */
  if (part(2)) {
    await size(1440, 900); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs({ muted: false, motion: 'std' }); await page.reload(); await hook();
    await click('[data-do="settings"]'); await click('dialog [data-do="close"]'); await page.wait('window.__app.app.audio.stats.state === "running"');
    const tour = [null, 'select', X.step(X.reward('normal'), { type: 'leaveReward' }), X.crowd('lan'), X.reward('elite'), X.door('shop'), X.crowd('ling'), X.door('event'), X.interlude(), X.boss(3), X.over(true)], go = async (n, ms) => { for (let i = 0; i < n; i++) { await show(tour[i % tour.length]); await page.sleep(ms); } await show(null); };
    const calm = async () => { await page.sleep(1500); return census(); };
    await go(11, 120); const first = await calm();
    let top = 0, loud = 0;
    for (let i = 0; i < 50; i++) { await show(tour[i % tour.length]); await page.sleep(180); const s = await page.eval('window.__app.app.audio.stats'); loud = Math.max(loud, s.voices); top = Math.max(top, s.decks); }
    await show(null); const slow = await calm();
    await go(50, 0); const fast = await calm();
    for (const [name, c] of [['每次停留 180 毫秒', slow], ['一刻不停', fast]]) {
      assert.ok(c.listeners <= first.listeners + 4, `${name}：监听器 ${first.listeners} → ${c.listeners}`);
      assert.ok(Math.abs(c.nodes - first.nodes) <= 40, `${name}：节点 ${first.nodes} → ${c.nodes}`);
      assert.ok(c.heap - first.heap < 1.5, `${name}：内存 ${first.heap} → ${c.heap} MB`);
      assert.deepEqual([c.debris, c.motes, c.docs], [0, 0, first.docs], `${name}：临时画面没有清干净`);
      assert.ok(c.decks === 1 && c.voices <= 24, `${name}：配乐 ${c.decks} 首，发声 ${c.voices} 路`);
      assert.ok(c.anims <= first.anims, `${name}：动画 ${first.anims} → ${c.anims}`);
    }
    assert.ok(top <= 2, `同时有 ${top} 首配乐`);
    say(`换场 50 次两轮：监听器 ${first.listeners}→${slow.listeners}→${fast.listeners}，节点 ${first.nodes}→${slow.nodes}→${fast.nodes}，内存 ${first.heap}→${slow.heap}→${fast.heap} MB，途中发声最多 ${loud} 路，配乐最多 ${top} 首，结束后剩 ${fast.voices} 路、${fast.decks} 首，粒子与临时节点 0`);
    // 静音后全部收声，再开只有一首。
    await click('.mute'); await page.sleep(300); assert.equal(await page.eval('window.__app.app.audio.stats.on'), false);
    await click('.mute'); await page.wait('window.__app.app.audio.stats.state === "running"'); await page.sleep(300); assert.equal(await page.eval('window.__app.app.audio.stats.decks'), 1);
    // 回放只换变了的控件：抽牌时寄信口和能量不该被重建。结束回合全程禁用，播完恢复。
    { const run = X.crowd('ling'); run.hp = run.maxHp = 400; await put(run); await page.sleep(900);
      await page.eval(`(() => { window.__n = { energy: 0, end: 0, on: 0 }; new MutationObserver(l => { for (const m of l) for (const k of m.addedNodes) if (k.matches?.('.energy')) __n.energy++; }).observe(document.querySelector('.left'), { childList: true }); new MutationObserver(l => { for (const m of l) for (const k of m.addedNodes) if (k.matches?.('.end')) { __n.end++; if (window.__app.combat.playing && !k.disabled) __n.on++; } }).observe(document.querySelector('.right'), { childList: true }); })()`);
      await click('.end'); assert.equal(await page.eval('document.querySelector(".end").disabled'), true); await page.wait('!window.__app.combat.playing');
      const n = await page.eval('window.__n'); assert.ok(n.energy <= 3 && n.end <= 4 && !n.on, `回合内重建次数 ${JSON.stringify(n)}`); assert.equal(await page.eval('document.querySelector(".end").disabled'), false);
    }
  }

  /* 三、长战斗：连续打满 34 回合 */
  if (part(3)) {
    await size(390, 844, 2); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs({ motion: 'fast' });
    let run = X.duo({ char: 'ling' }); run.hp = run.maxHp = 999; await put(run); run = await load();
    let mid, bytes = 0;
    while (run.combat && run.combat.turn < 35) {
      const mail = run.combat.hand.find(k => !k.letter);
      for (const a of [...(mail ? [{ type: 'mail', uid: mail.uid }] : []), { type: 'endTurn' }]) {
        const r = act(run, a); assert.ok(r.ok, r.error); run = r.run;
        await page.eval(`window.__app.combat.guard = 0; window.__app.app.dispatch(${JSON.stringify(a)})`);
      }
      await page.wait('!window.__app.combat.playing');
      if (run.combat?.turn === 12) mid = await census();
      bytes = Math.max(bytes, await page.eval('__disk().length'));
    }
    assert.ok(run.combat, '应当还在战斗中'); await page.sleep(1200);
    const end = await census(); assert.deepEqual(await load(), plain(run), '界面与规则走到同一状态');
    assert.ok(end.listeners <= mid.listeners + 4, `监听器 ${mid.listeners} → ${end.listeners}`); assert.ok(end.heap - mid.heap < 1.5, `内存 ${mid.heap} → ${end.heap}`); assert.equal(end.debris + end.motes, 0); assert.ok(run.combat.log.length <= 100, '战斗记录有上限'); assert.ok(bytes < 200000);
    const load3 = await idle(); await page.cmd('Emulation.setCPUThrottlingRate', { rate: 4 }); const f = await frames(3000, () => click('.end')); await page.cmd('Emulation.setCPUThrottlingRate', { rate: 1 }); assert.ok(f.p95 <= 33, `第 35 回合第 95 百分位 ${f.p95}，开测前整机占用 ${load3}%`);
    await auditor(page)('第 35 回合'); await snap('390x844-第35回合');
    say(`单场打到第 35 回合：内存 ${mid.heap}→${end.heap} MB，监听器 ${mid.listeners}→${end.listeners}，两槽存档共约 ${Math.round(bytes / 1000)} 千字符，战斗记录 ${run.combat.log.length} 条；敌方回合第 95 百分位 ${f.p95} 毫秒（降速 4 倍，开测前整机占用 ${load3}%）`);
  }

  /* 四、旧档迁移：从标题继续，再走到本场或本页结束 */
  if (part(4)) {
    await size(390, 844); await page.goto(site.url);
    const old = JSON.parse(await readFile(new URL('../fixtures/old-saves.json', import.meta.url), 'utf8')), names = Object.keys(old);
    for (const name of names) {
      await page.eval('localStorage.clear()'); await prefs({ motion: 'calm' });
      const [v, up] = [old[name].v, plain(migrateRun(old[name]))];
      await page.eval(`localStorage.setItem('fengji.run', ${JSON.stringify(JSON.stringify({ v, meta: { ms: 60000 }, run: old[name] }))})`);
      await page.reload(); await click('[data-do="continue"]'); await page.wait('!document.querySelector(".title")'); await hook();
      assert.deepEqual(plain(await page.eval('window.__app.app.run')), up, `${name} 迁移结果`);
      await auditor(page)(`旧档 ${name}`);
      let run = up;
      for (let i = 0; i < 6 && !run.result; i++) {
        const a = decide(run, 'step'), r = act(run, a); assert.ok(r.ok, `${name} ${r.error}`); run = r.run;
        assert.equal(await page.eval(`window.__app.combat.guard = 0; window.__app.app.dispatch(${JSON.stringify(a)})`), true, name);
        assert.deepEqual(await load(), plain(run), `${name} 第 ${i + 1} 步`);
      }
      if (!run.result) { await page.reload(); await click('[data-do="continue"]'); await hook(); assert.deepEqual(plain(await page.eval('window.__app.app.run')), plain(run), `${name} 刷新后`); assert.equal(await page.eval('localStorage.getItem("fengji.run")'), null, '旧键已收走'); }
    }
    say(`第 1、2、3、5 版旧档 ${names.length} 份：都能继续，再走 6 步与规则推演一致，刷新后不变`);
  }

  /* 五、触控边界 */
  if (part(5)) {
    const touch = (type, pts) => page.cmd('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    for (const [w, h] of [[360, 800], [740, 360]]) {
      await size(w, h); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs({ motion: 'calm' });
      const run = plain(X.crowd('lan')); await put(run); await page.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const box = q => page.eval(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`), mid = async q => { const [x, y, bw, bh] = await box(q); return [x + bw * 0.3, y + bh / 2]; };
      const same = async why => { assert.deepEqual(await load(), run, why); assert.equal(await page.eval('!!document.querySelector("dialog[open]")'), false, why); };
      const card = await mid('.hand .card'), end = await mid('.end'), foe = await mid('.foe .fig');
      for (let i = 0; i < 5; i++) {
        // 两指同时按下：既不出牌也不结束回合。
        await touch('touchStart', [card]); await touch('touchStart', [card, end]); await touch('touchEnd', []); await page.sleep(60);
        // 在结束回合上按下，滑出去再松手。
        await touch('touchStart', [end]); await touch('touchMove', [[end[0], end[1] - 60]]); await touch('touchMove', [[w / 2, h / 2]]); await touch('touchEnd', []); await page.sleep(40);
        // 长按到一半被系统收走，之后也不该弹出详情。
        await touch('touchStart', [foe]); await page.sleep(200); await touch('touchCancel', []); await page.sleep(260);
      }
      await same(`${w}×${h} 多指、滑出、取消`);
      // 四角与边缘：点空处没有反应，也不会报错。
      for (const p of [[1, 1], [w - 1, 1], [1, h - 1], [w - 1, h - 1]]) { await touch('touchStart', [p]); await touch('touchEnd', []); await page.sleep(50); if (await page.eval(`!!${open}`)) await click('dialog [data-do="close"]'); }
      // 按钮最外圈也点得到：结束回合的四边各缩进 2 像素。
      const [x, y, bw, bh] = await box('.end');
      for (const p of [[x + 4, y + bh / 2], [x + bw - 4, y + bh / 2], [x + bw / 2, y + 2], [x + bw / 2, y + bh - 2]]) assert.equal(await page.eval(`!!document.elementFromPoint(${p})?.closest('.end')`), true, `${w}×${h} 结束回合边缘 ${p}`);
      // 连点结束回合 6 下只结束一次。
      for (let i = 0; i < 6; i++) { await touch('touchStart', [end]); await touch('touchEnd', []); }
      await page.sleep(300); assert.equal((await load()).combat.turn, run.combat.turn + 1, '连点只结束一次');
    }
    say('两种窄视口：两指齐按、按下滑出、系统收走触摸各 5 次都不误触；连点 6 下只结束一个回合；按钮边缘可点');
  }

  /* 六、无障碍 */
  if (part(6)) {
    const A11Y = `(() => { const out = [], box = document.querySelector('dialog[open]') || document.querySelector('#app');
      const vis = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden', label = el => (el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent) || el.labels?.[0]?.textContent || el.textContent || el.title || '').trim();
      if (document.documentElement.lang !== 'zh-CN') out.push('页面语言');
      for (const el of box.querySelectorAll('button, input, summary, [role]')) if (vis(el) && !label(el) && el.getAttribute('role') !== 'presentation') out.push('没有名称 ' + el.outerHTML.slice(0, 80));
      for (const el of box.querySelectorAll('button')) if (/[A-Za-z]{3,}/.test(label(el))) out.push('名称含英文 ' + label(el).slice(0, 40));
      for (const el of box.querySelectorAll('svg')) if (vis(el) && !el.closest('[aria-hidden="true"]') && !el.closest('button, [role="img"]')) out.push('装饰图没有对读屏隐藏 ' + (el.getAttribute('class') || el.parentElement.className));
      if (!document.querySelector('dialog[open]') && [...box.querySelectorAll('h1')].length !== 1) out.push('页面标题应有且只有一个，实有 ' + box.querySelectorAll('h1').length);
      const d = document.querySelector('dialog[open]'); if (d && !document.getElementById(d.getAttribute('aria-labelledby') || '-')?.textContent.trim()) out.push('弹层没有名称');
      const ids = [...document.querySelectorAll('#app [id], #sheet [id]')].map(e => e.id); if (new Set(ids).size !== ids.length) out.push('重复编号');
      return [...new Set(out)]; })()`;
    const check = async name => assert.deepEqual(await page.eval(A11Y), [], `${name} 无障碍`);
    await size(1280, 720); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs({ motion: 'calm' }); await page.reload(); await hook(); await check('标题');
    const scenes = { 选角: 'select', 航线: X.step(X.reward('normal'), { type: 'leaveReward' }), 战斗: X.crowd('ling'), 奖励: X.reward('boss'), 商店: X.door('shop'), 事件: X.door('event'), 休息: X.door('rest', { floor: 6 }), 委托: X.delivery(), 幕间: X.interlude(), 归航: X.over(true), 败局: X.fallen() };
    let n = 1;
    for (const [name, run] of Object.entries(scenes)) { await show(run); await check(name); n++; }
    await put(X.crowd('ling'));
    for (const [name, go] of [['菜单', '[data-do="menu"]'], ['牌组', '[data-do="viewDeck"]'], ['状态', '.hero .under'], ['敌人', '.foe .intent'], ['记录', '[data-do="log"]'], ['遗物', '.relic'], ['词语', '.colors']]) {
      await click(go); await page.wait(open); await check(name); n++;
      for (let i = 0; i < 30; i++) { await page.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await page.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); assert.equal(await page.eval('document.activeElement === document.body || !!document.activeElement.closest("dialog")'), true, `${name}：焦点跑出弹层`); }
      await page.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.wait(`!${open}`);
      assert.equal(await page.eval('document.activeElement !== document.body && !!document.activeElement.closest("#app")'), true, `${name}：关闭后焦点没有回到页面`);
    }
    // 桌面放大到 200% 相当于一半大小的视口。文字不裁、控件都在。
    await size(640, 360); for (const [name, run] of Object.entries(scenes)) { await show(run); await page.sleep(60); await auditor(page)(`放大 200% ${name}`); if (name === '战斗') { await click('.hand .card'); await auditor(page)('放大 200% 选中'); await snap('640x360-选中'); } }
    // 强制高对比配色下，血条、牌面与资源仍看得见。
    await size(1280, 720); await page.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] }); await show(scenes.战斗); await page.sleep(200);
    assert.notEqual(await page.eval('getComputedStyle(document.querySelector(".hpbar i")).backgroundImage'), 'none'); await snap('1280x720-高对比'); await page.cmd('Emulation.setEmulatedMedia', { features: [] });
    say(`无障碍 ${n} 屏：控件都有中文名称，每页一个标题，弹层有名称、锁住焦点并在关闭后归还；放大 200% 版面完整；高对比配色可读`);
  }

  /* 七、新增文字的几屏留图 */
  if (part(7)) {
    for (const [w, h] of [[390, 844], [1280, 720]]) {
      await size(w, h); await page.goto(site.url); await page.eval('localStorage.clear()'); await prefs({ motion: 'calm' }); await page.reload(); await hook(); await snap(`${w}x${h}-标题`);
      const told = X.interlude(); told.stats.memories.push({ act: 1, text: '推过一头搁浅的云鲸' }); told.stats.charters.push({ act: 1, kind: 'plain', ok: true });
      for (const [name, run] of [['航线', X.step(X.reward('normal'), { type: 'leaveReward' })], ['幕间', told], ['战斗奖励', X.reward('elite')], ['归航', X.over(true)], ['败局', X.fallen()], ['瞄准', X.crowd('lan')]]) {
        await show(run); await page.sleep(150);
        if (name === '瞄准') {
          const tip = 'document.querySelector("#tip").className === "show"', [x, y] = await page.eval('(() => { const r = document.querySelector(".hand .card").getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; })()');
          if (w > 1000) { await page.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 300 }); await page.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await page.wait(tip); }
          await click('.hand .card'); await page.sleep(600); assert.equal(await page.eval(tip), false, '选中后悬停提示不盖住说明栏');
        }
        if (['归航', '败局'].includes(name)) { await snap(`${w}x${h}-${name}-首屏`); await page.eval('(() => { const d = document.querySelector(".fights"); d.open = true; d.scrollIntoView({ block: "center" }); })()'); }
        await auditor(page)(`${w}×${h} ${name}`); await snap(`${w}x${h}-${name}`);
      }
      const ev = X.door('event'); await put(ev); await click('.option.leave'); await page.wait('document.querySelector("#toast.show")'); assert.ok((await page.eval('document.querySelector("#toast").textContent')).length > 6);
    }
    say('幕间、战斗简报、逐场战报、挥手告别：两种视口文字完整');
  }

  assert.deepEqual(page.requests.filter(u => !u.startsWith(site.url) && !/^(data:|about:)/.test(u)), [], '零站外请求');
  assert.deepEqual(page.errors, [], '零未处理异常');
  say('站外请求 0，页面异常 0（浏览器启动时已断开外网）');
} catch (e) {
  console.error('失败｜', e.stack.split('\n').filter(l => !l.includes('node:')).slice(0, 14).join('\n'), page.errors);
  await page.shot().then(b => writeFile(`${shots || '/tmp'}/fail8.png`, b), () => console.error('失败时的截图也没有取到'));
  process.exitCode = 1;
} finally { await page.close(); site.close(); }
