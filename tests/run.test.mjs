// 整局流程。交易与事件的算术用固定的角色生命（76 与 70）核对，现行生命见 balance.test.mjs。
import './patches/foes6.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, charterOpen, drawCardOffer, newRun, optionBlocked, pickReason, removePrice, sleepAmount } from '../src/core/run.js';
import { allRoutes, buildMap, mapFault, templateMap } from '../src/core/map.js';
import { CARDS, PERMANENT, pool } from '../src/data/cards.js';
import { ENEMY_LIST, GROUPS } from '../src/data/enemies.js';
import { RELIC_LIST } from '../src/data/relics.js';
import { POTION_LIST } from '../src/data/potions.js';
import { EVENTS, EVENT_LIST } from '../src/data/events.js';
import { Store } from '../src/save.js';
import { validateRun } from '../src/validate.js';
import { playRun } from './simulate.mjs';

const eq = assert.equal;
const ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${a.type}: ${r.error}`); return r.run; };
const no = (run, a) => { const before = JSON.stringify(run); const r = act(run, a); assert.ok(!r.ok); eq(JSON.stringify(r.run), before); return r.error; };
const fakeStorage = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
/** 把一局直接放到指定类型的节点门口。 */
const at = (type, patch = {}, actNo = 1) => {
  const run = Object.assign(newRun({ seed: 's' }), { act: actNo, map: templateMap(actNo), phase: 'map', events: EVENT_LIST.filter(e => e.act === actNo).map(e => e.id) }, patch);
  const node = run.map.nodes.find(n => n.type === type);
  run.at = run.map.nodes.find(n => n.next.includes(node.id))?.id ?? null;
  return ok(run, { type: 'travel', node: node.id });
};

/** 直接进入指定事件。 */
const event = (id, patch = {}) => at('event', { events: [id], ...patch }, EVENTS[id].act);

test('内容数量：72 种永久牌、2 种临时牌、18 遗物、8 药水、21 敌人、9 事件', () => {
  eq(PERMANENT.length, 72); eq(Object.keys(CARDS).length, 74); eq(RELIC_LIST.length, 18); eq(POTION_LIST.length, 8);
  eq(ENEMY_LIST.length, 21); eq(EVENT_LIST.length, 9);
  const n = (p, r) => pool(p, r).length;
  for (const who of ['lan', 'ling']) assert.deepEqual(['basic', 'common', 'fine', 'rare', 'temp'].map(r => n(who, r)), [4, 12, 10, 6, 1]);
  assert.deepEqual(['common', 'fine', 'rare'].map(r => n('shared', r)), [3, 3, 2]);
});

test('1000 个种子的三幕随机地图全部合规，固定模板触发率低于 5%', () => {
  let fixed = 0, mids = 0;
  for (let i = 0; i < 1000; i++) {
    const run = newRun({ seed: `map-${i}` });
    for (const n of [1, 2, 3]) {
      const map = n === 1 ? run.map : buildMap(run, n);
      eq(mapFault(map), null, `种子 map-${i} 第 ${n} 幕`);
      if (map.fixed) fixed++;
      for (let f = 2; f <= 8; f++) {
        const row = map.nodes.filter(x => x.floor === f);
        assert.ok(row.length >= 2 && row.length <= 3);
        if (row.length === 3) mids++;
        assert.ok(row.every(x => x.next.length && map.nodes.some(y => y.floor === f - 1 && y.next.includes(x.id))));
        // 航线不互相穿过。
        const at_ = id => 'lmr'.indexOf(id.at(-1));
        row.forEach(a => row.forEach(b => a.next.forEach(p => b.next.forEach(q => assert.ok((at_(a.id) - at_(b.id)) * (at_(p) - at_(q)) >= 0)))));
      }
    }
  }
  assert.ok(fixed / 3000 < 0.05, `固定模板 ${fixed}/3000`);
  assert.ok(mids > 6000);
});

test('固定双线地图满足路线约束', () => {
  for (const n of [1, 2, 3]) {
    const map = templateMap(n), routes = allRoutes(map);
    assert.ok(routes.some(r => !r.some(x => x.type === 'elite')) && routes.some(r => r.some(x => x.type === 'elite')));
    for (const r of routes) {
      const count = t => r.filter(x => x.type === t).length;
      eq(r.length, 10);
      assert.ok(count('normal') >= 3 && count('shop') >= 1 && count('shop') <= 2 && count('elite') <= 2);
      assert.ok(!r.some((x, i) => i && x.type === r[i - 1].type && ['rest', 'elite'].includes(x.type)));
    }
    assert.ok(map.nodes.every(x => x.floor === 1 || map.nodes.some(y => y.next.includes(x.id))));
  }
});

test('起始状态与不可达节点', () => {
  const run = newRun({ seed: 'a' });
  eq(run.gold, 88); eq(run.hp, 76); eq(run.deck.length, 10); eq(run.potions.length, 2);
  no(run, { type: 'travel', node: '1-1-m' });
  no(run, { type: 'charter', kind: 'toString' });
  const sailing = ok(run, { type: 'charter', kind: 'plain' });
  no(sailing, { type: 'charter', kind: 'gold' });
  no(sailing, { type: 'travel', node: '1-5-l' });
  no(run, { type: 'leaveShop' });
});

test('同种子同动作结果一致，旧版本输入被拒绝', () => {
  const go = () => ok(ok(newRun({ seed: 'same' }), { type: 'charter', kind: 'gold' }), { type: 'travel', node: '1-1-m' });
  assert.deepEqual(go(), go());
  const run = go();
  const a = { type: 'endTurn', rev: run.rev };
  const next = ok(run, a);
  assert.match(no(next, a), /已经处理/);
});

test('牌奖三张互不重复，且不出基础牌', () => {
  const run = newRun({ seed: 'offer' });
  for (let i = 0; i < 500; i++) {
    run.act = 1 + (i % 3);
    const w = [[65, 30, 5], [35, 50, 15], [0, 0, 100]][i % 3];
    const offer = drawCardOffer(run, w);
    eq(new Set(offer.map(c => c.id)).size, 3);
    assert.ok(offer.every(c => !['basic', 'temp'].includes(CARDS[c.id].rarity)));
    if (i % 3 === 2) assert.ok(offer.every(c => CARDS[c.id].rarity === 'rare'));
    if (run.act === 1) assert.ok(offer.every(c => !c.up));
  }
});

test('交易验算：88 金买折扣牌再删牌余 4 金', () => {
  let run = at('shop');
  eq(run.shop.cards.length, 5); eq(new Set(run.shop.cards.map(c => c.id)).size, 5); eq(run.shop.cards.filter(c => c.sale).length, 1);
  Object.assign(run.shop.cards[0], { price: Math.floor(42 * 0.7), sale: true });
  run = ok(run, { type: 'buyCard', index: 0 });
  eq(run.gold, 59);
  no(run, { type: 'buyCard', index: 0 });
  run = ok(run, { type: 'removeCard', uid: run.deck[0].uid });
  eq(run.gold, 4); eq(run.deck.length, 10); eq(removePrice(run), 75);
  no(run, { type: 'removeCard', uid: run.deck[0].uid });
  no(run, { type: 'buyPotion', index: 0 });
});

test('药水满槽必须指定替换，取消不扣钱；售罄遗物不可买', () => {
  let run = at('shop', { gold: 500, potions: ['honeydew', 'honeydew'] });
  no(run, { type: 'buyPotion', index: 0 });
  const id = run.shop.potions[0].id;
  run = ok(run, { type: 'buyPotion', index: 0, slot: 1 });
  eq(run.potions[1], id); eq(run.gold, 462);
  const full = at('shop', { gold: 500, relics: RELIC_LIST.map(r => ({ id: r.id })) });
  assert.ok(full.shop.relics.every(r => r.sold));
  no(full, { type: 'buyRelic', index: 0 });
});

test('最少保留 5 张牌', () => {
  const run = at('shop', { gold: 500 });
  run.deck.length = 5;
  assert.match(no(run, { type: 'removeCard', uid: run.deck[0].uid }), /至少保留/);
});

test('休息二选一，舷窗减半，满血禁睡', () => {
  let run = at('rest', { hp: 40 });
  eq(sleepAmount(run), 22);
  run = ok(run, { type: 'sleep' });
  eq(run.hp, 62);
  no(run, { type: 'forge', uid: run.deck[0].uid });
  run = ok(run, { type: 'leaveRest' });
  eq(run.phase, 'map');
  eq(sleepAmount(at('rest', { hp: 40, relics: [{ id: 'dawnport' }] })), 11);
  let full = at('rest');
  no(full, { type: 'sleep' }); no(full, { type: 'leaveRest' });
  full = ok(full, { type: 'forge', uid: full.deck[0].uid });
  eq(full.deck[0].up, true);
});

test('变形：基础换普通，公用牌只换公用牌', () => {
  let run = event('twins');
  eq(run.event.id, 'twins'); eq(new Set(run.event.roll.potions).size, 3);
  eq(pickReason('transform', { id: 'cornerstone' }), null);
  const uid = run.deck[0].uid;
  no(run, { type: 'event', option: 'swap', uid: -1 });
  run = ok(run, { type: 'event', option: 'swap', uid });
  eq(run.deck.length, 10); assert.ok(!run.deck.some(c => c.uid === uid));
  eq(CARDS[run.deck.at(-1).id].rarity, 'common'); eq(CARDS[run.deck.at(-1).id].pool, 'lan');
  no(run, { type: 'event', option: 'swap', uid: run.deck[0].uid });
  eq(ok(run, { type: 'leaveEvent' }).phase, 'map');
});

test('事件：买药、赌雨、观测席与直接离开', () => {
  let run = ok(event('twins'), { type: 'event', option: 'bottle', potion: 1 });
  eq(run.gold, 53); eq(run.potions[0], run.event.roll.potions[1]);
  no(event('twins', { gold: 34 }), { type: 'event', option: 'bottle', potion: 0 });
  const rain = event('rainbath');
  for (const lucky of [true, false]) {
    rain.event.roll.lucky = lucky;
    const r = ok(rain, { type: 'event', option: 'gamble' });
    eq(r.gold, lucky ? 158 : 88); eq(r.hp, lucky ? 76 : 71);
  }
  eq(ok(rain, { type: 'event', option: 'dry' }).gold, 110);
  no(event('rainbath', { hp: 5 }), { type: 'event', option: 'gamble' });
  const seat = event('observatory', { gold: 80, hp: 50 });
  const front = ok(seat, { type: 'event', option: 'front' });
  eq(front.gold, 0); eq(front.relics.length, 2);
  const back = ok(seat, { type: 'event', option: 'back' });
  eq(back.maxHp, 82); eq(back.hp, 56);
  no(event('observatory', { gold: 500, relics: RELIC_LIST.filter(r => r.rarity === 'rare').map(r => ({ id: r.id })) }), { type: 'event', option: 'front' });
  const left = ok(seat, { type: 'leaveEvent' });
  eq(left.gold, 80); eq(left.hp, 50);
});

/** 用一瓶加强过的局面快速打赢指定战斗。 */
const beat = (type, patch, actNo) => {
  const run = at(type, patch, actNo);
  run.combat.enemies.forEach(e => { e.hp = 1; });
  run.combat.hand = [{ uid: 9000, id: 'shuttle', up: false, src: null }];
  run.combat.energy = 3;
  return ok(run, { type: 'play', uid: 9000, target: run.combat.enemies[0].uid });
};

test('战利品只发一次，跳过与离开', () => {
  let run = beat('normal', { relics: [{ id: 'gullledger' }] });
  eq(run.phase, 'reward'); eq(run.gold, 88 + run.reward.gold);
  assert.ok(run.reward.gold >= 17 && run.reward.gold <= 25);
  run = ok(run, { type: 'takeCard', index: 0 });
  eq(run.deck.length, 11);
  no(run, { type: 'takeCard', index: 1 }); no(run, { type: 'skipCard' });
  run = ok(run, { type: 'leaveReward' });
  no(run, { type: 'leaveReward' });
  const elite = beat('elite');
  eq(elite.reward.relics.length, 1);
  const got = ok(elite, { type: 'takeRelic', index: 0 });
  no(got, { type: 'takeRelic', index: 0 });
  const dry = beat('elite', { relics: RELIC_LIST.map(r => ({ id: r.id })) });
  eq(dry.reward.relicGold, 45); eq(dry.gold, 88 + dry.reward.gold);
});

test('首领奖励、幕间回复与下一幕', () => {
  let run = beat('boss', { hp: 26 });
  eq(run.reward.gold, 50); eq(run.reward.relics.length, 3); eq(run.reward.cards.length, 3);
  run = ok(run, { type: 'leaveReward' });
  eq(run.phase, 'interlude'); eq(run.act, 2); eq(run.hp, 46); eq(run.charter, null);
  run = ok(run, { type: 'sail' });
  eq(run.phase, 'charter');
  no(run, { type: 'sail' });
  const end = beat('boss', {}, 3);
  eq(end.result, 'win'); eq(end.phase, 'over');
  assert.match(no(end, { type: 'travel', node: '3-1-m' }), /已经结束/);
});

test('存档往返、损坏提示、不可写', () => {
  const st = fakeStorage(), store = new Store(st);
  eq(store.load(), null);
  let run = ok(ok(newRun({ seed: 'save' }), { type: 'charter', kind: 'plain' }), { type: 'travel', node: '1-1-m' });
  run = ok(run, { type: 'mail', uid: run.combat.hand[0].uid });
  store.save(run, { ms: 5 });
  const back = store.load();
  assert.deepEqual(back.run, run);
  assert.deepEqual(act(back.run, { type: 'endTurn' }).run, act(run, { type: 'endTurn' }).run);
  for (const breakIt of [r => { r.v = 99; }, r => { r.hp = 999; }, r => { r.deck[0].id = 'x'; }, r => { r.combat.hand.push(r.combat.draw[0]); }, r => { delete r.map; r.at = '1-1-m'; }]) {
    const bad = structuredClone(run); breakIt(bad);
    assert.ok(validateRun(bad));
  }
  for (const k of ['fengji.slot.a', 'fengji.slot.b']) st.setItem(k, '{oops');
  assert.ok(store.load().error);
  const full = new Store({ getItem: () => null, setItem() { throw new Error('满'); }, removeItem() {} });
  eq(full.save(run), false);
});

test('代理完整走完三幕，无异常', () => {
  for (const seed of ['1001', '1002']) {
    const { end, error } = playRun(seed);
    assert.ok(['win', 'lose'].includes(end), error);
  }
});

/* ---------- 第 2 轮 ---------- */

test('遭遇：前两场各用一次前两组，之后不连续重复，精英优先未遇者', () => {
  for (let i = 0; i < 60; i++) {
    const run = newRun({ seed: `enc-${i}` });
    run.phase = 'map'; run.map = templateMap(1);
    const met = [], elites = [];
    for (let k = 0; k < 9; k++) { run.at = null; met.push(ok(Object.assign(run, { phase: 'map', combat: null }), { type: 'travel', node: '1-1-m' })); Object.assign(run, { enc: met.at(-1).enc, rng: met.at(-1).rng }); }
    const names = met.map(r => r.path.at(-1).foes.join('+'));
    assert.deepEqual(names.slice(0, 2).sort(), ['saltconch', 'windbun']);
    names.forEach((n, k) => assert.ok(!k || n !== names[k - 1]));
    assert.ok(names.every(n => GROUPS[1].some(g => g.join('+') === n)));
    for (let k = 0; k < 2; k++) { run.at = '1-3-r'; run.phase = 'map'; const r = ok(run, { type: 'travel', node: '1-4-r' }); Object.assign(run, { enc: r.enc, rng: r.rng }); elites.push(r.path.at(-1).foes[0]); }
    eq(new Set(elites).size, 2);
  }
});

/** 从指定节点门口打赢一场，receives 为该场收信次数。 */
const win = (run, node, receives = 1) => {
  run = structuredClone(run);
  run.at = run.map.nodes.find(n => n.next.includes(node))?.id ?? null;
  run = ok(run, { type: 'travel', node });
  run.combat.n.receives = receives;
  run.combat.enemies.forEach(e => { e.hp = 1; });
  run.combat.hand = [{ uid: 9000, id: 'twinkites', up: false, src: null }];
  run = ok(run, { type: 'play', uid: 9000 });
  return ok(run, { type: 'leaveReward' });
};
const arrive = run => { run = structuredClone(run); run.at = '1-8-l'; return ok(run, { type: 'travel', node: '1-9-m' }); };
const sworn = kind => { const run = newRun({ seed: 'charter' }); run.map = templateMap(1); return ok(run, { type: 'charter', kind }); };

test('素笺：两场不同战斗收信才算，第 9 层得 32 金且只结一次', () => {
  let run = win(sworn('plain'), '1-1-m');
  assert.deepEqual(run.charter.nodes, ['1-1-m']);
  run = win(run, '1-2-l', 0); eq(run.charter.nodes.length, 1);
  const missed = arrive(run);
  eq(missed.phase, 'delivery'); eq(missed.charter.state, 'missed'); eq(missed.gold, run.gold);
  run = win(run, '1-5-l'); eq(run.charter.nodes.length, 2);
  const gold = run.gold;
  run = arrive(run);
  eq(run.charter.state, 'done'); eq(run.gold, gold + 32);
  no(run, { type: 'sleep' }); no(run, { type: 'deliver', uid: run.deck[0].uid });
  run = ok(run, { type: 'leaveDelivery' });
  eq(run.phase, 'rest'); eq(run.gold, gold + 32);
  no(run, { type: 'leaveDelivery' });
  eq(ok(missed, { type: 'leaveDelivery' }).phase, 'rest');
});

test('金笺：普通战不算，精英收信才算；升级一张非基础牌', () => {
  let run = win(sworn('gold'), '1-1-m'); eq(run.charter.nodes.length, 0);
  eq(arrive(run).charter.state, 'missed');
  eq(win(run, '1-4-r', 0).charter.nodes.length, 0);
  run = win(run, '1-4-r'); eq(run.charter.nodes.length, 1);
  const none = arrive(run); eq(none.charter.state, 'done'); eq(none.gold, run.gold + 40);
  run.deck.push({ uid: run.nextUid++, id: 'ribbon', up: false });
  run = arrive(run); eq(run.charter.state, 'ready');
  no(run, { type: 'leaveDelivery' });
  assert.match(no(run, { type: 'deliver', uid: run.deck[0].uid }), /基础/);
  run = ok(run, { type: 'deliver', uid: run.deck.at(-1).uid });
  eq(run.deck.at(-1).up, true); eq(run.charter.state, 'done');
  no(run, { type: 'deliver', uid: run.deck.at(-1).uid });
  eq(ok(run, { type: 'leaveDelivery' }).phase, 'rest');
});

test('委托可行性随路线变化，首领战不计入', () => {
  const run = sworn('gold');
  eq(charterOpen(run), true); eq(charterOpen(run, ['1-2-r']), true);
  eq(charterOpen(run, ['1-6-l']), false); eq(charterOpen(run, ['1-5-l']), true);
  run.at = '1-9-m';
  const boss = win(run, '1-10-m');
  eq(boss.phase, 'interlude');
  eq(boss.stats.charters.length, 0);
});

test('琥珀邮筒收信满 3 次才回复，坐垫与舷窗合并减半', () => {
  const run = sworn('plain'); run.hp = 40; run.relics.push({ id: 'amberpost' });
  eq(win(run, '1-1-m', 2).hp, 40); eq(win(run, '1-1-m', 3).hp, 45);
  eq(sleepAmount(at('rest', { hp: 30, relics: [{ id: 'portcushion' }] })), 28);
  eq(sleepAmount(at('rest', { hp: 30, relics: [{ id: 'portcushion' }, { id: 'dawnport' }] })), 14);
});

test('每幕事件无放回抽取，抽完再重来', () => {
  const run = newRun({ seed: 'bag' });
  run.map = templateMap(1); run.phase = 'map';
  const got = [];
  for (let i = 0; i < 4; i++) {
    run.at = '1-1-m'; run.phase = 'map';
    const r = ok(run, { type: 'travel', node: '1-2-r' });
    got.push(r.event.id); Object.assign(run, { events: r.events, rng: r.rng });
  }
  eq(new Set(got.slice(0, 3)).size, 3); eq(EVENTS[got[3]].act, 1);
});

test('云鲸车、空信箱', () => {
  const cart = event('whalecart');
  let r = ok(cart, { type: 'event', option: 'push' }); eq(r.hp, 70); eq(r.gold, 136);
  no(event('whalecart', { hp: 6 }), { type: 'event', option: 'push' });
  r = ok(cart, { type: 'event', option: 'ride', uid: cart.deck[0].uid }); eq(r.gold, 63); eq(r.deck[0].up, true);
  no(cart, { type: 'event', option: 'ride' }); no(event('whalecart', { gold: 24 }), { type: 'event', option: 'ride', uid: cart.deck[0].uid });
  const box = event('whitebox', { hp: 70 });
  r = ok(box, { type: 'event', option: 'drop', uid: box.deck[3].uid }); eq(r.hp, 63); eq(r.deck.length, 9); eq(r.removals, 0);
  eq(ok(box, { type: 'event', option: 'bless' }).hp, 76);
  no(event('whitebox'), { type: 'event', option: 'bless' }); no(event('whitebox', { hp: 7 }), { type: 'event', option: 'drop', uid: box.deck[3].uid });
});

test('花钟、借灯的微风', () => {
  const clock = event('flowerclock'), [a, b] = clock.deck.map(c => c.uid);
  let r = ok(clock, { type: 'event', option: 'rewind', uids: [a, b] }); eq(r.hp, 67); eq(r.deck.filter(c => c.up).length, 2);
  no(clock, { type: 'event', option: 'rewind', uids: [a] }); no(clock, { type: 'event', option: 'rewind', uids: [a, a] });
  r = ok(clock, { type: 'event', option: 'basket' });
  eq(r.gold, 46); eq(r.deck.at(-1).id, clock.event.roll.card); eq(r.deck.at(-1).up, true); eq(CARDS[r.deck.at(-1).id].rarity, 'fine');
  const lamp = event('lampbreeze', { potions: ['honeydew', 'emberwash'] });
  r = ok(lamp, { type: 'event', option: 'lend', slot: 1 }); assert.deepEqual(r.potions, ['honeydew', null]); eq(r.relics.at(-1).id, lamp.event.roll.relic);
  no(lamp, { type: 'event', option: 'lend' }); no(event('lampbreeze'), { type: 'event', option: 'lend', slot: 0 });
  r = ok(lamp, { type: 'event', option: 'blow', uid: lamp.deck[0].uid }); eq(r.gold, 36); eq(r.deck.length, 9); eq(removePrice(r), 55);
  const full = event('lampbreeze', { potions: ['honeydew', null], relics: RELIC_LIST.map(x => ({ id: x.id })) });
  assert.match(EVENTS.lampbreeze.options[0].cost(full, full.event.roll), /45 金/);
  eq(ok(full, { type: 'event', option: 'lend', slot: 0 }).gold, 133);
});

test('迟到的邮戳、返航票', () => {
  const stamp = event('latestamp');
  stamp.deck.push({ uid: 800, id: 'ribbon', up: true }, { uid: 801, id: 'longday', up: false });
  let r = ok(stamp, { type: 'event', option: 'double', uid: 800 });
  eq(r.hp, 68); eq(r.deck.at(-1).id, 'ribbon'); eq(r.deck.at(-1).up, true); assert.notEqual(r.deck.at(-1).uid, 800);
  assert.match(no(stamp, { type: 'event', option: 'double', uid: 801 }), /稀有/);
  r = ok(stamp, { type: 'event', option: 'blur', uid: 801 });
  eq(CARDS[r.deck.at(-1).id].rarity, 'rare'); eq(r.deck.at(-1).up, true); assert.notEqual(r.deck.at(-1).id, 'longday');
  const ticket = event('returnticket', { hp: 40 }), u = ticket.deck.map(c => c.uid);
  r = ok(ticket, { type: 'event', option: 'store', uids: [u[0], u[1]] }); eq(r.hp, 28); eq(r.deck.length, 8);
  eq(ok(ticket, { type: 'event', option: 'store', uids: [u[0]] }).deck.length, 9);
  no(ticket, { type: 'event', option: 'store', uids: [] }); no(ticket, { type: 'event', option: 'store', uids: u.slice(0, 3) });
  const slim = structuredClone(ticket); slim.deck.length = 6;
  no(slim, { type: 'event', option: 'store', uids: [u[0], u[1]] });
  r = ok(ticket, { type: 'event', option: 'bench' }); eq(r.hp, 60); eq(r.gold, 52);
});

test('九个事件都能无损离开，选项文案完整', () => {
  for (const def of EVENT_LIST) {
    const run = event(def.id, { hp: 50 }), left = ok(run, { type: 'leaveEvent' });
    for (const k of ['hp', 'gold', 'deck', 'relics', 'potions']) assert.deepEqual(left[k], run[k]);
    eq(def.options.length, 2); assert.ok(def.lines.length >= 2 && def.lines.length <= 4);
    for (const o of def.options) { assert.ok(!/undefined|NaN/.test(o.cost(run, run.event.roll))); optionBlocked(run, o); }
  }
});

test('临时牌不进任何候选', () => {
  assert.ok(pickReason('upgrade', { id: 'plume' })); eq(PERMANENT.some(c => c.id === 'plume'), false);
  for (const p of ['lan', 'shared']) for (const r of ['common', 'fine', 'rare']) assert.ok(!pool(p, r).some(c => c.id === 'plume'));
});

test('第 1 版存档迁移后可以继续', () => {
  const run = newRun({ seed: 'old' });
  Object.assign(run, { v: 1, phase: 'map', map: templateMap(1) });
  for (const k of ['charter', 'enc', 'events', 'lastLog']) delete run[k];
  delete run.stats.charters; delete run.stats.received; delete run.map.fixed;
  run.path = [{ act: 1, floor: 1, id: '1-1-m', type: 'normal', foe: 'windbun', turns: 3, receives: 1 }, { act: 1, floor: 2, id: '1-2-r', type: 'event', event: 'twins' }];
  run.at = '1-2-r'; run.floor = 2;
  const st = fakeStorage(), store = new Store(st);
  st.setItem('fengji.run', JSON.stringify({ v: 1, meta: { ms: 9 }, run }));
  const back = store.load();
  eq(back.migrated, true); eq(back.error, undefined); eq(back.meta.ms, 9);
  assert.deepEqual(back.run.path[0].foes, ['windbun']); eq(back.run.events.includes('twins'), false);
  let r = ok(back.run, { type: 'travel', node: '1-3-r' });
  eq(r.phase, 'combat'); eq(validateRun(r), null);
  r.at = '1-8-r'; r.phase = 'map'; r.combat = null;
  eq(ok(r, { type: 'travel', node: '1-9-m' }).phase, 'rest', '旧档没有委托，直接休息');
});
