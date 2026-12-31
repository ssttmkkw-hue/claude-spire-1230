// 第 5 轮回归：表现时间线、三种动画模式、声音、拖拽、长按与纯键盘。全部用真实指针和按键，状态与规则回放对照。
// 用法：node tests/browser/round5.mjs [截图目录]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';
import { performer } from './perform.mjs';
import { act, newRun } from '../../src/core/run.js';
import { templateMap } from '../../src/core/map.js';
import { needsTarget } from '../../src/core/combat.js';
import { CARDS } from '../../src/data/cards.js';
import { ENEMIES } from '../../src/data/enemies.js';
import { POTIONS } from '../../src/data/potions.js';
import { validateRun } from '../../src/validate.js';
import { decide } from '../agent.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const only = process.env.ONLY?.split(',').map(Number), part = n => !only || only.includes(n);
const site = await serve(root), page = await launch(), click = s => page.click(s), perform = performer(page), report = [];
const load = () => page.eval('__run()');
const snap = async name => { if (shots) await writeFile(`${shots}/${name}.png`, await page.shot()); };
const rev = n => page.wait(`__run()?.rev === ${n}`);
const idle = () => page.wait('!window.__app.combat.playing');
const prefs = p => page.eval(`localStorage.setItem('fengji.prefs', '${JSON.stringify({ helped: true, ...p })}')`);
const peek = expr => page.eval(`(() => { const { app, combat, input } = window.__app; return ${expr}; })()`);
const hook = () => page.eval(`import('./src/ui/app.js').then(m => { window.__app = m; })`);
const reload = async () => { await page.reload(); await hook(); };
const put = async (run, p = null) => { assert.equal(validateRun(run), null, '测试局面本身要能通过存档校验'); if (p) await prefs(p); await page.eval(`__put(${JSON.stringify(run)})`); await reload(); await click('[data-do="continue"]'); await page.wait('!document.querySelector(".hand .deal")'); };
/** 没有残留：时间线清空，页面上没有替身、碎屑、飘字和遮片。 */
const clean = async name => {
  await page.wait('!window.__app.combat.playing && window.__app.combat.debris === 0 && !document.querySelector("#veil").className', 4000).catch(() => {});
  assert.deepEqual(await peek(`({ debris: combat.debris, left: [...document.querySelectorAll('.ghost, .mote, .float, .aura, .pellet, .arc, .lifted')].map(e => e.className.baseVal ?? e.className), veil: document.querySelector('#veil').className, busy: document.querySelector('#app').hasAttribute('aria-busy') })`), { debris: 0, left: [], veil: '', busy: false }, `${name} 有残留`);
};
/** 记下接下来出现的飘字与各角色部件的动画。 */
const watch = () => page.eval(`(() => { window.__say = []; window.__move = []; if (window.__spied) return; window.__spied = true;
  const { fx } = window.__app.combat, f = fx.float.bind(fx); fx.float = (tl, a, t, c, o) => { window.__say.push((a?.dataset.who === 'p' ? '我' : '敌') + t); return f(tl, a, t, c, o); };
  const go = Element.prototype.animate; Element.prototype.animate = function (k, o) { const a = this.closest?.('.actor'); if (a) window.__move.push([a.dataset.who, this.getAttribute('class') || '', JSON.stringify(k)]); return go.call(this, k, o); }; })()`);
