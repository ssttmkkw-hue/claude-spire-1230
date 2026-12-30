// 浏览器回归：全部操作通过真实坐标点按完成，状态从存档读取，并与纯规则回放对照。
// 用法：node tests/browser/run.mjs [截图目录]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';
import { act, newRun } from '../../src/core/run.js';
import { buildMap } from '../../src/core/map.js';
import { CARDS } from '../../src/data/cards.js';
import { EVENTS } from '../../src/data/events.js';
import { POTIONS } from '../../src/data/potions.js';
import { needsTarget } from '../../src/core/combat.js';
import { decide } from '../agent.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const site = await serve(root), page = await launch();
const load = () => page.eval('JSON.parse(localStorage.getItem("fengji.run"))?.run ?? null');
const snap = async name => { if (shots) { await page.sleep(350); await writeFile(`${shots}/${name}.png`, await page.shot()); } };
const idle = () => page.wait('document.querySelector("#app").getAttribute("aria-busy") !== "true"');
const click = s => page.click(s);
const seen = new Set();

/** 页面不横向溢出，关键按钮不出屏、触控热区不小于 44。 */
async function audit(name) {
  const bad = await page.eval(`(() => { const out = [], W = innerWidth, H = innerHeight;
    if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H + 1) out.push('整页溢出');
    const box = document.querySelector('dialog[open]') || document.querySelector('#app');
    for (const el of box.querySelectorAll('.btn, .tool, .slot, .mailbox, .piles button, .foe .fig, .pick, .option, .bars, .intent')) {
      const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      const label = el.className + ' ' + el.textContent.trim().slice(0, 12);
      if (r.left < -1 || r.right > W + 1) out.push('横向出屏 ' + label);
      if (!el.closest('.body, .content, .scroller, .ticket') && (r.top < -1 || r.bottom > H + 1)) out.push('纵向出屏 ' + label);
      if (el.matches('button:not(.foe .fig):not(.intent)') && (r.height < 43.5 || r.width < 40)) out.push('热区过小 ' + label + ' ' + r.width.toFixed() + '×' + r.height.toFixed());
    }
    const v = document.querySelector('.strip .info'); if (v && v.scrollWidth > v.clientWidth + 1) out.push('说明溢出');
    // 双方的血条、状态签和意图互不重叠，也不被侧栏裁掉。
    const stage = document.querySelector('.stage')?.getBoundingClientRect();
    if (stage && !document.querySelector('dialog[open]')) {
      const parts = [...document.querySelectorAll('.actor:not(.gone)')].map(a => [...a.querySelectorAll('.intent, .hpbar, .shield:not(.none), .chip')].map(x => [x, x.getBoundingClientRect()]));
      parts.flat().forEach(([x, r]) => { if (r.left < stage.left - 1 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1 || r.top < stage.top - 1) out.push('舞台裁切 ' + x.className + ' ' + x.textContent.trim()); });
      parts.forEach((p, i) => parts.slice(i + 1).flat().forEach(([y, b]) => p.forEach(([x, r]) => { if (r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1) out.push('舞台重叠 ' + x.textContent.trim() + ' / ' + y.textContent.trim()); })));
    }
    for (const t of box.querySelectorAll('.card .ctext')) { const m = t.closest('.card').querySelector('.cmeta'), c = m.offsetParent ? m.getBoundingClientRect() : { top: t.closest('.card').getBoundingClientRect().bottom - 4 }; const r = document.createRange(); r.selectNodeContents(t); if (r.getBoundingClientRect().bottom > c.top + 6 && Math.abs(new DOMMatrix(getComputedStyle(t.closest('.card')).transform).b) < .001) out.push('牌文溢出 ' + t.textContent); }
    return [...new Set(out)]; })()`);
  assert.deepEqual(bad, [], `${name} 布局问题`);
}

