// 第 6 轮回归：六视口全场景、双槽存档、多标签、引导与查词、三档难度、旋转与误触。
// 用法：node tests/browser/round6.mjs [截图目录]     ONLY=1,3 可只跑某几段；SOFT=1 一次列出全部版面问题
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';
import { performer } from './perform.mjs';
import { auditor } from './audit.mjs';
import * as X from './scenes.mjs';
import { act, newRun } from '../../src/core/run.js';
import { STREAMS } from '../../src/core/rng.js';
import { CARDS } from '../../src/data/cards.js';
import { DIFFS } from '../../src/data/diffs.js';
import { decide } from '../agent.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const only = process.env.ONLY?.split(',').map(Number), part = n => !only || only.includes(n), soft = process.env.SOFT ? [] : null;
const views = (process.env.VIEW ? process.env.VIEW.split(',') : ['1440x900', '1280x720', '360x800', '390x844', '844x390', '740x360']).map(v => v.split('x').map(Number));
const site = await serve(root), page = await launch(), click = s => page.click(s), perform = performer(page), audit = auditor(page, { soft }), report = [];
const load = (p = page) => p.eval('__run()'), disk = (p = page) => p.eval('__disk()');
const snap = async (name, p = page) => { if (shots) await writeFile(`${shots}/${name}.png`, await p.shot()); };
const prefs = p => page.eval(`localStorage.setItem('fengji.prefs', '${JSON.stringify({ helped: true, motion: 'calm', ...p })}')`);
const open = 'document.querySelector("dialog[open]")', text = q => page.eval(`document.querySelector(${JSON.stringify(q)})?.textContent ?? ''`);
const hook = (p = page) => p.eval(`import('./src/ui/app.js').then(m => { window.__app = m; })`);
const reopen = async () => { await page.reload(); await click('[data-do="continue"]'); await page.wait('document.querySelector("#app .screen:not(.title)")'); await page.wait('!document.querySelector(".hand .deal")'); };
const put = async run => { await page.eval(`__put(${JSON.stringify(run)})`); await reopen(); };
const close = async () => { await click('dialog [data-do="close"]'); await page.wait(`!${open}`); };
const rev = n => page.wait(`__run()?.rev === ${n}`);
const at = sel => page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
const touch = (type, pts) => page.cmd('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
const plain = x => JSON.parse(JSON.stringify(x));
const fresh = async (p = {}) => { await page.eval('localStorage.clear()'); if (p) await prefs(p); await page.goto(site.url); };

try {
  await page.size(1280, 720); await page.goto(site.url);

  /* 一、六种视口，全部场景。每一屏都查出屏、实际命中范围、核心字号、重叠和裁切。 */
  if (part(1)) for (const [w, h] of views) {
    let seen = 0; const v = `${w}x${h}`, see = async (name, shot = false) => { seen++; if (w > 1000) await page.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: h - 2 }); await page.sleep(160); await audit(`${v} ${name}`); if (shot) await snap(`${v}-${name}`); };
    await page.size(w, h, w < 1000);
    await fresh(null); await see('标题', true); await click('[data-do="settings"]'); await see('设置', true); await close(); await click('[data-do="help"]'); await see('小抄'); await close();
    await click('[data-do="select"]'); for (const d of Object.keys(DIFFS)) { await click(`[data-diff="${d}"]`); assert.equal(await page.eval('document.querySelectorAll(\'.diff[aria-pressed="true"]\').length'), 1); } await see('选角', true); await click('[data-char="ling"]'); await see('选角禾铃');
    await page.eval('document.querySelector("#seed").value = "8"'); await click('[data-do="begin"]'); await page.wait('document.querySelector(".choosing")'); assert.equal((await load()).diff, 'gale'); assert.equal((await load()).gold, 68); await see('委托', true);
    await click('[data-kind="plain"]'); await page.wait('document.querySelector(".mapscreen:not(.choosing)")'); await see('航线未选'); await click('.node.can'); await see('航线已选', true); await click('[data-do="travel"]'); await page.wait('document.querySelector(".strip .coach")'); await page.wait('!window.__x && document.querySelector("#app").getAttribute("aria-busy") !== "true" && !document.querySelector(".hand .deal")'); await page.sleep(300); await see('引导', true);
    await prefs({ helped: false }); await put(X.crowd()); await see('最挤时的引导', true); for (const _ of [1, 2, 3, 4]) { await click('.coach [data-do="tipNext"]'); await see('最挤时的下一条引导'); if (!await page.eval('!!document.querySelector(".coach")')) break; }
    await prefs(); await put(X.crowd()); await see('岚沐双敌满手', true);
    await click('.hand .card[data-uid]:nth-child(1)'); await see('选中要目标的牌', true); await click('.strip [data-do="cancel"]'); await click('.hand .card:nth-child(4)'); await see('选中不要目标的牌'); await click('.strip .more[data-do="cardInfo"]'); await see('卡牌详情', true); await click('dialog .kw'); await see('查词'); await click('dialog [data-do="back"]'); assert.match(await text('dialog h2'), /风筝船坞/); await close(); await click('.strip [data-do="cancel"]');
    await click('.hero .under'); await see('自己的状态', true); await close(); await click('.foe .fig'); await see('敌人详情', true); await close(); await click('.top .slot'); await see('选中药水'); await click('.strip [data-do="cancel"]');
    if (h < 500) { await click('.fan'); await see('展开手牌', true); await click('dialog .ware:nth-child(3) .card'); await page.wait(`!${open} && document.querySelector('.hand .card.picked')`); await click('.strip [data-do="cancel"]'); }
    await click('[data-do="menu"]'); await see('菜单'); await close(); await click('[data-do="log"]'); await see('战斗记录'); await close(); await click('.piles [data-pile="draw"]'); await see('抽牌堆'); await close(); await click('[data-do="viewMap"]'); await see('战斗中看航线'); await close(); await click(h > 700 && w > 1000 || w === 1280 ? '.relic' : '.relicbag'); await see('遗物'); await close();
    await put(X.crowd('ling')); await see('禾铃双敌满手', true); await click('.hand .card:nth-child(2)'); await see('禾铃选中', true);
    await put(X.letter()); assert.ok(await page.eval('!!document.querySelector(".stamp")')); await see('来信', true); await click('.hand .card:not(:has(.stamp))'); await click('.strip [data-do="mail"]'); await page.wait('document.querySelector(".mailbox.full")'); await see('已寄信', true);
    await put(X.choice()); await see('强制弃牌', true); await click('.hand .card:nth-child(2)'); await see('强制弃牌已选');
    for (const n of [1, 2, 3]) { await put(X.boss(n, 0)); await see(`第 ${n} 幕首领将变招`); await put(X.boss(n)); await see(`第 ${n} 幕首领第二阶段`, n === 3); }
    await put(X.reward()); await see('精英奖励', true); await click('[data-do="takePotion"]'); await see('药水替换'); await close(); await click('[data-do="leaveReward"]'); await see('确认离开'); await close();
    await put(X.reward('boss')); await see('首领奖励稀有牌'); await click('[data-do="skipCard"]'); await page.wait('document.querySelector("[data-do=takeRelic]")'); await see('首领奖励航标', true);
    await put(X.door('shop')); await see('商店', true); await click('[data-do="removeCard"]'); await click('dialog .card'); await see('删牌');
    await put(X.door('rest', { hp: 30 })); await see('休息', true); await click('[data-do="forge"]'); await click('dialog .card'); await see('升级对比', true);
    for (const [n, id] of [[1, 'twins'], [2, 'flowerclock'], [3, 'returnticket']]) { await put(X.door('event', { actNo: n, events: [id] })); await see(`事件 ${id}`, n === 3); }
    await click('[data-option="store"]'); await click('dialog .card'); await see('事件选牌');
    await put(X.delivery()); await see('委托交付'); await put(X.interlude()); await see('幕间', true);
    await put(X.fallen()).catch(() => {}); await page.reload(); await click('[data-do="continue"]'); await page.wait('document.querySelector(".over.lose")'); await see('失败', true); assert.match(await text('.over'), /最后一次失血/);
    await page.eval(`__put(${JSON.stringify(X.over(true))})`); await page.reload(); await see('标题有明信片'); await click('[data-do="continue"]'); await page.wait('document.querySelector(".over.win")'); await see('胜利', true); await click('[data-do="retry"]'); await page.wait('document.querySelector(".choosing")'); await see('重开');
    report.push(`${v}：${seen} 屏无出屏、无遮挡，控件实际命中范围都到 44 像素，核心读数不小于 16 像素`);
    if (soft?.length) { console.log(JSON.stringify(soft.splice(0), null, 1)); }
  }

  /* 二、存档可靠性：从界面动手，坏掉的槽、满了的空间、清档与覆盖。 */
  if (part(2)) {
    await page.size(390, 844, true); await fresh();
    const KEY = s => `fengji.slot.${s}`, ptr = () => page.eval('JSON.parse(localStorage.getItem("fengji.helm"))');
    const sail = async (run, n) => { for (let i = 0; i < n; i++) { const a = decide(run); await perform(run, a, i); run = X.step(run, a); await rev(run.rev); assert.deepEqual(await load(), run); await page.wait('document.querySelector("#app").getAttribute("aria-busy") !== "true"'); } return run; };
    let run = X.duo(); await put(run); const prev = run = await sail(run, 2), next = await sail(run, 1), p = await ptr();
    // 主槽损坏：说明原因，从同一航程的上一份继续，坏掉的原文另存。
    await page.eval(`localStorage.setItem('${KEY(p.slot)}', '{坏了')`); await page.reload(); assert.match(await text('.ticket'), /读不出来.*已换用同一航程的上一份/); await snap('存档-换用备用槽');
    await click('[data-do="continue"]'); await page.wait('document.querySelector("#toast.show")'); assert.match(await text('#toast'), /从能读的一份继续/); assert.match(await page.eval('localStorage.getItem("fengji.broken")'), /坏了/);
    const again = await sail(prev, 1); assert.deepEqual(again, next, '重走那一步，结果与原来相同'); assert.equal((await ptr()).slot, p.slot, '先补坏掉的那一槽');
    // 备用槽损坏不影响继续；两槽都坏时保留原文，再重新出发。
    await page.eval(`localStorage.setItem('${KEY(p.slot === 'a' ? 'b' : 'a')}', 'x')`); await reopen(); assert.deepEqual(await page.eval('__run()'), again);
    await page.eval(`for (const s of 'ab') localStorage.setItem('fengji.slot.' + s, '<img src=x onerror=window.__bad=1>' + s)`); const wreck = await disk(); await page.reload();
    assert.match(await text('.ticket'), /读不出来/); assert.ok(await page.eval('!document.querySelector("[data-do=continue]") && !window.__bad')); assert.equal(await disk(), wreck); await snap('存档-两槽都坏');
    await click('[data-do="select"]'); await click('[data-do="begin"]'); await click('dialog [data-do="sheetConfirm"]'); await page.wait('document.querySelector(".choosing")'); assert.match(await page.eval('localStorage.getItem("fengji.broken")'), /onerror/); run = await load(); assert.equal(run.phase, 'charter');
    // 覆盖旧航程要再确认；覆盖后弄坏新档，也不会退回旧航程。
    await put(X.duo()); const old = await disk(); await click('[data-do="menu"]'); await click('dialog [data-do="toTitle"]'); await click('[data-do="select"]'); await click('[data-do="begin"]'); await page.wait(open); assert.match(await text('dialog'), /会覆盖这份进度/); await close(); assert.equal(await disk(), old, '取消覆盖不改存档');
    await click('[data-do="begin"]'); await click('dialog [data-do="sheetConfirm"]'); await page.wait('document.querySelector(".choosing")'); await page.eval(`localStorage.setItem('fengji.slot.' + JSON.parse(localStorage.getItem('fengji.helm')).slot, '{')`); await page.reload(); assert.ok(await page.eval('!document.querySelector("[data-do=continue]")'));
    // 主动清档。
    await put(X.duo()); await click('[data-do="menu"]'); await click('dialog [data-do="toTitle"]'); await click('[data-do="settings"]'); await click('dialog [data-do="wipeAsk"]'); await close(); assert.ok(await load()); await click('[data-do="settings"]'); await click('dialog [data-do="wipeAsk"]'); await click('dialog [data-do="sheetConfirm"]'); await page.wait(`!${open}`);
    assert.equal(await load(), null); await page.reload(); assert.ok(await page.eval('!document.querySelector("[data-do=continue]")')); await click('[data-do="select"]'); await click('[data-do="begin"]'); await page.wait('document.querySelector(".choosing")'); assert.ok(await load());
    // 空间不足：提示一次，菜单常驻红点和说明，这一页照常玩；空间恢复后自动补存。
    run = X.duo(); await put(run); const kept = await disk(); await page.eval(`(() => { const p = Storage.prototype, f = p.setItem; window.__full = true; p.setItem = function (k, v) { if (window.__full && k !== 'fengji.prefs') throw new DOMException('满了', 'QuotaExceededError'); return f.call(this, k, v); }; })()`); await hook();
    let live = run; const mine = () => page.eval('window.__app.app.run');
    for (let i = 0; i < 4; i++) { const a = decide(live); await perform(live, a, i); live = X.step(live, a); await page.wait(`window.__app.app.run.rev === ${live.rev}`); assert.deepEqual(await mine(), plain(live)); if (!i) { assert.match(await text('#toast'), /仅保留在当前页面/); } await page.sleep(60); }
    assert.equal(await disk(), kept, '写不进去时，上一份原样保留'); assert.ok(await page.eval('!!document.querySelector(".tool.unsaved")')); await click('[data-do="menu"]'); assert.match(await text('dialog'), /仅保留在当前页面.*空间已满/); await snap('存档-空间不足');
    await click('dialog [data-do="toTitle"]'); assert.match(await text('.ticket'), /没有保存最近的进度/); await click('[data-do="continue"]'); await page.wait('document.querySelector(".combat, .page")'); assert.deepEqual(await mine(), plain(live), '回到标题再继续，不会退回旧进度');
    await page.eval('window.__full = false'); if (live.phase === 'combat') { const a = decide(live); await perform(live, a, 0); live = X.step(live, a); await rev(live.rev); assert.deepEqual(await load(), plain(live)); assert.ok(await page.eval('!document.querySelector(".tool.unsaved")')); }
    report.push('存档：主槽坏、备用槽坏、两槽都坏、覆盖、清档、空间不足，均按说明恢复或保留原文');
    // 整个禁用存储也能开局。
    const { identifier } = await page.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('禁用', 'SecurityError'); } })` });
    await page.goto(site.url); await hook(); await click('[data-do="select"]'); await click('[data-do="begin"]'); await page.wait('document.querySelector(".choosing")'); await click('[data-kind="gold"]'); await click('.node.can'); await click('[data-do="travel"]'); await page.wait('document.querySelector(".combat")'); await page.sleep(900); await click('.end'); await page.wait('window.__app.app.run.combat.turn === 2');
    await page.cmd('Page.removeScriptToEvaluateOnNewDocument', { identifier }); await page.goto(site.url); report.push('本地存储整个禁用：可以开局、战斗');
  }

  /* 三、逐处刷新：每处都与不中断的同一串动作比较完整状态，再接着走，核对之后至少三次随机结果。 */
  if (part(3)) {
    await page.size(390, 844, true); await fresh();
    const rolls = async (run, name) => {
      // 界面读回来的状态与规则一致之后，两边各自往下走，直到随机游标至少动过三次。
      const back = await load(); assert.deepEqual(back, plain(run), name); let a = run, b = back, n = 0;
      for (let i = 0; n < 3 && i < 600 && !a.result; i++) { const m = decide(a), was = JSON.stringify(a.rng); a = X.step(a, m); b = X.step(b, m); assert.deepEqual(plain(a), plain(b), `${name} 之后第 ${i + 1} 步`); if (JSON.stringify(a.rng) !== was) n++; }
      for (const s of STREAMS) assert.equal(a.rng[s], b.rng[s]); if (!a.result) assert.ok(n >= 3, `${name} 随机结果 ${n} 次`); return n;
    };
    /** 摆好局面，从界面做一个动作，刷新，继续，比较。 */
    const via = async (name, run, a) => { await put(run); if (a) { await perform(run, a, 0); run = X.step(run, a); await rev(run.rev); } await reopen(); return [name, await rolls(run, name)]; };
    const d = X.duo(), hand = d.combat.hand, foe = d.combat.enemies[0].uid, shop = X.door('shop'), ev = X.door('event', { events: ['flowerclock'], actNo: 2 }), prize = X.reward(), bossRun = X.boss(1, 0), chief = X.reward('boss'); bossRun.combat.enemies[0].pending = false; bossRun.combat.enemies[0].hp = 60; X.setHand(bossRun, ['shuttle', 'sailknot']);
    const cases = [
      ['寄信后', d, { type: 'mail', uid: hand[0].uid }], ['强制续选中', X.setHand(X.duo({ char: 'ling' }), ['airing', 'reedcape', 'dewsling']), null],
      ['首领跨阈值后', bossRun, { type: 'play', uid: bossRun.combat.hand[0].uid, target: bossRun.combat.enemies[0].uid }], ['商店付款后', shop, { type: 'buyCard', index: 0 }], ['商店删牌后', shop, { type: 'removeCard', uid: shop.deck[0].uid }],
      ['部分领取奖励后', prize, { type: 'takeRelic', index: 0 }], ['首领稀有牌领取后', chief, { type: 'takeCard', index: 1 }], ['事件确认前', ev, null], ['事件确认后', ev, { type: 'event', option: 'rewind', uids: [ev.deck[0].uid, ev.deck[4].uid] }],
      ['委托交付前', X.delivery(), null], ['委托交付后', X.delivery(), { type: 'deliver', uid: X.delivery().deck.at(-1).uid }], ['休息后', X.door('rest', { hp: 30 }), { type: 'sleep' }], ['跨幕后', X.interlude(), { type: 'sail' }], ['出发到下一处', X.step(X.step(X.reward(), { type: 'skipCard' }), { type: 'leaveReward' }), null],
    ];
    const done = [];
    for (const [name, run, a] of cases) {
      let r = run; if (name === '强制续选中') { r = run; const vent = r.combat.hand[0].uid; done.push(await via(name, r, { type: 'play', uid: vent })); const held = await load(); assert.ok(held.combat.pending); await click('.hand .card:nth-child(2)'); await click('.strip [data-do="confirm"]'); const want = X.step(held, { type: 'choose', uid: held.combat.pending.hand[1].uid }); await rev(want.rev); assert.deepEqual(await load(), plain(want)); continue; }
      done.push(await via(name, r, a));
    }
    // 已领的不能再领：刷新后按钮不在，规则也拒绝。
    await put(X.step(prize, { type: 'takeRelic', index: 0 })); assert.ok(await page.eval('!document.querySelector("[data-do=takeRelic]")')); assert.equal(act(await load(), { type: 'takeRelic', index: 0 }).ok, false);
    // 可取消的选牌选到一半刷新：什么都没付。
    await put(ev); await click('[data-option="rewind"]'); await click('dialog .card:not(.off)'); await reopen(); done.push(['选牌途中', await rolls(ev, '选牌途中')]);
    // 结局：刷新仍是结局，不回到战斗。
    for (const run of [X.over(true), X.fallen()]) { await page.eval(`__put(${JSON.stringify(run)})`); await page.reload(); assert.ok(!(await text('.ticket')).includes('继续航程')); await click('[data-do="continue"]'); await page.wait('document.querySelector(".over")'); await page.reload(); assert.deepEqual(await load(), run); }
    // 从界面打出最后一击和最后一次失血，刷新后仍是同一个结局。
    for (const win of [true, false]) { const run = X.setHand(X.door('boss', { actNo: win ? 3 : 1, hp: win ? 40 : 1 }), ['shuttle']); if (win) run.combat.enemies[0].hp = 1; await put(run); await page.sleep(400); const a = win ? { type: 'play', uid: run.combat.hand[0].uid, target: run.combat.enemies[0].uid } : { type: 'endTurn' }; await perform(run, a, 0); await rev(run.rev + 1); await page.reload(); const end = await load(); assert.equal(end.result, win ? 'win' : 'lose'); assert.deepEqual(end, plain(X.step(run, a))); }
    // 动画放到一半刷新。
    await prefs({ motion: 'std' }); for (let i = 0; i < 5; i++) { const run = X.duo({ actNo: 1 + (i % 3) }); await put(run); await page.sleep(400); await click('.end'); await rev(run.rev + 1); await page.sleep(80 + i * 160); await reopen(); done.push([`动画 ${i + 1}`, await rolls(X.step(run, { type: 'endTurn' }), '动画中')]); } await prefs();
    report.push(`刷新恢复 ${done.length} 处，加结局 4 次：完整状态一致，之后的随机结果逐次相同`);
  }

  /* 四、多标签：交替操作、同一时刻抢写、后台回来。 */
  if (part(4)) {
    await page.size(390, 844, true); await fresh(); const run = X.duo(); await put(run); await hook();
    const tab = await page.open(); await tab.size(390, 844, true); await tab.goto(site.url); await tab.click('[data-do="continue"]'); await tab.wait('document.querySelector(".combat")'); await hook(tab);
    await page.wait('document.querySelector("dialog[open]")?.textContent.includes("正在另一个页面")'); await snap('存档-另一页接手');
    // 存档可能由另一个标签页写入，浏览器跨进程同步本地存储有短暂延迟，先等本页看到新序号再比对整份状态。
    // 旧页还没反应过来就动手：两页同时提交，只有掌舵的一页写得进去，存档始终完整。
    for (let i = 0; i < 6; i++) {
      const [now, later] = i % 2 ? [page, tab] : [tab, page]; await now.eval('window.__app.app.screen'); const before = await load();
      if (i) { await now.front(); await now.eval(`(() => { document.querySelector('dialog [data-do="reread"]')?.click(); })()`); await later.wait('document.querySelector("dialog[open]")'); }
      const go = p => p.eval(`window.__app.app.dispatch({ type: 'endTurn' })`), [a, b] = await Promise.all([go(now), go(later)]);
      assert.deepEqual([a, b], [true, false], `第 ${i + 1} 轮只有接手的一页能走`); await rev(before.rev + 1); const after = await load(); assert.deepEqual(after, plain(X.step(before, { type: 'endTurn' }))); if (after.hp < 40) break;
    }
    await tab.cmd('Page.close'); await page.front(); await page.eval(`document.querySelector('dialog [data-do="reread"]')?.click()`); await page.sleep(300); assert.ok(await page.eval('!!document.querySelector(".combat") && !document.querySelector("dialog[open]")'));
    // 没有网页锁的浏览器：靠写入前核对，旧页同样写不进去。
    const lost = await page.open(); await lost.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'locks', { value: undefined })` }); await lost.size(390, 844, true); await lost.goto(site.url); await lost.click('[data-do="continue"]'); await lost.wait('document.querySelector(".combat")'); await hook(lost);
    assert.ok(await page.eval('window.__app.app.dispatch({ type: "endTurn" })')); const kept = await disk(); assert.equal(await lost.eval('window.__app.app.dispatch({ type: "endTurn" })'), false); assert.equal(await disk(), kept); assert.deepEqual(lost.errors, []); await lost.cmd('Page.close'); await page.front();
    report.push('双标签：后来者接手、同时提交、不支持网页锁时，旧页都写不进去');
  }

  /* 五、引导与查词：不改局面，按手牌给提示，可跳过、可重看。 */
  if (part(5)) {
    await page.size(390, 844, true); await fresh(null); await prefs({ helped: false });
    let run = X.duo(); await put(run); const seen = [], tip = () => page.eval('document.querySelector(".coach")?.dataset.tip ?? null');
    for (let i = 0; i < 8 && await tip(); i++) { const id = await tip(); seen.push(id); assert.ok(await page.eval('!!document.querySelector(".coached")'), id); assert.deepEqual(await load(), plain(run), '看引导不改局面'); await click('.coach [data-do="tipNext"]'); assert.notEqual(await tip(), id); }
    assert.deepEqual(seen.slice(0, 3), ['intent', 'block', 'attack']); await page.reload(); await click('[data-do="continue"]'); await page.wait('document.querySelector(".strip")'); assert.ok(!seen.includes(await tip()), '刷新后看过的不再出现');
    await click('[data-do="menu"]'); await click('dialog [data-do="tipReplay"]'); assert.equal(await tip(), 'intent'); await click('.coach [data-do="tipSkip"]'); assert.equal(await tip(), null); assert.equal(await page.eval('JSON.parse(localStorage.getItem("fengji.prefs")).helped'), true);
    await prefs({ helped: false }); await put(X.letter()); const later = []; for (let i = 0; i < 9 && await tip(); i++) { later.push(await tip()); await click('.coach [data-do="tipNext"]'); } for (const id of ['letter', 'piles', 'res']) assert.ok(later.includes(id), id);
    await put(X.reward('normal')); assert.equal(await tip(), 'skip'); await snap('引导-跳过牌奖');
    // 边做边学：打出一张牌，提示随之换下一条。
    await prefs({ helped: false }); run = X.duo(); await put(run); const a = decide(run); await perform(run, a, 0); await rev(run.rev + 1); assert.deepEqual(await load(), plain(X.step(run, a))); assert.notEqual(await tip(), 'intent');
    await prefs(); await put(X.crowd()); await click('.hero .under'); await click('dialog .kw[data-term="中毒"]'); assert.match(await text('dialog'), /你：3 层，你下回合开始时失去 3 生命.*折帆雀：12 层/s); await snap('查词-中毒'); await click('dialog [data-do="back"]'); assert.equal(await text('dialog h2'), '岚沐'); await close(); assert.deepEqual(await load(), plain(X.crowd()));
    // 有力量、虚弱时，引导写的攻击数字与头顶一致。
    await prefs({ helped: false }); await put(X.crowd()); assert.equal(await tip(), 'intent'); assert.ok((await text('.coach')).includes(`攻击 ${await text('.foe .intent .atk b')}`), await text('.coach'));
    // 点名的牌在屏幕外时要带到眼前：禾铃首战的格挡提示指向最后一张手牌。
    const far = X.duo({ char: 'ling' }); far.combat.hand.sort((x, y) => (x.id === 'naphouse') - (y.id === 'naphouse')); far.combat.hand.at(-1).id = 'naphouse'; far.combat.buds = 1;
    await prefs({ helped: false, seen: ['intent'] }); await put(far); assert.equal(await tip(), 'block'); await page.sleep(400);
    const box = await page.eval('(() => { const r = document.querySelector(".hand .card.coached").getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()'); assert.ok(box[0] >= -1 && box[1] <= box[2] + 1, `点名的牌在屏幕外：${box}`); await snap('引导-点名的牌');
    await prefs(); report.push(`引导按局面依次出现：${[...seen, ...later].filter((k, i, l) => l.indexOf(k) === i).join('、')}，可跳过与重看，局面不变；查词写明实际层数`);
  }

  /* 六、难度：界面选择、同种重试保留，意图与详情读同一份数值。 */
  if (part(6)) {
    await page.size(844, 390, true); await fresh();
    for (const char of ['lan', 'ling']) for (const d of Object.values(DIFFS)) {
      await fresh(); await click('[data-do="select"]'); await click(`[data-char="${char}"]`); await click(`[data-diff="${d.id}"]`); await page.eval('document.querySelector("#seed").value = "21"'); await click('[data-do="begin"]'); await page.wait('document.querySelector(".choosing")');
      let run = await load(); assert.deepEqual(run, plain(newRun({ seed: '21', char, diff: d.id, runId: run.runId })));
      for (const a of [{ type: 'charter', kind: 'plain' }, { type: 'travel', node: '1-1-m' }]) { await perform(run, a, 0); run = X.step(run, a); await rev(run.rev); } await page.wait('document.querySelector(".combat") && !document.querySelector(".hand .deal")'); await page.sleep(400);
      const e = run.combat.enemies[0]; assert.match(await text('.foe .hpbar span'), new RegExp(`^${e.hp}/${e.maxHp}$`)); await click('.foe .fig'); assert.ok((await text('dialog')).includes(`${d.name}难度`)); await close();
      await click('[data-do="menu"]'); assert.ok((await text('dialog')).includes(`难度：${d.name}`)); await click('dialog [data-do="abandonAsk"]'); await click('dialog [data-do="sheetConfirm"]'); await page.wait('document.querySelector(".over")'); await click('[data-do="retry"]'); await page.wait('document.querySelector(".choosing")');
      const again = await load(); assert.deepEqual([again.char, again.diff, again.seed, again.gold], [char, d.id, '21', 88 + d.gold]);
    }
    report.push('两名角色、三档难度：从界面选择、战斗、结算到同种重试都保留设置');
  }

  /* 七、旋转与误触：选中状态和局面不变，长按、滑动、触摸取消不出牌。 */
  if (part(7)) {
    await page.size(390, 844, true); await fresh(); const run = X.crowd(); await put(run); await hook();
    await click('.hand .card:nth-child(2)'); const sel = await page.eval('window.__app.combat.sel.uid');
    for (let i = 0; i < 10; i++) { const wide = i % 2 === 0; await page.size(wide ? 844 : 390, wide ? 390 : 844, true); await page.sleep(180); assert.equal(await page.eval('window.__app.combat.sel?.uid'), sel, '旋转后仍选中'); assert.deepEqual(await load(), plain(run)); await audit(`旋转 ${i + 1}`); }
    await click('.strip [data-do="cancel"]'); await page.size(844, 390, true); await page.sleep(200);
    for (let i = 0; i < 5; i++) {
      let p = await at('.hand .card:last-child'); await touch('touchStart', [p]); for (let k = 1; k < 6; k++) await touch('touchMove', [[p[0] - k * 12, p[1]]]); await touch('touchEnd', []); await touch('touchStart', [p]); await touch('touchCancel', []); assert.deepEqual(await load(), plain(run)); assert.equal(await page.eval('window.__app.combat.sel'), null);
      await touch('touchStart', [p]); await page.sleep(460); await touch('touchEnd', []); await page.wait(open); await page.sleep(380); await close(); assert.deepEqual(await load(), plain(run)); assert.equal(await page.eval('window.__app.combat.sel'), null);
    }
    // 意图上浮又放大的那一瞬，也不占用正上方药水槽的命中范围。
    await page.size(740, 360, true); await put(X.crowd('ling')); await page.eval(`(() => { const s = document.createElement('style'); s.id = 'lift'; s.textContent = '.intent { animation: none !important; transform: translateY(-4px) !important; scale: 1.16 !important; }'; document.head.append(s); })()`);
    assert.ok(await page.eval(`(() => { const s = document.querySelector('.top').getBoundingClientRect(); return [...document.querySelectorAll('.intent')].some(i => i.getBoundingClientRect().top < s.bottom - 2); })()`), '意图确实伸进了顶栏'); assert.deepEqual(await page.eval(`(() => [...document.querySelectorAll('.top .slot, .top .tool')].filter(e => { const r = e.getBoundingClientRect(); for (let x = r.left + 10; x < r.right - 10; x += 2) if (!e.contains(document.elementFromPoint(x, r.bottom - 1))) return true; return false; }).map(e => e.className))()`), []); await page.eval(`document.querySelector('#lift').remove()`); await page.size(844, 390, true);
    // 地图、弹层打开时旋转。
    await put(X.step(X.step(X.reward(), { type: 'skipCard' }), { type: 'leaveReward' })); await click('.node.can'); const picked = await page.eval('document.querySelector(".node.picked").dataset.node'); await page.size(390, 844, true); await page.sleep(200); assert.equal(await page.eval('document.querySelector(".node.picked").dataset.node'), picked); assert.ok(await page.eval('(() => { const n = document.querySelector(".node.picked").getBoundingClientRect(), s = document.querySelector(".scroller").getBoundingClientRect(); return n.top >= s.top && n.bottom <= s.bottom; })()'), '旋转后选中的落脚点仍在画面里'); await audit('旋转后的航线');
    await put(X.door('shop')); await click('[data-do="removeCard"]'); await click('dialog .card'); await page.size(844, 390, true); await page.sleep(200); await audit('弹层里旋转'); assert.ok(await page.eval('!!document.querySelector("dialog .card.picked")')); await close();
    report.push('横竖屏来回旋转 10 次：选中的牌、落脚点、弹层都在，局面不变；横屏长按、滑动、触摸取消各 5 次不出牌');
  }

  /* 八、信封与来信：寄出后信封写着牌名和下回合的费用，来信印章不盖住牌名与牌文。 */
  if (part(8)) {
    for (const [w, h] of views) {
      await page.size(w, h, w < 1000); await prefs(); const run = X.letter(), k = run.combat.hand.find(c => c.letter); Object.assign(k, { id: 'prismpedal', discount: 1 }); await put(run); await page.sleep(500);
      const deep = await page.eval(`(() => { const c = document.querySelector('.card:has(.stamp)'), s = c.querySelector('.stamp').getBoundingClientRect(), r = document.createRange(); let worst = 0; for (const q of ['.cname', '.ctext']) { r.selectNodeContents(c.querySelector(q)); for (const b of r.getClientRects()) if (Math.min(b.right, s.right) - Math.max(b.left, s.left) > 3) worst = Math.max(worst, Math.min(b.bottom, s.bottom) - Math.max(b.top, s.top)); } return worst; })()`);
      assert.ok(deep <= (h > w && w < 500 ? 10 : 6), `${w}×${h} 来信印章压住文字 ${deep} 像素`); // 行盒上下各有约 3 像素空白；竖屏的“已升级”标签可略微相接
      const mail = run.combat.hand.find(c => !c.letter); await click(`.hand .card[data-uid="${mail.uid}"]`); await click('.strip [data-do="mail"]'); await rev(run.rev + 1); await page.sleep(900);
      const box = await page.eval('(() => { const m = document.querySelector(".mailbox"), r = m.getBoundingClientRect(); return { w: r.width, h: r.height, t: m.innerText, hit: m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; })()');
      assert.ok(box.w > 60 && box.h >= 44 && box.hit && box.t.includes(CARDS[mail.id].name) && box.t.includes('明天回手'), `${w}×${h} 寄出后看不到信封：${JSON.stringify(box)}`); await snap(`${w}x${h}-寄出后的信封`);
    }
    report.push(`${views.length} 种视口寄信后信封都写着牌名，来信印章不盖牌文`);
  }
  if (soft?.length) console.log(JSON.stringify(soft, null, 1));

  const outside = page.requests.filter(u => !u.startsWith(site.url) && !u.startsWith('data:') && u !== 'about:blank');
  assert.deepEqual(outside, [], '零站外请求');
  assert.deepEqual(page.errors, [], '零未处理异常');
  report.push('站外请求 0，页面异常 0');
  console.log(report.map(r => `通过｜${r}`).join('\n'));
} catch (e) {
  console.log(report.map(r => `通过｜${r}`).join('\n'));
  console.error('失败｜', e.stack.split('\n').filter(l => !l.includes('node:')).slice(0, 14).join('\n'), page.errors);
  await page.shot().then(b => writeFile(`${shots || '/tmp'}/fail6.png`, b), () => console.error('失败时的截图也没有取到'));
  process.exitCode = 1;
} finally { await page.close(); site.close(); }
