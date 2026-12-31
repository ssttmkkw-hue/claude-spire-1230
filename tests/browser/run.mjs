// 浏览器回归：全部操作通过真实坐标点按完成，状态从存档读取，并与纯规则回放对照。
// 用法：node tests/browser/run.mjs [截图目录] [--fast]    --fast 跳过整局航行，只查交互与布局
// 分段：环境变量 ONLY=1,4 只跑某几段。1、2 桌面两角色胜局，3 竖屏战败重开，4 竖屏岚沐胜局，5 横屏禾铃胜局，6 桌面战败重开，
// 7 交互、存档与边界，8 桌面布局，9 竖屏布局，10 横屏布局
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';
import { act, newRun } from '../../src/core/run.js';
import { templateMap } from '../../src/core/map.js';
import { CARDS, CHARACTERS } from '../../src/data/cards.js';
import { EVENTS, EVENT_LIST } from '../../src/data/events.js';
import { ENEMIES } from '../../src/data/enemies.js';
import { RELIC_LIST } from '../../src/data/relics.js';
import { POTIONS } from '../../src/data/potions.js';
import { needsTarget } from '../../src/core/combat.js';
import { decide } from '../agent.mjs';
import { performer } from './perform.mjs';
import { auditor } from './audit.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fast = process.argv.includes('--fast'), shots = process.argv.slice(2).find(a => !a.startsWith('--'));
const only = process.env.ONLY?.split(',').map(Number), on = n => (only ? only.includes(n) : !fast || n > 6);
if (shots) await mkdir(shots, { recursive: true });
const site = await serve(root), page = await launch();
const load = () => page.eval('__run()');
const snap = async name => { if (shots) { await page.sleep(350); await writeFile(`${shots}/${name}.png`, await page.shot()); } };
const idle = () => page.wait('document.querySelector("#app").getAttribute("aria-busy") !== "true"');
const click = s => page.click(s);
const seen = new Set();

const audit = auditor(page);
const perform = performer(page);

async function start(seed, char = 'lan') {
  await page.goto(site.url);
  await page.eval('localStorage.clear()');
  await page.reload();
  await click('[data-do="select"]');
  await page.eval(`document.querySelector('#seed').value = ${JSON.stringify(seed)}`);
  if (char !== 'lan') { await click(`[data-char="${char}"]`); await audit(`选角-${char}`); await snap(`select-${char}`); }
  await click('[data-do="begin"]');
  await page.wait('document.querySelector(".mapscreen")');
  const run = await load();
  assert.deepEqual(run, newRun({ seed, char, runId: run.runId }), '新局与规则一致');
  return run;
}

async function drive(run, { label, choose = decide, until = () => false, calmAfter = Infinity }) {
  let n = 0;
  while (!run.result && !until(run)) {
    const a = choose(run), want = act(run, a);
    assert.ok(want.ok, `${a.type} ${want.error}`);
    if (run.phase !== 'combat' || run.combat.turn === 2 || run.combat.pending) {
      const key = `${label}-${run.act}-${run.phase}${run.combat?.pending ? '-choice' : ''}${run.event?.id ? `-${run.event.id}` : ''}${run.path.at(-1)?.type === 'boss' ? '-boss' : ''}`;
      if (!seen.has(key)) { seen.add(key); await idle(); await audit(key); await snap(key); }
    }
    await perform(run, a, n);
    await page.wait(`__run()?.rev === ${want.run.rev}`);
    run = await load();
    assert.deepEqual(run, want.run, `第 ${n} 步 ${a.type} 后界面状态与规则一致`);
    await idle();
    if (++n === calmAfter) { await page.eval(`localStorage.setItem('fengji.prefs', '{"motion":"calm","helped":true}')`); await page.reload(); await click('[data-do="continue"]'); assert.deepEqual(await load(), run, '刷新继续不改变状态'); }
  }
  return { run, n };
}

/** 边界局面直接写入，之后的操作仍走界面。 */
const put = async r => { await page.eval(`__put(${JSON.stringify(r)})`); await page.reload(); await click('[data-do="continue"]'); };
const enter = (type, act_, floor, ids) => { const r = newRun({ seed: '8' }); r.act = act_; r.phase = 'map'; r.map = templateMap(act_); r.events = ids || EVENT_LIST.filter(e => e.act === act_).map(e => e.id); const to = r.map.nodes.find(n => n.type === type && (!floor || n.floor === floor)); r.at = r.map.nodes.find(n => n.next.includes(to.id)).id; r.gold = 200; r.potions = ['honeydew', 'silverfizz']; return act(r, { type: 'travel', node: to.id }).run; };