/** 把规则动作翻译成界面点按。 */
async function perform(run, a, i) {
  const pick = async uid => { await click(`dialog [data-uid="${uid}"]`); await click('dialog [data-do="sheetConfirm"]'); };
  switch (a.type) {
    case 'travel': await click(`[data-node="${a.node}"]`); await click('.mapinfo [data-do="travel"]'); break;
    case 'play': {
      await click(`.hand .card[data-uid="${a.uid}"]`);
      const card = run.combat.hand.find(c => c.uid === a.uid);
      await click(needsTarget(CARDS[card.id]) && i % 2 ? `.foe[data-who="${a.target}"] .fig` : '.strip [data-do="confirm"]');
      break;
    }
    case 'mail': await click(`.hand .card[data-uid="${a.uid}"]`); await click(i % 2 ? '.strip [data-do="mail"]' : '.mailbox'); break;
    case 'endTurn': await page.sleep(360); await click('.end'); break;
    case 'potion': await click(`.top .slot[data-slot="${a.slot}"]`); await click(POTIONS[run.potions[a.slot]].target ? '.foe .fig' : '.strip [data-do="confirm"]'); break;
    case 'takeCard': case 'takeRelic': case 'buyCard': case 'buyRelic': case 'buyPotion': await click(`[data-do="${a.type}"][data-index="${a.index}"]`); break;
    case 'removeCard': case 'forge': await click(`[data-do="${a.type}"]`); await pick(a.uid); break;
    case 'event': {
      await click(`[data-option="${a.option}"]`);
      if (EVENTS[run.event.id].options.find(o => o.id === a.option).pick === 'transformBasic') await pick(a.uid);
      break;
    }
    case 'leaveReward': await click('[data-do="leaveReward"]'); if (await page.eval('!!document.querySelector("dialog[open]")')) await click('dialog [data-do="sheetConfirm"]'); break;
    default: await click(`#app [data-do="${a.type}"]`);
  }
}

async function start(seed) {
  await page.goto(site.url);
  await page.eval('localStorage.clear()');
  await page.reload();
  await click('[data-do="select"]');
  await page.eval(`document.querySelector('#seed').value = ${JSON.stringify(seed)}`);
  await click('[data-do="begin"]');
  await page.wait('document.querySelector(".mapscreen")');
  const run = await load();
  assert.deepEqual(run, newRun({ seed, runId: run.runId }), '新局与规则一致');
  return run;
}

async function drive(run, { label, choose = decide, until = () => false, calmAfter = Infinity }) {
  let n = 0;
  while (!run.result && !until(run)) {
    const a = choose(run), want = act(run, a);
    assert.ok(want.ok, `${a.type} ${want.error}`);
    if (run.phase !== 'combat' || run.combat.turn === 2) {
      const key = `${label}-${run.act}-${run.phase}${run.event?.id ? `-${run.event.id}` : ''}${run.path.at(-1)?.type === 'boss' ? '-boss' : ''}`;
      if (!seen.has(key)) { seen.add(key); await idle(); await audit(key); await snap(key); }
    }
    await perform(run, a, n);
    await page.wait(`JSON.parse(localStorage.getItem('fengji.run')).run.rev === ${want.run.rev}`);
    run = await load();
    assert.deepEqual(run, want.run, `第 ${n} 步 ${a.type} 后界面状态与规则一致`);
    await idle();
    if (++n === calmAfter) { await page.eval(`localStorage.setItem('fengji.prefs', '{"calm":true,"helped":true}')`); await page.reload(); await click('[data-do="continue"]'); assert.deepEqual(await load(), run, '刷新继续不改变状态'); }
  }
  return { run, n };
}

