import test from 'node:test';
import assert from 'node:assert/strict';
import { act, drawCardOffer, newRun, pickReason, removePrice, sleepAmount } from '../src/core/run.js';
import { allRoutes, buildMap } from '../src/core/map.js';
import { CARDS } from '../src/data/cards.js';
import { ENEMY_LIST } from '../src/data/enemies.js';
import { RELIC_LIST } from '../src/data/relics.js';
import { POTION_LIST } from '../src/data/potions.js';
import { EVENT_LIST } from '../src/data/events.js';
import { Store, validateRun } from '../src/save.js';
import { playRun } from './simulate.mjs';

const eq = assert.equal;
const ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${a.type}: ${r.error}`); return r.run; };
const no = (run, a) => { const before = JSON.stringify(run); const r = act(run, a); assert.ok(!r.ok); eq(JSON.stringify(r.run), before); return r.error; };
const fakeStorage = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
/** 把一局直接放到指定类型的节点门口。 */
const at = (type, patch = {}, actNo = 1) => {
  const run = Object.assign(newRun({ seed: 's' }), { act: actNo, map: buildMap(actNo) }, patch);
  const node = run.map.nodes.find(n => n.type === type);
  run.at = run.map.nodes.find(n => n.next.includes(node.id))?.id ?? null;
  return ok(run, { type: 'travel', node: node.id });
};

test('首轮内容数量', () => {
  eq(Object.keys(CARDS).length, 17); eq(RELIC_LIST.length, 10); eq(POTION_LIST.length, 3);
  eq(ENEMY_LIST.length, 9); eq(EVENT_LIST.length, 3);
});

test('固定双线地图满足路线约束', () => {
  for (const n of [1, 2, 3]) {
    const map = buildMap(n), routes = allRoutes(map);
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
  no(run, { type: 'travel', node: '1-5-l' });
  no(run, { type: 'leaveShop' });
});

test('同种子同动作结果一致，旧版本输入被拒绝', () => {
  const go = () => ok(newRun({ seed: 'same' }), { type: 'travel', node: '1-1-m' });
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

test('变形：基础换普通，公用牌说明不可换', () => {
  let run = at('event');
  eq(run.event.id, 'twins'); eq(new Set(run.event.roll.potions).size, 3);
  assert.match(pickReason('transform', { id: 'cornerstone' }), /公用/);
  const uid = run.deck[0].uid;
  no(run, { type: 'event', option: 'swap', uid: -1 });
  run = ok(run, { type: 'event', option: 'swap', uid });
  eq(run.deck.length, 10); assert.ok(!run.deck.some(c => c.uid === uid));
  eq(CARDS[run.deck.at(-1).id].rarity, 'common'); eq(CARDS[run.deck.at(-1).id].pool, 'lan');
  no(run, { type: 'event', option: 'swap', uid: run.deck[0].uid });
  eq(ok(run, { type: 'leaveEvent' }).phase, 'map');
});

test('事件：买药、赌雨、观测席与直接离开', () => {
  let run = ok(at('event'), { type: 'event', option: 'bottle', potion: 1 });
  eq(run.gold, 53); eq(run.potions[0], run.event.roll.potions[1]);
  no(at('event', { gold: 34 }), { type: 'event', option: 'bottle', potion: 0 });
  const rain = at('event', {}, 2);
  for (const lucky of [true, false]) {
    rain.event.roll.lucky = lucky;
    const r = ok(rain, { type: 'event', option: 'gamble' });
    eq(r.gold, lucky ? 158 : 88); eq(r.hp, lucky ? 76 : 71);
  }
  eq(ok(rain, { type: 'event', option: 'dry' }).gold, 110);
  no(at('event', { hp: 5 }, 2), { type: 'event', option: 'gamble' });
  const seat = at('event', { gold: 80, hp: 50 }, 3);
  const front = ok(seat, { type: 'event', option: 'front' });
  eq(front.gold, 0); eq(front.relics.length, 2);
  const back = ok(seat, { type: 'event', option: 'back' });
  eq(back.maxHp, 82); eq(back.hp, 56);
  no(at('event', { gold: 500, relics: [{ id: 'buoycup' }, { id: 'sundial' }] }, 3), { type: 'event', option: 'front' });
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
  eq(run.phase, 'interlude'); eq(run.act, 2); eq(run.hp, 46);
  run = ok(run, { type: 'sail' });
  no(run, { type: 'sail' });
  const end = beat('boss', {}, 3);
  eq(end.result, 'win'); eq(end.phase, 'over');
  assert.match(no(end, { type: 'travel', node: '3-1-m' }), /已经结束/);
});

test('存档往返、损坏提示、不可写', () => {
  const st = fakeStorage(), store = new Store(st);
  eq(store.load(), null);
  let run = ok(newRun({ seed: 'save' }), { type: 'travel', node: '1-1-m' });
  run = ok(run, { type: 'mail', uid: run.combat.hand[0].uid });
  store.save(run, { ms: 5 });
  const back = store.load();
  assert.deepEqual(back.run, run);
  assert.deepEqual(act(back.run, { type: 'endTurn' }).run, act(run, { type: 'endTurn' }).run);
  for (const breakIt of [r => { r.v = 99; }, r => { r.hp = 999; }, r => { r.deck[0].id = 'x'; }, r => { r.combat.hand.push(r.combat.draw[0]); }, r => { delete r.map; r.at = '1-1-m'; }]) {
    const bad = structuredClone(run); breakIt(bad);
    assert.ok(validateRun(bad));
  }
  st.setItem('fengji.run', '{oops');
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