const report = [];
try {
  let run;
  // 一、桌面鼠标：从空存档走完三幕胜局，途中刷新续玩。
  if (on(1)) {
  await page.size(1440, 900);
  const seed = process.env.WIN_SEED || '1012';
  const win = await drive(await start(seed), { label: 'desk', calmAfter: 90 });
  assert.equal(win.run.result, 'win');
  await page.wait('document.querySelector(".over.win")');
  await audit('desk-over'); await snap('desk-over');
  await page.reload();
  assert.ok(await page.eval('!document.body.textContent.includes("继续航程")'), '终局后不能再继续');
  report.push(`桌面三幕胜局：种子 ${seed}，${win.n} 步，生命 ${win.run.hp}/${win.run.maxHp}`);
  }

  // 禾铃同样从选角开始，打完三幕。
  if (on(2)) {
  await page.size(1440, 900);
  const ling = await drive(await start(process.env.LING_SEED || '1004', 'ling'), { label: 'desk-ling', calmAfter: 120 });
  assert.equal(ling.run.result, 'win');
  await page.wait('document.querySelector(".over.win")'); await audit('desk-ling-over'); await snap('desk-ling-over');
  assert.ok(await page.eval('document.querySelector(".sign").textContent.includes("禾铃")'));
  report.push(`桌面禾铃三幕胜局：种子 ${ling.run.seed}，${ling.n} 步，生命 ${ling.run.hp}/${ling.run.maxHp}`);
  }

  // 二、竖屏触屏：只结束回合直到失败，再用同一种子重开并打一场。
  if (on(3)) {
  await page.size(390, 844, true);
  run = await start('5');
  const lose = await drive(run, { label: 'lose', choose: r => (r.phase === 'combat' ? { type: 'endTurn' } : decide(r)) });
  assert.equal(lose.run.result, 'lose');
  await page.wait('document.querySelector(".over.lose")');
  await audit('phone-over'); await snap('phone-over');
  await click('[data-do="retry"]');
  await page.wait('document.querySelector(".mapscreen")');
  run = await load();
  assert.equal(run.seed, '5'); assert.equal(run.hp, CHARACTERS.lan.hp); assert.equal(run.result, null);
  report.push(`竖屏失败后同种重开：种子 5，第 ${lose.run.floor} 层失败，来源 ${lose.run.stats.lastHit.source}`);
  const phone = await drive(run, { label: 'phone', until: r => r.act > 1 });
  assert.equal(phone.run.act, 2);
  report.push(`竖屏触屏走完第一幕：${phone.n} 步`);
  // 禾铃在竖屏战败，同种重开仍是禾铃。
  const wilt = await drive(await start('5', 'ling'), { label: 'phone-ling', choose: r => (r.phase === 'combat' && !r.combat.pending ? { type: 'endTurn' } : decide(r)) });
  assert.equal(wilt.run.result, 'lose');
  await page.wait('document.querySelector(".over.lose")'); await audit('phone-ling-over');
  await click('[data-do="retry"]'); await page.wait('document.querySelector(".mapscreen")');
  run = await load(); assert.equal(run.char, 'ling'); assert.equal(run.hp, CHARACTERS.ling.hp); assert.equal(run.seed, '5');
  const sprout = await drive(run, { label: 'phone-ling', until: r => r.act > 1 });
  assert.equal(sprout.run.act, 2);
  report.push(`竖屏禾铃战败后同种重开，再走完第一幕：${sprout.n} 步`);
  }

  // 手机也各走完一整条三幕胜局：岚沐竖屏、禾铃横屏，全程单指点按。
  for (const [char, sd, w, h] of [on(4) && ['lan', '1012', 390, 844], on(5) && ['ling', '1004', 844, 390]].filter(Boolean)) {
    await page.size(w, h, true);
    const full = await drive(await start(sd, char), { label: `touch-${char}`, calmAfter: 1 });
    assert.equal(full.run.result, 'win'); await page.wait('document.querySelector(".over.win")'); await audit(`touch-${char}-over`);
    report.push(`${w}×${h} 触屏三幕胜局：${char === 'lan' ? '岚沐' : '禾铃'}，种子 ${sd}，${full.n} 步，生命 ${full.run.hp}/${full.run.maxHp}`);
  }
  // 桌面战败后同种重开。
  if (on(6)) {
  await page.size(1280, 720);
  const sunk = await drive(await start('5', 'ling'), { label: 'desk-lose', choose: r => (r.phase === 'combat' && !r.combat.pending ? { type: 'endTurn' } : decide(r)), calmAfter: 1 });
  assert.equal(sunk.run.result, 'lose'); await page.wait('document.querySelector(".over.lose")'); await click('[data-do="retry"]'); await page.wait('document.querySelector(".mapscreen")');
  run = await load(); assert.deepEqual([run.char, run.seed, run.hp, run.result], ['ling', '5', CHARACTERS.ling.hp, null]); await drive(run, { label: 'desk-again', until: r => r.phase === 'reward' });
  report.push(`桌面战败后同种重开：第 ${sunk.run.floor} 层失败，重开后打赢第一场`);
  }

  // 三、连点与刷新。
  if (on(7)) {
  await page.size(390, 844, true);
  run = (await drive(await start('8'), { label: 'x', until: r => r.phase === 'combat' })).run;
  const rev0 = run.rev;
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
  assert.equal((await load()).rev, rev0 + 1, '取消选牌不付费');
  report.push('连点结束回合、动画中刷新、取消选牌：通过');

  // 两个真实标签页读同一段航程：旧页停止写入，只能重新读取；结算后不能复活。
  const tab = await page.open();
  await tab.size(390, 844, true); await tab.goto(site.url); await tab.click('[data-do="continue"]');
  const raw = () => page.eval('__disk()');
  let latest = await raw(), n0 = (await load()).rev;
  // 后来的一页接手，先前那页立刻停下，按什么都不会写入。
  await page.front(); await page.wait('document.querySelector("dialog[open]")?.textContent.includes("正在另一个页面")');
  await click('dialog [data-do="close"]'); await page.sleep(400); await click('.end'); await page.wait('document.querySelector("dialog[open]")?.textContent.includes("正在另一个页面")');
  assert.equal(await raw(), latest, '失去掌舵权的一页没有写入');
  await click('dialog [data-do="reread"]'); await page.sleep(500); await click('.end'); await page.wait(`__run().rev === ${n0 + 1}`); await idle(); latest = await raw(); n0++;
  await tab.front(); await tab.wait('document.querySelector("dialog[open]")?.textContent.includes("已经过时")');
  await tab.click('dialog [data-do="close"]'); await tab.sleep(400); await tab.click('.end');
  await tab.wait('document.querySelector("dialog[open]")?.textContent.includes("往前走了")');
  assert.equal(await raw(), latest, '旧页面没有写入');
  await writeFile(`${shots || '/tmp'}/phone-stale.png`, await tab.shot());
  await tab.click('dialog [data-do="reread"]'); await tab.sleep(500); await tab.click('.end'); await tab.wait(`__run().rev === ${n0 + 1}`);
  await page.front(); await page.wait('document.querySelector("dialog[open]")?.textContent.includes("已经过时")');
  assert.equal((await load()).rev, n0 + 1, '重新读取后可以继续');
  await click('dialog [data-do="reread"]'); await click('[data-do="menu"]'); await click('dialog [data-do="abandonAsk"]'); await click('dialog [data-do="sheetConfirm"]');
  await page.wait('document.querySelector(".over.lose")'); latest = await raw();
  await tab.front(); await tab.wait('document.querySelector("dialog[open]")?.textContent.includes("已经在别的页面结算")');
  await tab.click('dialog [data-do="close"]'); await tab.sleep(400); await tab.click('.end'); await tab.sleep(200);
  assert.equal(await raw(), latest, '结算后的航程不会被旧页面恢复');
  assert.deepEqual(tab.errors, []); await tab.cmd('Page.close'); await page.front();
  report.push('双标签页：旧页拒写、重新读取后继续、结算后不能复活：通过');

  // 药水满槽替换、取消交易、买风瓶、丢弃：边界局面直接写入，操作仍走界面。

  // 每张牌的原版与升级版、每瓶药水都真的选中一次：说明栏要写出推演，打出键要在。
  {
    const field = char => { const r = newRun({ seed: '8', char }); Object.assign(r, { phase: 'map', map: templateMap(1), events: [], enc: { queue: [2], last: null, elites: [] } }); const f = act(r, { type: 'travel', node: '1-1-m' }).run; Object.assign(f.combat, { energy: 9, [char === 'lan' ? 'color' : 'buds']: 5 }); f.combat.enemies.forEach(e => { e.poison = 2; }); return f; };
    const calm = `localStorage.setItem('fengji.prefs', '{"motion":"calm","helped":true}')`;
    let cards = 0, vials = 0;
    await page.size(1440, 900); await page.eval(calm);
    for (const char of ['lan', 'ling']) {
      const all = Object.values(CARDS).filter(c => c.pool === char || c.pool === 'shared').flatMap(c => (c.rarity === 'temp' ? [[c.id, false]] : [[c.id, false], [c.id, true]]));
      for (let i = 0; i < all.length; i += 8) {
        const f = field(char); f.combat.hand = all.slice(i, i + 8).map(([id, up]) => ({ uid: f.nextUid++, id, up, src: null })); await put(f);
        for (const k of f.combat.hand) {
          await click(`.hand .card[data-uid="${k.uid}"]`); const say = await page.eval('document.querySelector(".strip .calc")?.textContent ?? ""');
          assert.ok(say.length > 3 && !/undefined|NaN/.test(say), `${CARDS[k.id].name}${k.up ? '+' : ''}：${say}`); assert.ok(await page.eval('!!document.querySelector(".strip .plan:not(.now)")'), CARDS[k.id].name);
          assert.deepEqual(page.errors, [], CARDS[k.id].name); await click('.strip [data-do="cancel"]'); cards++;
        }
      }
      for (const id of Object.keys(POTIONS)) { const f = field(char); f.hp = 30; f.potions = [id, null]; await put(f); await click('.top .slot[data-slot="0"]'); assert.ok((await page.eval('document.querySelector(".strip .calc").textContent')).length > 2, id); assert.deepEqual(page.errors, [], id); vials++; }
      // 会生成临时牌的两张，从选中到打出走完整个流程。
      const f = field(char), k = f.combat.hand[0]; k.id = char === 'lan' ? 'shuttlebox' : 'seedpack'; await put(f); await click(`.hand .card[data-uid="${k.uid}"]`);
      assert.match(await page.eval('document.querySelector(".strip .calc").textContent'), char === 'lan' ? /彩羽签 \+2/ : /蜜露瓣 \+2/);
      await click('.strip [data-do="confirm"]'); await idle(); assert.deepEqual(await load(), act(f, { type: 'play', uid: k.uid, target: f.combat.enemies[0].uid }).run);
    }
    assert.equal(cards, 2 * (72 + 8) + 2, '两名角色各自的牌加公用牌，原版与升级版，外加两张临时牌');
    report.push(`逐张选中：牌 ${cards} 次、药水 ${vials} 次，都有推演和打出键，生成临时牌的两张实打通过`); await page.size(390, 844, true);
  }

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
  run = enter('event', 1, 0, ['twins']);
  await put(run);
  await click('[data-option="bottle"]'); await click('dialog [data-do="close"]');
  assert.deepEqual(await load(), run, '取消买风瓶不扣钱');
  await click('[data-option="bottle"]'); await click('dialog [data-do="pickPotion"][data-index="2"]'); await click('dialog [data-do="pickSlot"][data-slot="0"]');
  now = await load();
  assert.equal(now.gold, 165); assert.equal(now.potions[0], run.event.roll.potions[2]);
  await put(run); await click('[data-do="leaveEvent"]');
  assert.equal((await load()).gold, 200); assert.equal((await load()).phase, 'map');
  report.push('满槽替换、取消交易、丢弃药水、买风瓶与无损离开：通过');

  // 第 2 轮的选牌与交付：取消不付费，多选、换药、金笺升级。
  run = enter('event', 2, 0, ['flowerclock']);
  await put(run);
  const [u1, u2, u3] = [run.deck[0].uid, run.deck[4].uid, run.deck[8].uid];
  await click('[data-option="rewind"]'); await click(`dialog [data-uid="${u1}"]`); await audit('花钟选牌'); await snap('phone-pick2');
  assert.ok(await page.eval('document.querySelector("dialog footer [data-do=sheetConfirm]").disabled'), '只选一张不能确认');
  await click('dialog [data-do="close"]');
  assert.deepEqual(await load(), run, '取消花钟不失血');
  await click('[data-option="rewind"]');
  for (const u of [u1, u2, u3, u1, u3]) await click(`dialog [data-uid="${u}"]`);
  await click('dialog [data-do="sheetConfirm"]');
  now = await load();
  assert.equal(now.hp, run.hp - 9); assert.deepEqual(now.deck.filter(c => c.up).map(c => c.uid), [u2, u3]);
  run = enter('event', 2, 0, ['lampbreeze']);
  await put(run);
  await click('[data-option="lend"]'); await click('dialog [data-slot="1"]');
  now = await load();
  assert.deepEqual(now.potions, ['honeydew', null]); assert.equal(now.relics.length, 2);
  const deliver = (kind, nodes) => { const r = newRun({ seed: '8' }); Object.assign(r, { phase: 'map', map: templateMap(1), at: '1-8-l', charter: { kind, nodes, state: 'open' } }); r.deck.push({ uid: r.nextUid++, id: 'ribbon', up: false }); return act(r, { type: 'travel', node: '1-9-m' }).run; };
  run = deliver('gold', ['1-4-r']);
  await put(run); await audit('委托交付'); await snap('phone-delivery');
  await click('[data-do="deliver"]'); await click('dialog [data-do="close"]');
  assert.deepEqual(await load(), run, '取消选牌不消耗委托');
  await click('[data-do="deliver"]'); await click(`dialog [data-uid="${run.deck.at(-1).uid}"]`); await click('dialog [data-do="sheetConfirm"]');
  now = await load();
  assert.equal(now.deck.at(-1).up, true); assert.equal(now.charter.state, 'done');
  await page.reload(); await click('[data-do="continue"]'); assert.deepEqual(await load(), now, '交付后刷新不重复结算');
  await click('[data-do="leaveDelivery"]'); assert.equal((await load()).phase, 'rest');
  await put(deliver('plain', ['1-1-m'])); assert.ok(await page.eval('document.body.textContent.includes("委托没赶上")'));
  report.push('多选升级、交出药水、金笺交付、错过委托，取消均不付费：通过');

  // 温棚换气：看过牌才选弃牌，刷新不变，其他操作一律被拒，选完一次结清。
  const greenhouse = () => {
    const r = newRun({ seed: '8', char: 'ling' });
    Object.assign(r, { phase: 'map', map: templateMap(1), potions: ['honeydew', null], hp: 50 });
    const b = act(r, { type: 'travel', node: '1-1-m' }).run;
    b.combat.hand[0] = { ...b.combat.hand[0], id: 'airing', up: true };
    b.combat.buds = 2;
    return b;
  };
  run = greenhouse();
  await put(run); await page.sleep(500);
  await click(`.hand .card[data-uid="${run.combat.hand[0].uid}"]`); await audit('温棚换气选中'); await click('.strip [data-do="confirm"]');
  let want = act(run, { type: 'play', uid: run.combat.hand[0].uid, target: run.combat.enemies[0].uid }).run;
  await page.wait(`__run()?.rev === ${want.rev}`);
  await page.sleep(500);
  now = await load();
  assert.deepEqual(now.combat.pending.hand, want.combat.pending.hand); assert.equal(now.combat.energy, 3, '选完前不扣能量');
  await audit('续选弃牌'); await snap('phone-choice');
  await click('.end'); await click('.mailbox'); await click('.top .slot[data-slot="0"]'); await click('.piles [data-pile="draw"]'); await click('dialog [data-do="close"]');
  assert.ok(await page.eval('document.querySelector(".strip [data-do=confirm]").disabled'), '没选牌不能确认');
  assert.deepEqual(await load(), now, '续选期间其他操作无效');
  await page.reload(); await click('[data-do="continue"]'); await page.sleep(500);
  assert.deepEqual(await load(), now, '刷新后仍是原来的牌');
  assert.equal(await page.eval('document.querySelectorAll(".hand .card").length'), now.combat.pending.hand.length);
  const drop = now.combat.pending.hand.at(-1).uid;
  await click(`.hand .card[data-uid="${drop}"]`); await audit('续选已选'); await snap('phone-choice-picked'); await click('.strip [data-do="confirm"]');
  want = act(now, { type: 'choose', uid: drop }).run;
  await page.wait(`__run()?.rev === ${want.rev}`);
  assert.deepEqual(await load(), want); assert.equal(want.combat.energy, 2); assert.equal(want.combat.buds, 4);
  await page.sleep(700); await audit('芽灯将满'); await snap('phone-ripe');
  assert.ok(await page.eval('document.querySelector(".colors").textContent.includes("回合末开花")'));
  report.push('强制续选：选前不扣费、刷新不变、其他操作被拒、选后一次结清：通过');

  // 三幕双敌与首领变招，从界面打出越线的一击。
  for (const n of [1, 2, 3]) {
    for (const g of [2, 3]) {
      const r = newRun({ seed: '8' });
      Object.assign(r, { act: n, phase: 'map', map: templateMap(n), events: [], enc: { queue: [g], last: null, elites: [] } });
      run = act(r, { type: 'travel', node: `${n}-1-m` }).run;
      await put(run); await page.sleep(500); await audit(`第 ${n} 幕双敌 ${g}`); await snap(`phone-duo-${n}-${g}`);
      const card = run.combat.hand.find(k => needsTarget(CARDS[k.id])), second = run.combat.enemies[1];
      await click(`.hand .card[data-uid="${card.uid}"]`); await click(`.foe[data-who="${second.uid}"] .fig`);
      await page.wait(`__run()?.rev === ${run.rev + 1}`);
      now = await load();
      assert.equal(now.combat.enemies[0].hp, run.combat.enemies[0].hp); assert.ok(now.combat.enemies[1].hp < second.hp, '打中第二个敌人');
      await page.sleep(500); await page.sleep(400); await click('.end'); await page.wait(`__run()?.rev === ${run.rev + 2}`); await idle();
    }
    const r = newRun({ seed: '8' });
    Object.assign(r, { act: n, phase: 'map', map: templateMap(n), events: [], at: `${n}-9-m` });
    run = act(r, { type: 'travel', node: `${n}-10-m` }).run;
    const boss = run.combat.enemies[0], line = Math.floor(boss.maxHp / 2);
    boss.hp = line + 1; boss.block = 0;
    run.combat.hand[0] = { ...run.combat.hand[0], id: 'shuttle' };
    await put(run);
    await click(`.hand .card[data-uid="${run.combat.hand[0].uid}"]`); await click('.strip [data-do="confirm"]');
    await page.wait(`__run()?.rev === ${run.rev + 1}`);
    now = await load();
    assert.equal(now.combat.enemies[0].pending, true); assert.equal(now.combat.enemies[0].move, boss.move, '已公开的行动不变');
    await page.sleep(900); await audit(`第 ${n} 幕首领将变招`);
    await click('.intent'); await audit(`第 ${n} 幕首领详情`); await snap(`phone-boss-${n}-info`); await click('dialog [data-do="close"]');
    await page.reload(); await click('[data-do="continue"]'); assert.deepEqual(await load(), now, '越线后刷新不变');
    await page.sleep(500); await click('.end'); await page.wait(`__run()?.rev === ${run.rev + 2}`); await idle(); await page.sleep(900);
    now = await load();
    assert.equal(now.combat.enemies[0].phase, 1); assert.equal(now.combat.enemies[0].move, 0);
    await audit(`第 ${n} 幕首领变招后`); await snap(`phone-boss-${n}-phase2`);
    await page.size(1440, 900); await page.sleep(300); await audit(`第 ${n} 幕首领变招后桌面`); await snap(`desk-boss-${n}-phase2`); await page.size(390, 844, true);
  }
  report.push('三幕双敌选目标、首领越线与变招：通过');

  // 遗物集齐后商店显示售罄，航标影响可读。
  run = newRun({ seed: '8' });
  Object.assign(run, { phase: 'map', map: templateMap(1), at: '1-3-l', gold: 500, relics: RELIC_LIST.filter(r => r.id !== 'earpot').map(r => ({ id: r.id })) });
  await put(act(run, { type: 'travel', node: '1-4-l' }).run); await audit('遗物售罄');
  assert.equal(await page.eval('[...document.querySelectorAll("[data-do=buyRelic]")].filter(b => b.disabled && b.textContent.includes("售罄")).length'), 2);
  report.push('遗物集齐后商店售罄：通过');

  // 四、损坏存档给出提示，且可以重新出发。
  await page.eval(`localStorage.clear(); localStorage.setItem('fengji.run', '{"v":1,"run":{"v":1}}')`);
  await page.reload();
  assert.ok(await page.eval('document.body.textContent.includes("读不出来")'));
  await snap('phone-broken');
  // 几种曾经能通过校验的损坏内容：标题页照常，原文不动。
  for (const [name, patch] of [['幕为小数', 'r.act = 1.5'], ['空奖励', 'r.phase = "reward", r.reward = {}'], ['生命为零', 'r.hp = 0'], ['注入', 'r.floor = "<img src=x onerror=window.__bad=1>"']]) {
    await page.eval(`(() => { const r = ${JSON.stringify(newRun({ seed: '8' }))}; ${patch}; __put(r); })()`);
    const text = await page.eval('__disk()');
    await page.reload();
    assert.ok(await page.eval('document.body.textContent.includes("读不出来") && !document.querySelector("[data-do=continue]") && !window.__bad'), name);
    assert.equal(await page.eval('__disk()'), text, `${name}：原文保留`);
  }
  report.push('损坏存档：标题页无异常，不执行存档文字，原文保留：通过');
  }

  // 五、各视口布局。
  for (const [w, h, touch] of [...(on(8) ? [[1440, 900], [1280, 720]] : []), ...(on(9) ? [[360, 800, true], [390, 844, true]] : []), ...(on(10) ? [[844, 390, true], [740, 360, true]] : [])]) {
    await page.size(w, h, touch);
    const name = `${w}x${h}`;
    await start('1000');
    await page.goto(site.url); await audit(`${name}-标题`);
    assert.deepEqual(await page.eval(`(() => { const t = document.querySelector('.ticket').getBoundingClientRect(), h = document.querySelector('.title h1').getBoundingClientRect(), hit = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); return [...document.querySelectorAll('.station, .ship')].filter(e => { const r = e.getBoundingClientRect(); return r.left < -2 || r.right > innerWidth + 20 || r.top < -8 || hit(r, t) > r.width * r.height * .3 || hit(r, h) > r.width * r.height * .3; }).map(e => e.getAttribute('class')); })()`), [], `${name} 标题的风站与船应可见`); await snap(`${name}-title`);
    await click('[data-do="select"]'); await audit(`${name}-选角`); await snap(`${name}-select`);
    await click('[data-char="ling"]'); await audit(`${name}-选角禾铃`); await snap(`${name}-select-ling`); await click('[data-do="viewStarter"]'); await audit(`${name}-禾铃起始牌组`); await click('dialog .card[data-up="0"]'); assert.ok(await page.eval('!document.querySelector("dialog h2").textContent.includes("已升级")'), '未升级的牌不标已升级'); await audit(`${name}-卡牌详情`); await click('dialog [data-do="close"]'); await click('[data-char="lan"]');
    await page.eval(`document.querySelector('#seed').value = '1000'`);
    await click('[data-do="begin"]'); await click('dialog [data-do="sheetConfirm"]');
    await page.wait('document.querySelector(".mapscreen")'); await audit(`${name}-委托`); await snap(`${name}-charter`);
    await click('[data-kind="gold"]'); await page.wait('document.querySelector(".mapscreen:not(.choosing)")'); await click('[data-node="1-1-m"]'); await audit(`${name}-航线`); await snap(`${name}-map`);
    run = await load();
    // 直接写入边界局面：双敌、10 张手牌、多状态、满药水。
    run = act(run, { type: 'charter', kind: 'gold' }).run;
    run = act(run, { type: 'travel', node: '1-1-m' }).run;
    const c = run.combat;
    c.enemies.push({ ...structuredClone(c.enemies[0]), uid: run.nextUid++, id: 'tideidol', hp: ENEMIES.tideidol.hp, maxHp: ENEMIES.tideidol.hp, move: 2, str: 2, vuln: 2, weak: 1, block: 12, poison: 5 });
    while (c.hand.length < 10) c.hand.push({ uid: run.nextUid++, id: ['sevenwindow', 'sixshears', 'longday', 'kitedock', 'bluesail'][c.hand.length % 5], up: c.hand.length % 2 === 0, src: null });
    Object.assign(c.player, { str: 3, dex: 2, weak: 2, vuln: 1, poison: 3, block: 14 });
    Object.assign(c, { energy: 4, color: 5 });
    run.potions = ['emberwash', 'silverfizz'];
    await page.eval(`__put(${JSON.stringify(run)})`);
    await page.reload(); await click('[data-do="continue"]'); await page.sleep(700);
    await audit(`${name}-双敌满手`); await snap(`${name}-crowd`);
    const target = c.hand.find(k => k.id === 'sevenwindow');
    await click(`.hand .card[data-uid="${target.uid}"]`); await audit(`${name}-选中`); await snap(`${name}-aim`);
    await click(`.foe[data-who="${c.enemies[1].uid}"] .fig`);
    await page.wait(`__run()?.rev === ${run.rev + 1}`);
    await page.sleep(900);
    await click('.intent'); await audit(`${name}-敌人详情`); await click('dialog [data-do="close"]');
    await click(await page.eval('getComputedStyle(document.querySelector(".relicbag")).display !== "none"') ? '.relicbag' : '.relic'); await audit(`${name}-遗物`); await click('dialog [data-do="close"]');
    // 全部 74 张牌的原版与升级版，逐一检查手牌和牌册两种尺寸下牌文、牌名是否放得下。
    const tight = await page.eval(`(async () => {
      const { CARDS } = await import('./src/data/cards.js'), { cardHtml } = await import('./src/ui/view.js'), bad = [];
      const app = document.querySelector('#app'), keep = app.innerHTML;
      for (const kind of ['hand', 'cards', 'cards mini']) {
        const box = document.createElement('section'); box.className = kind === 'hand' ? 'combat' : '';
        box.style.cssText = 'position:fixed;inset:0;overflow:auto;display:block;visibility:hidden';
        box.innerHTML = '<div class="' + kind + '" style="flex-wrap:wrap;height:auto">' + Object.values(CARDS).flatMap(c => (c.rarity === 'temp' ? [false] : [false, true]).map(up => cardHtml({ id: c.id, up, ...(kind === 'hand' ? { letter: true } : {}) }))).join('') + '</div>';
        document.body.append(box);
        for (const el of box.querySelectorAll('.card')) {
          el.style.transform = 'none';
          const text = el.querySelector('.ctext'), r = document.createRange(); r.selectNodeContents(text);
          const floor = el.getBoundingClientRect().bottom - 6, over = r.getBoundingClientRect().bottom - floor, title = el.querySelector('.cname');
          if (over > 2) bad.push(kind + ' ' + title.textContent + ' 超出 ' + over.toFixed(1));
          // 攻击牌两侧的骑缝口不能咬到字。
          if (el.matches('.t-attack')) { const p = el.querySelector('.paper').getBoundingClientRect(), y = p.top + p.height * parseFloat(getComputedStyle(el).getPropertyValue('--nick')) / 100; if ([...r.getClientRects()].some(q => q.top + 2 < y + 3 && q.bottom - 2 > y - 3 && (q.left < p.left + 4 || q.right > p.right - 4))) bad.push(kind + ' 骑缝口压字 ' + title.textContent); }
          const word = document.createRange(); word.selectNode(title.firstChild); if (word.getBoundingClientRect().right > el.getBoundingClientRect().right - 4) bad.push(kind + ' 牌名过长 ' + title.textContent);
        }
        box.remove();
      }
      return bad; })()`);
    assert.deepEqual(tight, [], `${name} 牌面放不下`);
    await click('[data-do="menu"]'); await audit(`${name}-菜单`);
    await click('dialog [data-do="help"]'); await audit(`${name}-小抄`); await click('dialog [data-do="close"]');
    // 禾铃：选角、双敌满手、芽灯满、能力与多状态同屏。
    const garden = newRun({ seed: '1000', char: 'ling' });
    Object.assign(garden, { phase: 'map', map: templateMap(2), act: 2, events: [], enc: { queue: [2], last: null, elites: [] }, potions: ['wisteria', 'snowplume'] });
    const g = act(garden, { type: 'travel', node: '2-1-m' }).run, gc = g.combat;
    while (gc.hand.length < 10) gc.hand.push({ uid: g.nextUid++, id: ['veinrub', 'petalrise', 'glassroots', 'lampmoth', 'airing'][gc.hand.length % 5], up: gc.hand.length % 2 === 0, src: null });
    Object.assign(gc, { energy: 4, buds: 6, powers: [{ uid: g.nextUid++, id: 'vinecabin', up: false, turnUses: 0 }] });
    Object.assign(gc.player, { str: 2, dex: 1, weak: 1, vuln: 2, poison: 4, block: 23 });
    Object.assign(gc.enemies[0], { poison: 12, weak: 2, vuln: 1 }); Object.assign(gc.enemies[1], { poison: 7, str: 2 });
    await put(g); await page.sleep(700); await audit(`${name}-禾铃双敌满手`); await snap(`${name}-ling-crowd`);
    await click(`.hand .card[data-uid="${gc.hand.find(k => k.id === 'veinrub').uid}"]`); await audit(`${name}-禾铃选中`); await snap(`${name}-ling-aim`);
    await click('.strip [data-do="cancel"]');
    const vent = gc.hand.find(k => k.id === 'airing'); gc.hand = gc.hand.slice(0, 8).filter(k => k !== vent).concat(vent);
    await put(act(g, { type: 'play', uid: vent.uid }).run); await page.sleep(700); await audit(`${name}-禾铃续选`); await snap(`${name}-ling-choice`);
    // 首领奖励、商店和长事件。
    const loot = structuredClone(run);
    Object.assign(loot, { phase: 'reward', combat: null, reward: { kind: 'boss', gold: 50, cards: ['clearsign', 'thousandsails', 'starrite'].map(id => ({ id, up: false })), relics: ['tidemast', 'moongovernor', 'dawnport'], potion: null } });
    { const m = templateMap(1); Object.assign(loot, { map: m, at: '1-10-m', floor: 10, charter: null }); loot.path.push({ act: 1, floor: 10, id: '1-10-m', type: 'boss', foes: ['organship'], hp: 60, turns: 7, receives: 3, taken: 9, healed: 0, mended: 0, end: 51, net: -9 }); }
    await put(loot); await audit(`${name}-首领奖励`); await snap(`${name}-reward`);
    assert.ok(await page.eval('!document.querySelector("[data-do=takeRelic]")'), '先定稀有牌');
    await click('[data-do="skipCard"]'); await page.wait('document.querySelector("[data-do=takeRelic]")'); await page.reload(); await click('[data-do="continue"]');
    assert.ok(await page.eval('!document.querySelector("[data-do=takeCard]") && document.querySelectorAll("[data-do=takeRelic]").length === 3'), '刷新后停在第二步'); await audit(`${name}-首领航标`); await snap(`${name}-reward-2`);
    await click('[data-do="skipRelic"]'); assert.equal((await load()).reward.relicDone, 'skip');
    // 三幕地标都落在画面里，不靠整图裁切。
    for (const n of [1, 2, 3]) {
      const v = newRun({ seed: '8' }); Object.assign(v, { act: n, phase: 'map', map: templateMap(n), events: [], enc: { queue: [2], last: null, elites: [] } });
      await put(act(v, { type: 'travel', node: `${n}-1-m` }).run); await page.sleep(500);
      const lost = await page.eval(`(() => { const s = document.querySelector('.stage').getBoundingClientRect(); return [...document.querySelectorAll('.scene .isle')].filter(e => { const r = e.getBoundingClientRect(), w = Math.min(r.right, s.right) - Math.max(r.left, s.left), h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top); return !(e.naturalWidth && w > r.width * .3 && h > r.height * .5); }).length + '/' + document.querySelectorAll('.scene .isle').length; })()`);
      assert.ok(Number(lost.split('/')[0]) <= 2 && Number(lost.split('/')[1]) >= 3, `${name} 第 ${n} 幕地标出屏 ${lost}`);
      assert.ok(await page.eval(`(() => { const e = [...document.querySelectorAll('.scene .isle')].find(x => x.src.includes('0 -6 360 430')).getBoundingClientRect(); return e.left >= 0 && e.right <= innerWidth && e.width > 60; })()`), `${name} 第 ${n} 幕风站完整可见`);
      await snap(`${name}-act${n}`);
      if (n === 1) { await page.eval(`document.body.classList.add('calm'); document.documentElement.style.filter = 'grayscale(1)'`); await snap(`${name}-gray`); }
    }
    await put(enter('shop', 1)); await audit(`${name}-商店`); await snap(`${name}-shop`);
    await put(enter('event', 3, 0, ['returnticket'])); await audit(`${name}-事件`); await snap(`${name}-event`);
  }
  if (on(8) || on(9) || on(10)) report.push(`${['桌面', '竖屏', '横屏'].filter((_, i) => on(8 + i)).join('、')}视口的标题、双角色选角、全部牌面、禾铃双敌与续选、委托、航线、双敌满手战斗、卡牌与敌人详情、遗物、首领奖励、商店、事件、菜单与小抄：无溢出、无遮挡`);

  const outside = page.requests.filter(u => !u.startsWith(site.url) && !u.startsWith('data:') && u !== 'about:blank');
  assert.deepEqual(outside, [], '零站外请求');
  assert.deepEqual(page.errors, [], '零未处理异常');
  report.push('站外请求 0，页面异常 0');
  console.log(report.map(r => `通过｜${r}`).join('\n'));
} catch (e) {
  console.log(report.map(r => `通过｜${r}`).join('\n'));
  console.error('失败｜', e.message, page.errors);
  await page.shot().then(b => writeFile(`${shots || '/tmp'}/fail.png`, b), () => console.error('失败时的截图也没有取到'));
  process.exitCode = 1;
} finally {
  await page.close();
  site.close();
}