const report = [];
try {
  // 一、桌面鼠标：从空存档走完三幕胜局，途中刷新续玩。
  await page.size(1440, 900);
  const seed = process.env.WIN_SEED || '1010';
  const win = await drive(await start(seed), { label: 'desk', calmAfter: 90 });
  assert.equal(win.run.result, 'win');
  await page.wait('document.querySelector(".over.win")');
  await audit('desk-over'); await snap('desk-over');
  await page.reload();
  assert.ok(await page.eval('!document.body.textContent.includes("继续航程")'), '终局后不能再继续');
  report.push(`桌面三幕胜局：种子 ${seed}，${win.n} 步，生命 ${win.run.hp}/${win.run.maxHp}`);

  // 二、竖屏触屏：只结束回合直到失败，再用同一种子重开并打一场。
  await page.size(390, 844, true);
  let run = await start('5');
  const lose = await drive(run, { label: 'lose', choose: r => (r.phase === 'combat' ? { type: 'endTurn' } : decide(r)) });
  assert.equal(lose.run.result, 'lose');
  await page.wait('document.querySelector(".over.lose")');
  await audit('phone-over'); await snap('phone-over');
  await click('[data-do="retry"]');
  await page.wait('document.querySelector(".mapscreen")');
  run = await load();
  assert.equal(run.seed, '5'); assert.equal(run.hp, 76); assert.equal(run.result, null);
  report.push(`竖屏失败后同种重开：种子 5，第 ${lose.run.floor} 层失败，来源 ${lose.run.stats.lastHit.source}`);
  const phone = await drive(run, { label: 'phone', until: r => r.act > 1 });
  assert.equal(phone.run.act, 2);
  report.push(`竖屏触屏走完第一幕：${phone.n} 步`);

  // 三、连点与刷新。
  run = (await drive(await start('8'), { label: 'x', until: r => r.phase === 'combat' })).run;
  await page.sleep(400);
  const p = await page.eval('(() => { const r = document.querySelector(".end").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (let i = 0; i < 6; i++) { await page.cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1] }] }); await page.cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await page.sleep(200);
  assert.equal((await load()).combat.turn, 2, '连点结束回合只推进一次');
  await page.reload();
  await click('[data-do="continue"]');
  assert.deepEqual((await load()).combat.turn, 2);
  await page.sleep(400);
  const uid = (await load()).combat.hand[0].uid;
  await click(`.hand .card[data-uid="${uid}"]`); await click('.strip [data-do="cancel"]');
  assert.equal((await load()).rev, 2, '取消选牌不付费');
  report.push('连点结束回合、动画中刷新、取消选牌：通过');

  // 药水满槽替换、取消交易、买风瓶、丢弃：边界局面直接写入，操作仍走界面。
  const put = async r => { await page.eval(`localStorage.setItem('fengji.run', ${JSON.stringify(JSON.stringify({ v: 1, meta: {}, run: r }))})`); await page.reload(); await click('[data-do="continue"]'); };
  const enter = (type, act_, floor) => { const r = newRun({ seed: '8' }); r.act = act_; r.map = buildMap(act_); const to = r.map.nodes.find(n => n.type === type && (!floor || n.floor === floor)); r.at = r.map.nodes.find(n => n.next.includes(to.id)).id; r.gold = 200; r.potions = ['honeydew', 'silverfizz']; return act(r, { type: 'travel', node: to.id }).run; };
  run = enter('shop', 1);
  await put(run);
  await click('[data-do="buyPotion"][data-index="0"]'); await audit('满槽替换');
  await click('dialog [data-do="close"]');
  assert.deepEqual(await load(), run, '取消替换不扣钱、不丢药');
  await click('[data-do="buyPotion"][data-index="0"]'); await click('dialog [data-do="pickSlot"][data-slot="1"]');
  let now = await load();
  assert.equal(now.gold, 162); assert.deepEqual(now.potions, ['honeydew', run.shop.potions[0].id]);
  await click('.top .slot[data-slot="0"]'); await click('dialog [data-do="dropPotion"]'); await click('dialog [data-do="sheetConfirm"]');
  assert.deepEqual((await load()).potions, [null, run.shop.potions[0].id]);
  run = enter('event', 1);
  await put(run);
  await click('[data-option="bottle"]'); await click('dialog [data-do="close"]');
  assert.deepEqual(await load(), run, '取消买风瓶不扣钱');
  await click('[data-option="bottle"]'); await click('dialog [data-do="pickPotion"][data-index="2"]'); await click('dialog [data-do="pickSlot"][data-slot="0"]');
  now = await load();
  assert.equal(now.gold, 165); assert.equal(now.potions[0], run.event.roll.potions[2]);
  await put(run); await click('[data-do="leaveEvent"]');
  assert.equal((await load()).gold, 200); assert.equal((await load()).phase, 'map');
  report.push('满槽替换、取消交易、丢弃药水、买风瓶与无损离开：通过');

  // 四、损坏存档给出提示，且可以重新出发。
  await page.eval(`localStorage.setItem('fengji.run', '{"v":1,"run":{"v":1}}')`);
  await page.reload();
  assert.ok(await page.eval('document.body.textContent.includes("读不出来")'));
  await snap('phone-broken');

  // 五、各视口布局。
  for (const [w, h, touch] of [[1440, 900], [1280, 720], [360, 800, true], [390, 844, true], [844, 390, true], [740, 360, true]]) {
    await page.size(w, h, touch);
    const name = `${w}x${h}`;
    await start('1000');
    await page.goto(site.url); await audit(`${name}-标题`); await snap(`${name}-title`);
    await click('[data-do="select"]'); await audit(`${name}-选角`); await snap(`${name}-select`);
    await page.eval(`document.querySelector('#seed').value = '1000'`);
    await click('[data-do="begin"]'); await click('dialog [data-do="sheetConfirm"]');
    await page.wait('document.querySelector(".mapscreen")'); await audit(`${name}-航线`); await snap(`${name}-map`);
    run = await load();
    // 直接写入边界局面：双敌、10 张手牌、多状态、满药水。
    run = act(run, { type: 'travel', node: '1-1-m' }).run;
    const c = run.combat;
    c.enemies.push({ ...structuredClone(c.enemies[0]), uid: run.nextUid++, id: 'tideidol', hp: 68, maxHp: 68, move: 2, str: 2, vuln: 2, weak: 1, block: 12, poison: 5 });
    while (c.hand.length < 10) c.hand.push({ uid: run.nextUid++, id: ['sevenwindow', 'sixshears', 'longday', 'kitedock', 'bluesail'][c.hand.length % 5], up: c.hand.length % 2 === 0, src: null });
    Object.assign(c.player, { str: 3, dex: 2, weak: 2, vuln: 1, poison: 3, block: 14 });
    Object.assign(c, { energy: 4, color: 5 });
    run.potions = ['emberwash', 'silverfizz'];
    await page.eval(`localStorage.setItem('fengji.run', ${JSON.stringify(JSON.stringify({ v: 1, meta: {}, run }))})`);
    await page.reload(); await click('[data-do="continue"]'); await page.sleep(700);
    await audit(`${name}-双敌满手`); await snap(`${name}-crowd`);
    const target = c.hand.find(k => k.id === 'sevenwindow');
    await click(`.hand .card[data-uid="${target.uid}"]`); await audit(`${name}-选中`); await snap(`${name}-aim`);
    await click(`.foe[data-who="${c.enemies[1].uid}"] .fig`);
    await page.wait(`JSON.parse(localStorage.getItem('fengji.run')).run.rev === ${run.rev + 1}`);
    await click('[data-do="menu"]'); await audit(`${name}-菜单`);
    await click('dialog [data-do="help"]'); await audit(`${name}-小抄`); await click('dialog [data-do="close"]');
  }
  report.push('六种视口的标题、选角、航线、双敌满手战斗、菜单与小抄：无溢出、无遮挡');

  const outside = page.requests.filter(u => !u.startsWith(site.url) && !u.startsWith('data:') && u !== 'about:blank');
  assert.deepEqual(outside, [], '零站外请求');
  assert.deepEqual(page.errors, [], '零未处理异常');
  report.push('站外请求 0，页面异常 0');
  console.log(report.map(r => `通过｜${r}`).join('\n'));
} catch (e) {
  console.log(report.map(r => `通过｜${r}`).join('\n'));
  console.error('失败｜', e.message, page.errors);
  await writeFile(`${shots || '/tmp'}/fail.png`, await page.shot());
  process.exitCode = 1;
} finally {
  await page.close();
  site.close();
}