const at = sel => page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
const mouse = (type, [x, y], extra = {}) => page.cmd('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...extra });
const drag = async (from, to, { release = true } = {}) => {
  const a = await at(from), b = typeof to === 'string' ? await at(to) : to;
  await mouse('mouseMoved', a); await mouse('mousePressed', a, { buttons: 1 });
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', [a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6], { buttons: 1 });
  if (release) await mouse('mouseReleased', b);
};
const touch = (type, pts) => page.cmd('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
const KEYS = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { const code = KEYS[k] || k.toUpperCase().charCodeAt(0), text = k === 'Enter' ? '\r' : k.length === 1 ? k : undefined; await page.cmd('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code: k.length === 1 ? (/\d/.test(k) ? `Digit${k}` : `Key${k.toUpperCase()}`) : k, windowsVirtualKeyCode: code, text }); await page.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }); } };
const focused = sel => page.eval(`!!document.activeElement?.matches(${JSON.stringify(sel)})`);
const seek = async (sel, k, max = 80) => { for (let i = 0; i < max; i++) { if (await focused(sel)) { assert.ok(await focused(':focus-visible'), `${sel} 有可见焦点环`); return; } await key(k); } throw new Error(`键盘走不到 ${sel}`); };

/* ---------- 局面 ---------- */
const door = (type, n, patch = {}, char = 'lan') => { const r = newRun({ seed: '8', char }); Object.assign(r, { act: n, phase: 'map', map: templateMap(n), events: [], gold: 300, ...patch }); const to = r.map.nodes.find(k => k.type === type); if (to.floor > 1) r.at = r.map.nodes.find(k => k.next.includes(to.id)).id; return act(r, { type: 'travel', node: to.id }).run; };
const duo = (n = 1, char = 'lan') => door('normal', n, { enc: { queue: [2], last: null, elites: [] } }, char);
const setHand = (run, ids) => { const c = run.combat; c.hand = ids.map(id => ({ uid: run.nextUid++, id: id.replace('+', ''), up: id.endsWith('+'), src: null })); return Object.fromEntries(c.hand.map(k => [k.id, k.uid])); };
/** 第 2.4 节的固定局面。陶偶现在攻 15，带 1 层虚弱后为 11，正好等于前一路攒下的 11 格挡。 */
const fixed = () => {
  const run = door('elite', 1, { enc: { queue: [], last: null, elites: ['mistbeak'] } }), c = run.combat, h = setHand(run, ['rainbowline', 'sailknot', 'sixshears', 'cloudparcel', 'shuttle']);
  Object.assign(c, { energy: 3, color: 1, draw: ['cloudparcel', 'sailknot', 'sailknot', 'masttip'].map(id => ({ uid: run.nextUid++, id, up: false, src: null })), discard: [] });
  c.n.receives = 1; run.relics = [{ id: 'gullledger' }]; run.stats.receives = 1; run.stats.received = { shuttle: 1 };
  Object.assign(c.enemies[0], { id: 'tideidol', hp: 54, maxHp: ENEMIES.tideidol.hp, move: 0, block: 0, str: 0, weak: 1 });
  return { run, h };
};
const playCard = async (run, uid, target = run.combat.enemies.find(e => e.hp > 0).uid) => { const a = { type: 'play', uid, target }, want = act(run, a); assert.ok(want.ok, want.error); await perform(run, a, 0); await rev(want.run.rev); assert.deepEqual(await load(), want.run); await idle(); return want.run; };

try {
  await page.size(1440, 900); await page.goto(site.url); await hook();
  assert.equal(await peek('app.audio.stats.state'), 'none', '首次操作前不建音频上下文');
  await click('[data-do="help"]'); await page.wait('window.__app.app.audio.stats.state === "running"'); await click('dialog [data-do="close"]');
  assert.equal(await peek('app.audio.stats.deck'), 'title/0');
  report.push('首次操作前无声，操作后标题曲开始');

  // 一、三种模式走同一段航程。两名角色各约 70 步，含战斗、奖励、选牌。
  if (part(1)) for (const char of ['lan', 'ling']) {
    const ends = [];
    for (const motion of ['std', 'fast', 'calm']) {
      await prefs({ motion, muted: motion === 'fast' });
      let run = newRun({ seed: '77', char, runId: 'same' });
      await put(run);
      for (let n = 0; n < 70 && !run.result; n++) {
        const a = decide(run), want = act(run, a);
        await perform(run, a, n); await rev(want.run.rev);
        // 每隔几步在回放途中直接接下一步，其余等播完。
        if (n % 3 || a.type === 'mail') await idle(); else if (want.run.combat && a.type === 'endTurn') { await page.sleep(120); await page.eval('window.__app.combat.skip()'); }
        run = await load();
        assert.deepEqual(run, want.run, `${char} ${motion} 第 ${n} 步 ${a.type}`);
      }
      await clean(`${char} ${motion}`);
      ends.push(JSON.stringify(run));
    }
    assert.equal(new Set(ends).size, 1, `${char} 三种模式结果一致`);
  }
  if (part(1)) report.push('标准、快速、减少动态：两名角色各 70 步，完整状态逐步一致');

  // 二、第 2.4 节两条打法，全程点按。
  if (part(2)) {
    const { run: base, h } = fixed(), foe = base.combat.enemies[0].uid;
    await put(base, { motion: 'std' });
    await click(`.hand .card[data-uid="${h.sixshears}"]`);
    assert.match(await page.eval('document.querySelector(".strip").textContent'), /明天 0 费回手（已减 1），新抽 4 张（不寄则 5）/); await snap('三路比较');
    assert.match(await page.eval('document.querySelector(".plan.now").textContent'), /失去 11/);
    await click('.strip [data-do="mail"]'); let run = act(base, { type: 'mail', uid: h.sixshears }).run; await rev(run.rev); await idle();
    for (const id of ['rainbowline', 'sailknot', 'shuttle']) run = await playCard(run, h[id]);
    assert.deepEqual([run.combat.player.block, run.combat.color, run.combat.enemies[0].hp], [11, 3, 47]);
    assert.match(await page.eval('document.querySelector(".strip").textContent'), /不会失血/);
    await page.sleep(400); await click('.end'); run = act(run, { type: 'endTurn' }).run; await rev(run.rev); await idle();
    assert.equal(run.hp, base.hp); assert.equal(run.combat.player.block, 0); assert.equal(run.combat.hand.length, 5);
    const shears = run.combat.hand.find(k => k.id === 'sixshears'); assert.equal(shears.discount, 1);
    run = await playCard(run, run.combat.hand.find(k => k.id === 'cloudparcel').uid, foe); await page.sleep(100);
    run = await playCard(run, shears.uid, foe);
    assert.deepEqual([run.combat.energy, run.combat.color, run.combat.enemies[0].hp], [1, 0, 12], '霞团 13，帆剪 7 + 5 × 3 = 22');
    await put(base); let hard = await playCard(base, h.cloudparcel); hard = await playCard(hard, h.shuttle);
    assert.equal(hard.combat.enemies[0].hp, 32); assert.match(await page.eval('document.querySelector(".strip").textContent'), /失去 11/);
    await page.sleep(400); await click('.end'); hard = act(hard, { type: 'endTurn' }).run; await rev(hard.rev); assert.equal(hard.hp, base.hp - 11); await idle();
    report.push(`第 2.4 节两条打法：先寄信防守不失血，抢攻失去 11；前一路终局敌人余 ${run.combat.enemies[0].hp}`);
  }

  // 三、反馈逐条核对：多段、破盾、毒杀、防守、蓄势、回合开始的全部触发。
  const endOn = async (run, name) => { await put(run, { motion: 'std' }); await watch(); await page.sleep(400); await click('.end'); const want = act(run, { type: 'endTurn' }).run; await rev(want.rev); await idle(); assert.deepEqual(await load(), want, name); return { say: await page.eval('window.__say'), move: await page.eval('window.__move'), want }; };
  if (part(3)) {
    const r = duo(), [a, b] = r.combat.enemies; Object.assign(r.combat.player, { block: 12 });
    Object.assign(a, { id: 'tideidol', hp: ENEMIES.tideidol.hp, maxHp: ENEMIES.tideidol.hp, move: 2 }); Object.assign(b, { hp: 4, block: 20, poison: 4, move: 1 });
    const { say, move } = await endOn(r, '多段与毒杀');
    const got = say.filter(t => /我(挡下|破盾|−|3 段)/.test(t));
    assert.deepEqual(got, ['我挡下 9', '我破盾 3', '我−6', '我−9', '我3 段共 15']);
    assert.ok(say.includes('敌中毒 −4')); assert.ok(!move.some(([w, c]) => w === String(b.uid) && /a-(arm|head)/.test(c)), '毒杀的敌人没有出手动作');
    assert.ok(move.some(([w, c]) => w === String(a.uid) && c === 'a-arm'), '陶偶挥臂');
    for (const [id, m, word] of [['windbun', 1, '格挡 +5'], ['mistbeak', 2, '蓄势'], ['foldfinch', 2, null]]) {
      const q = door('normal', 1, { enc: { queue: [0], last: null, elites: [] } }), e = q.combat.enemies[0]; Object.assign(e, { id, move: m, hp: ENEMIES[id].hp, maxHp: ENEMIES[id].hp });
      const { say: s, move: mv } = await endOn(q, id);
      if (word) assert.ok(s.some(t => t.includes(word)), id); else assert.ok(s.includes('我虚弱 +1'));
      assert.ok(!mv.some(([w, c, k]) => w === String(e.uid) && c === 'fig' && /translate\(-[2-9]\dpx/.test(k)), `${id} 不做冲刺`);
    }
    const g = duo(); Object.assign(g.combat, { turn: 25, powers: [{ uid: g.nextUid++, id: 'longday', up: false, turnUses: 0 }], envelope: { uid: g.nextUid++, id: 'shuttle', up: false, src: null } });
    g.combat.n.receives = 1; g.combat.t.mailed = true; g.combat.player.poison = 3; g.stats.receives = 1; g.stats.received = { shuttle: 1 }; g.relics = [{ id: 'weathervane' }];
    const { say: s } = await endOn(g, '回合开始');
    for (const t of ['我逆风 −2', '我中毒 −3', '我收到来信 减 1 费', '我“长昼巡航”', '我格挡 +3']) assert.ok(s.includes(t), `${t}：${s}`);
    assert.ok(s.indexOf('我逆风 −2') < s.indexOf('我中毒 −3') && s.indexOf('我中毒 −3') < s.indexOf('我收到来信 减 1 费'));
    const f = duo(1, 'ling'); f.combat.buds = 5; const { say: fs, want } = await endOn(f, '自动开花');
    assert.ok(fs.includes('我回合末开花')); assert.equal(await page.eval('document.querySelector(".hero").dataset.buds'), String(want.combat.buds));
    report.push('多段逐段分列格挡与失血、毒杀不出手、防守与蓄势不冲刺，逆风、中毒、收信、能力、遗物与开花均有反馈');
  }

  // 四、三名首领：公开的行动先兑现，再变招，配乐加层。
  if (part(4)) for (const n of [1, 2, 3]) {
    const r = door('boss', n), e = r.combat.enemies[0]; e.pending = true; e.hp = Math.floor(e.maxHp / 2) - 2;
    await put(r, { motion: 'std' }); assert.equal(await peek('app.audio.stats.deck'), `boss/${n}`); assert.equal(await peek('app.audio.stats.high'), false);
    await watch(); await page.sleep(400); await click('.end'); await rev(r.rev + 1);
    await page.wait('document.querySelector(".foe.phase2")'); await snap(`首领变招-${n}`); await idle();
    const m = await page.eval('window.__move'), arm = m.findIndex(([w, c]) => w === String(e.uid) && c === 'a-arm'), p2 = m.findIndex(([, c]) => c === 'p2');
    assert.ok(p2 > 0 && (arm < 0 || arm < p2), '先做完公开的行动'); assert.equal(await peek('app.audio.stats.high'), true); await clean(`首领 ${n}`);
  }
  if (part(4)) report.push('三名首领：兑现公开意图后各自变招，配乐加入第二阶段声部');

  // 五、连续十次的稳定性。
  if (part(5)) {
    const r = duo();
    let run = r;
    await put(run, { motion: 'std' });
    for (let i = 0; i < 10; i++) {
      if (run.hp < 30) { run = { ...duo(), rev: run.rev + 50 }; await put(run); }
      await page.sleep(380);
      const p = await at('.end'), before = run.combat.turn;
      for (let k = 0; k < 5; k++) { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
      await page.sleep(80); run = await load();
      assert.equal(run.combat.turn, before + 1, `第 ${i + 1} 次连点只推进一回合`);
      if (i % 3 === 0) { await reload(); await click('[data-do="continue"]'); assert.deepEqual(await load(), run, '动画中刷新'); } else await page.eval('window.__app.combat.skip()');
      await page.wait('!document.querySelector(".hand .deal")');
    }
    await clean('连点');
    // 动画中刷新、动画中快进、切后台，各十次。
    for (const [name, cut] of [
      ['刷新', async () => { await reload(); await click('[data-do="continue"]'); await page.wait('!document.querySelector(".hand .deal")'); }],
      ['快进', async () => { const p = await at('.stage'); await mouse('mousePressed', p); await mouse('mouseReleased', p); }],
      ['切后台', async () => { await page.eval(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`); assert.equal(await peek('combat.debris'), 0); assert.equal(await peek('app.audio.stats.timer'), false); await page.eval(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))`); }],
    ]) for (let i = 0; i < 10; i++) {
      const q = duo(1 + (i % 3)); await put(q); await page.sleep(400); await click('.end'); await page.sleep(60 + i * 90);
      const want = act(q, { type: 'endTurn' }).run;
      await cut(); await page.wait('!window.__app.combat.playing'); assert.deepEqual(await load(), want, `${name}第 ${i + 1} 次`);
      await clean(`${name} ${i + 1}`);
      assert.equal(await page.eval('document.querySelectorAll(".hand .card").length'), want.combat.hand.length); assert.equal(await page.eval('document.querySelector(".hero .hpbar span").textContent'), `${want.hp}/${want.maxHp}`);
      assert.ok(await peek('app.audio.stats.decks') <= 2);
    }
    for (let i = 0; i < 10; i++) { await click('.mute'); await page.wait('window.__app.app.audio.stats.state === "suspended"', 1000); assert.equal(await peek('app.audio.stats.on'), false); await click('.mute'); await page.wait('window.__app.app.audio.stats.state === "running"', 1000); }
    await page.sleep(900); assert.equal(await peek('app.audio.stats.decks'), 1); assert.ok(await peek('app.audio.stats.voices <= 24 && app.audio.stats.peak <= 24')); await page.wait('window.__app.app.audio.stats.state === "running"');
    report.push('连点结束、动画中刷新、快进、切后台、静音开关各 10 次：无重复推进、无残留、无叠播');
  }

  // 六、鼠标拖拽。
  if (part(6)) {
    const r = duo(), h = setHand(r, ['shuttle', 'sailknot', 'twinkites', 'masttip']), [, b] = r.combat.enemies, c = id => `.hand .card[data-uid="${h[id]}"]`;
    await put(r, { motion: 'std' });
    for (let i = 0; i < 10; i++) { await drag(c('shuttle'), i % 2 ? '.right .piles' : '.hero .fig'); assert.deepEqual(await load(), r, '无效区域不出牌'); assert.equal(await peek('combat.sel'), null); }
    await drag(c('shuttle'), `.foe[data-who="${b.uid}"] .fig svg`, { release: false }); await page.sleep(150); await snap('拖拽瞄准');
    await key('Escape'); await mouse('mouseReleased', await at(`.foe[data-who="${b.uid}"] .fig svg`)); await page.sleep(120); assert.deepEqual(await load(), r, '退出键取消拖拽');
    await clean('取消拖拽');
    await drag(c('shuttle'), `.foe[data-who="${b.uid}"] .fig svg`); let run = act(r, { type: 'play', uid: h.shuttle, target: b.uid }).run; await rev(run.rev); assert.deepEqual(await load(), run); await idle();
    await drag(c('sailknot'), '.stage .hero .fig'); run = act(run, { type: 'play', uid: h.sailknot }).run; await rev(run.rev); assert.deepEqual(await load(), run); await idle();
    await drag(c('masttip'), '.mailbox'); run = act(run, { type: 'mail', uid: h.masttip }).run; await rev(run.rev); assert.deepEqual(await load(), run); await idle();
    await click(c('twinkites')); const p = await at('.stage'); await mouse('mousePressed', p, { button: 'right' }); await mouse('mouseReleased', p, { button: 'right' }); await page.wait('!window.__app.combat.sel');
    await mouse('mouseMoved', await at('.hand .card')); await page.wait('document.querySelector("#tip").className === "show" || true'); await mouse('mouseMoved', await at('.relic')); await page.wait('document.querySelector("#tip.show")'); assert.match(await page.eval('document.querySelector("#tip").textContent'), /绒尾风标/); await snap('悬停说明');
    report.push('拖到敌人、施放区与信封都能出牌，无效区域 10 次、退出键与右键均取消且不扣费，悬停有说明');
  }

  // 七、触屏：长按、滑动、触摸取消、旋转，强制续选，满槽取消。
  await page.size(390, 844, true);
  if (part(7)) {
    const r = duo(); while (r.combat.hand.length < 9) r.combat.hand.push({ uid: r.nextUid++, id: 'sailknot', up: false, src: null });
    await put(r, { motion: 'std' });
    const still = async name => { assert.deepEqual(await load(), r, name); };
    for (let i = 0; i < 10; i++) {
      const [x, y] = await at('.hand .card:nth-child(3)');
      await touch('touchStart', [[x, y]]); await page.sleep(100); for (let k = 1; k <= 6; k++) await touch('touchMove', [[x - k * (i % 2 ? 14 : 3), y]]); await page.sleep(320); await touch('touchEnd', []);
      assert.ok(await page.eval('!document.querySelector("dialog[open]")'), '滑动取消长按'); await still('横滑不出牌');
      await page.eval('document.querySelector(".hand").scrollLeft = 0'); await page.sleep(60);
    }
    for (let i = 0; i < 10; i++) { const p = await at('.hand .card:nth-child(2)'); await touch('touchStart', [p]); await page.sleep(40); await touch('touchCancel', []); await page.sleep(30); await still('触摸取消不出牌'); assert.equal(await peek('combat.sel'), null); }
    for (let i = 0; i < 3; i++) {
      const p = await at('.hand .card:nth-child(2)'); await touch('touchStart', [p]); await page.sleep(520); assert.ok(await page.eval('document.querySelector("dialog[open]")?.textContent.includes("升级后")'), '长按看详情'); if (!i) await snap('长按详情'); await touch('touchEnd', []); await page.sleep(120);
      assert.ok(await page.eval('!!document.querySelector("dialog[open]")'), '松手不会关掉'); assert.equal(await peek('combat.sel'), null, '长按不选牌'); await page.sleep(380); await click('dialog [data-do="close"]'); await still('长按不出牌');
    }
    const f = await at('.foe .fig svg'); await touch('touchStart', [f]); await page.sleep(500); await touch('touchEnd', []); assert.ok(await page.eval('document.querySelector("dialog[open]")?.textContent.includes("行动循环")')); await page.sleep(400); await click('dialog [data-do="close"]');
    const p = await at('.hand .card:nth-child(2)'); await touch('touchStart', [p]); await page.size(844, 390, true); await page.sleep(500); await touch('touchEnd', []); assert.ok(await page.eval('!document.querySelector("dialog[open]")'), '旋转取消长按'); await still('旋转'); await page.size(390, 844, true);
    // 双目标比较：选中后两个敌人头上都有预计结果。
    await click('.hand .card.t-attack'); assert.equal(await page.eval('document.querySelectorAll(".foe .guess").length'), 2); assert.equal(await page.eval('document.querySelectorAll(".aim.plan small").length'), 2); await snap('竖屏双目标比较'); await click('.strip [data-do="cancel"]');
    const v = duo(1, 'ling'), hv = setHand(v, ['airing', 'reedcape', 'reedcape']); await put(v);
    await click(`.hand .card[data-uid="${hv.airing}"]`); await click('.strip [data-do="confirm"]'); await rev(v.rev + 1); const held = await load(); assert.ok(held.combat.pending);
    for (let i = 0; i < 10; i++) { await key('Escape'); assert.deepEqual(await load(), held); assert.ok(await page.eval('document.querySelector(".strip").textContent.includes("温棚换气")')); }
    const s = door('shop', 1, { potions: ['honeydew', 'silverfizz'] }); await put(s);
    for (let i = 0; i < 10; i++) { await click('[data-do="buyPotion"][data-index="0"]'); await page.wait('document.querySelector("dialog[open]")'); if (i % 2) await key('Escape'); else await click('dialog [data-do="close"]'); await page.wait('!document.querySelector("dialog[open]")'); assert.deepEqual(await load(), s); }
    report.push('触屏：横滑、触摸取消各 10 次不出牌，长按看详情，旋转取消，强制续选按退出键 10 次、满槽取消 10 次均不变');
  }

  // 八、只用触屏、只用键盘，各打完一场双敌战并完成一次交易。
  const battleBy = async (move, char) => {
    let run = duo(1, char), n = 0; await put(run, { motion: 'fast' });
    while (run.phase === 'combat') { const a = decide(run), want = act(run, a).run; await move(run, a, n++); await rev(want.rev); run = await load(); assert.deepEqual(run, want); await page.wait('!window.__app.combat.playing'); await page.wait('!document.querySelector(".hand .deal")'); }
    assert.equal(run.phase, 'reward'); return n;
  };
  const shop = () => door('shop', 1);
  if (part(8)) { const n = await battleBy(perform, 'ling'); const s = shop(); await put(s); await click('[data-do="buyCard"][data-index="0"]'); const want = act(s, { type: 'buyCard', index: 0 }).run; await rev(want.rev); assert.deepEqual(await load(), want); await clean('触屏'); report.push(`只用单指：双敌战 ${n} 步取胜，商店买牌成交`); }
  await page.size(1280, 720);
  if (part(8)) {
    const digit = (run, uid) => { const list = run.combat.pending?.hand ?? run.combat.hand; return String((list.findIndex(k => k.uid === uid) + 1) % 10); };
    const byKey = async (run, a) => {
      if (a.type === 'endTurn') { await page.sleep(380); await key('e'); return; }
      if (a.type === 'potion') { await seek(`.slot[data-slot="${a.slot}"]`, 'Tab'); await key('Enter'); if (POTIONS[run.potions[a.slot]].target) { await seek(`.foe .fig[data-uid="${a.target}"]`, 'Tab'); } else await seek('.strip [data-do="confirm"]', 'Tab'); await key('Enter'); return; }
      await key(digit(run, a.uid)); await page.wait('window.__app.combat.sel');
      if (a.type === 'mail') { await key('m'); return; }
      if (a.type === 'play' && needsTarget(CARDS[run.combat.hand.find(k => k.uid === a.uid).id])) await seek(`.foe .fig[data-uid="${a.target}"]`, 'ArrowRight', 4); else assert.ok(await focused('.strip [data-do="confirm"]'), '焦点落在确认键');
      await key('Enter');
    };
    const n = await battleBy(byKey, 'lan');
    assert.ok(await page.eval('document.activeElement !== document.body'), '战斗结束后焦点有落点'); await snap('键盘焦点');
    const s = shop(); await put(s); await key('ArrowDown'); await seek('[data-do="removeCard"]', 'Tab'); await key('Enter'); await page.wait('document.querySelector("dialog[open]")');
    assert.ok(await focused('dialog .card'), '弹层打开后焦点在第一张牌'); await key('ArrowRight', 2); await key('Enter'); const uid = await page.eval('Number(document.querySelector("dialog .card.picked").dataset.uid)'); await seek('dialog [data-do="sheetConfirm"]', 'ArrowDown', 12); await key('Enter');
    const want = act(s, { type: 'removeCard', uid }).run; await rev(want.rev); assert.deepEqual(await load(), want); assert.ok(await page.eval('document.activeElement !== document.body'), '成交后焦点恢复'); await clean('键盘');
    report.push(`只用键盘：双敌战 ${n} 步取胜，商店删牌成交，焦点全程可见`);
  }

  // 十、按住按钮时动画收尾、按钮被重画，松手仍算点到；松在别处不算。
  if (part(10)) {
    await page.size(1280, 720);
    for (const away of [false, true]) {
      const run = duo(), h = setHand(run, ['shuttle', 'sailknot', 'shuttle']); await put(run, { motion: 'std' }); await click(`.hand .card[data-uid="${h.sailknot}"]`); await click('.strip [data-do="confirm"]');
      const next = act(run, { type: 'play', uid: h.sailknot, target: run.combat.enemies[0].uid }).run; await rev(next.rev);
      const p = await at('.end'); await page.eval('window.__end = document.querySelector(".end")'); await mouse('mousePressed', p, { buttons: 1 }); await page.wait('!window.__app.combat.playing');
      // 第 8 轮起出牌不再重建这个按钮。这里手动换掉节点，继续核对按钮真被重画时的兜底。
      assert.equal(await page.eval('window.__end.isConnected'), true, '动画收尾不重建结束回合'); await page.eval('window.__end.replaceWith(window.__end.cloneNode(true))');
      await mouse('mouseReleased', away ? [p[0], 200] : p); await page.sleep(300); await idle();
      assert.deepEqual(await load(), away ? next : act(next, { type: 'endTurn' }).run, away ? '松在别处不结束回合' : '结束回合恰好一次');
    }
    report.push('按住结束回合时按钮被重画：松手仍结束一次，松在别处不触发');
  }

  // 十一、手指按着一张牌时手牌挪位，松手选中的仍是按下的那张。
  if (part(11)) {
    await page.size(390, 844, true); const run = duo(); setHand(run, ['shuttle', 'sailknot', 'shuttle']); await put(run); await page.sleep(500);
    const uid = await page.eval('Number(document.querySelector(".hand .card:nth-child(2)").dataset.uid)'), p = await at('.hand .card:nth-child(2)');
    for (const dx of [-64, 64, -127]) {
      await page.cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1] }] });
      await page.eval(`document.querySelectorAll('.hand .card').forEach(e => { e.style.translate = '${dx}px'; })`);
      await page.cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.sleep(150);
      assert.equal(await peek('combat.sel?.uid'), uid, `挪位 ${dx}：选中按下的那张`);
      await page.eval(`document.querySelectorAll('.hand .card').forEach(e => { e.style.translate = ''; })`); await click('.strip [data-do="cancel"]'); await page.sleep(300);
    }
    assert.deepEqual(await load(), JSON.parse(JSON.stringify(run))); report.push('触屏按住时手牌挪位：松手选中按下的那张，局面不变');
  }

  // 九、声音设置与配乐场景。
  if (part(9)) {
    await put(door('elite', 2)); assert.equal(await peek('app.audio.stats.deck'), 'elite/2');
    await click('[data-do="menu"]'); await click('dialog [data-do="settings"]'); await snap('声音与动画设置');
    await seek('dialog [data-vol="music"]', 'Tab'); await key('ArrowLeft', 4); await click('dialog [data-motion="fast"]'); await click('dialog [data-do="close"]'); await reload();
    const p = await peek('app.prefs'); assert.equal(p.music, 0.4); assert.equal(p.sfx, 0.8); assert.equal(p.motion, 'fast');
    for (const [n, hp, deck] of [[3, 76, 'win/0'], [1, 1, 'lose/0']]) {
      const w = door('boss', n), hw = setHand(w, ['shuttle', 'sailknot']); w.hp = hp; w.combat.enemies[0].hp = hp === 1 ? 118 : 1; await put(w); await page.sleep(400);
      if (hp === 1) await click('.end'); else { await click(`.hand .card[data-uid="${hw.shuttle}"]`); await click('.strip [data-do="confirm"]'); }
      await page.wait('document.querySelector(".over")'); assert.equal(await peek('app.audio.stats.deck'), deck); await snap(deck.slice(0, 3)); await clean(deck);
    }
    // 不支持音频时照常游玩。
    await page.cmd('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined;' });
    const q = duo(), h = setHand(q, ['shuttle', 'sailknot']); await put(q); await playCard(q, h.sailknot); assert.equal(await peek('app.audio.stats.failed'), true);
    report.push('配乐随场景切换，音量与动画设置刷新后仍在，没有音频接口时可以继续玩');
  }
  assert.deepEqual(page.requests.filter(u => !u.startsWith(site.url) && !u.startsWith('data:') && u !== 'about:blank'), [], '零站外请求');
  assert.deepEqual(page.errors, [], '零未处理异常');
  report.push('站外请求 0，页面异常 0');
  console.log(report.map(r => `通过｜${r}`).join('\n'));
} catch (e) {
  console.log(report.map(r => `通过｜${r}`).join('\n'));
  console.error('失败｜', e.stack.split('\n').filter(l => !l.includes('node:')).slice(0, 14).join('\n'), page.errors);
  await page.shot().then(b => writeFile(`${shots || '/tmp'}/fail5.png`, b), () => console.error('失败时的截图也没有取到'));
  process.exitCode = 1;
} finally { await page.close(); site.close(); }
