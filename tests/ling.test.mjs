// 禾铃：芽灯、开花、中毒与强制续选。
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, drawCardOffer, newRun } from '../src/core/run.js';
import { templateMap } from '../src/core/map.js';
import { CARDS } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { EVENT_LIST } from '../src/data/events.js';
import { forecast, playBlocked, previewAction, RuleError } from '../src/core/combat.js';
import { describe, liveContext } from '../src/core/describe.js';
import { migrateRun, Store } from '../src/save.js';
import { validateRun } from '../src/validate.js';
import { ids, scene } from './helpers.mjs';

const eq = assert.equal;
const ling = opts => scene({ char: 'ling', foe: { hp: 200, maxHp: 200 }, energy: 9, ...opts });
const ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${a.type}: ${r.error}`); return r.run; };
const no = (run, a) => { const before = JSON.stringify(run); const r = act(run, a); assert.ok(!r.ok); eq(JSON.stringify(r.run), before); return r.error; };

test('固定剧本：6 芽灯立即开花余 3，回合末再开一次，共 12 格挡和 4 中毒', () => {
  const s = ling({ hand: ['earlybloom'], buds: 6, player: { dex: 3 }, foe: { hp: 200, maxHp: 200, move: 1 } });
  s.play('earlybloom');
  eq(s.c.buds, 3); eq(s.p.block, 6); eq(s.foe.poison, 2);
  s.x.closeTurn();
  eq(s.c.buds, 0); eq(s.p.block, 12, '开花格挡不吃敏捷'); eq(s.foe.poison, 4); eq(s.c.n.blooms, 2);
});

test('自动开花每回合至多一次，不足 3 不开，芽灯跨回合保留且上限 6', () => {
  const s = ling({ buds: 6, foe: { hp: 200, move: 1 } });
  s.end(); eq(s.c.n.blooms, 1); eq(s.c.buds, 3);
  s.end(); eq(s.c.n.blooms, 2); eq(s.c.buds, 0);
  s.x.gainBud(2); s.end(); eq(s.c.n.blooms, 2); eq(s.c.buds, 2);
  s.x.gainBud(9); eq(s.c.buds, 6);
  const lan = scene({}); lan.x.gainBud(3); eq(lan.c.buds, 0, '岚沐没有芽灯');
});

test('立即开花不占自动次数，芽灯不足则跳过且不扣', () => {
  const s = ling({ hand: ['bellfeast', 'earlybloom'], buds: 0 });
  s.play('bellfeast'); eq(s.c.n.blooms, 0); eq(s.foe.poison, 7); eq(s.p.block, 0);
  s.play('earlybloom'); eq(s.c.n.blooms, 0); eq(s.c.buds, 2);
});

test('开花选中毒最多的敌人，并列选最左，跳过倒下的', () => {
  const s = ling({ enemies: ['windbun', 'windbun', 'windbun'], buds: 6 });
  const [a, b, c] = s.c.enemies;
  s.x.bloom(); eq(a.poison, 2);
  b.poison = 5; c.poison = 5; s.c.buds = 6;
  s.x.bloom(); assert.deepEqual([a.poison, b.poison, c.poison], [2, 7, 5]);
  b.hp = 0; s.x.bloom(); eq(c.poison, 7);
});

test('结束回合的推演计入自动开花与苗盆的格挡', () => {
  const s = ling({ relics: ['earpot'], buds: 3, run: { hp: 40 } });
  const f = forecast(s.run);
  eq(f.foes[s.foe.uid].through, 0, '6 攻被开花的 6 格挡下'); eq(f.loss, 0); eq(f.healed, 0);
  s.end(); eq(s.run.hp, 40); eq(s.foe.poison, 1);
  // 单靠开花的 6 格挡不够时，苗盆再补 5：6 攻加 5 力量正好全部挡下。
  const t = ling({ relics: ['earpot'], buds: 3, foe: { str: 5 } }); eq(forecast(t.run).loss, 0); t.c.n.blooms = 1; eq(forecast(t.run).loss, 5);
});

test('瓷耳苗盆：开战 1 芽灯，每场只有首次开花多得 5 格挡，不吃敏捷', () => {
  const s = ling({ relics: ['earpot'], buds: 6, player: { dex: 3 }, run: { hp: 40 } });
  s.x.bloom(); eq(s.p.block, 11); s.x.bloom(); eq(s.p.block, 17); eq(s.run.hp, 40);
  eq(newRun({ seed: 'a', char: 'ling' }).relics[0].id, 'earpot');
  eq(scene({ char: 'ling', relics: ['earpot'] }).c.buds, 1);
});

test('藤编座舱、盛夏长廊随开花触发，直伤同批结算', () => {
  const s = ling({ hand: ['vinecabin', 'vinecabin+', 'summerhall'], enemies: ['windbun', 'windbun'], buds: 3, player: { dex: 5, str: 5 }, foe: { hp: 32, block: 9 } });
  for (const id of ['vinecabin', 'vinecabin', 'summerhall']) s.play(id);
  s.x.bloom();
  eq(s.p.block, 6 + 4 + 6); eq(s.foe.hp, 29); eq(s.foe.block, 9); eq(s.c.enemies[1].hp, 29);
  s.foe.hp = 3; s.c.enemies[1].hp = 2; s.c.buds = 3;
  s.end(); eq(s.c.result, 'win', '回合末开花的直伤可以结束战斗'); eq(s.run.hp, 70);
});

test('盛夏长廊从下一回合开始给芽灯', () => {
  const s = ling({ hand: ['summerhall'], foe: { hp: 200, move: 1 } });
  s.play('summerhall'); eq(s.c.buds, 0); s.end(); eq(s.c.buds, 2);
});

test('叶脉拓印用打出前的中毒，击倒目标也传播，向下取整并封顶', () => {
  const start = (poison, hp, id = 'veinrub') => ling({ hand: [id], enemies: ['windbun', 'windbun', 'windbun'], foe: { hp, poison } });
  const kill = start(9, 5); kill.play('veinrub');
  eq(kill.foe.dead, true); assert.deepEqual(kill.c.enemies.map(e => e.poison), [9, 4, 4]);
  const cap = start(40, 32); cap.play('veinrub'); eq(cap.c.enemies[1].poison, 6); eq(cap.foe.poison, 40);
  const up = start(40, 32, 'veinrub+'); up.play('veinrub'); eq(up.c.enemies[2].poison, 9);
  const low = start(1, 32); low.play('veinrub'); eq(low.c.enemies[1].poison, 0); eq(low.c.t.poisons, 0);
});

test('微雨课只认本回合首次用牌施毒，开花与药水不算，进场前错过不补', () => {
  const s = ling({ hand: ['drizzle+', 'mintwax', 'mintwax'], buds: 3, run: { potions: ['wisteria', null] } });
  s.play('drizzle'); s.x.bloom(); s.x.potion(0, s.foe.uid);
  eq(s.c.buds, 0);
  s.play('mintwax'); eq(s.c.buds, 1); eq(s.p.block, 6 + 2);
  s.play('mintwax'); eq(s.c.buds, 1);
  const late = ling({ hand: ['mintwax', 'drizzle', 'mintwax'] });
  for (const id of ['mintwax', 'drizzle', 'mintwax']) late.play(id);
  eq(late.c.buds, 0);
});

test('探灯蛾同名每回合共抽一次，下回合恢复', () => {
  const s = ling({ hand: ['lampmoth', 'lampmoth+', 'lampmoth'], draw: Array(12).fill('reedcape'), foe: { hp: 200, move: 1 } });
  s.play('lampmoth'); eq(s.c.hand.length, 2, '无毒不抽');
  s.x.addStatus(s.foe, 'poison', 9);
  s.play('lampmoth'); eq(s.c.hand.length, 2); s.play('lampmoth'); eq(s.c.hand.length, 1);
  s.end(); eq(s.c.t.lampmoth, undefined);
});

test('琥珀垂果、绿邮戳、苔坪来客的条件', () => {
  const s = ling({ hand: ['amberfruit', { id: 'greenstamp', letter: true }, 'mossguest', 'mossguest'], draw: ['dewsling', 'dewsling', 'dewsling'], foe: { hp: 200, poison: 1 } });
  s.play('amberfruit'); eq(s.foe.poison, 4);
  s.play('greenstamp'); eq(s.c.buds, 3);
  s.play('mossguest'); eq(s.c.hand.length, 1);
  s.c.t.received = 1; s.play('mossguest'); eq(s.c.hand.length, 2);
});

test('月白果剪花至多 3，不开花；没有芽灯也能打', () => {
  const s = ling({ hand: ['moonshears', 'moonshears'], buds: 5, player: { str: 1 } });
  s.play('moonshears'); eq(200 - s.foe.hp, 6 + 15 + 1); eq(s.c.buds, 2); eq(s.c.n.blooms, 0);
  s.c.buds = 0; s.play('moonshears'); eq(200 - s.foe.hp, 22 + 7);
});

test('琉璃根网计入存活敌人的中毒总和，最多 16；千瓣升空最多加 5', () => {
  const s = ling({ hand: ['glassroots', 'glassroots', 'petalrise'], enemies: ['windbun', 'windbun', 'windbun'], player: { dex: 1 } });
  const [a, b, c] = s.c.enemies; a.poison = 4; b.poison = 5; c.poison = 50; c.hp = 0;
  s.play('glassroots'); eq(s.p.block, 12 + 9 + 1);
  b.poison = 30; s.play('glassroots'); eq(s.p.block, 22 + 12 + 16 + 1);
  s.c.n.blooms = 8; a.hp = 200; s.play('petalrise'); eq(a.hp, 200 - 30);
});

test('林间急件随收信给全体中毒，沿溪播种中途击倒即止', () => {
  const s = ling({ hand: ['forestmail', 'dewsling', 'streamsow'], enemies: ['windbun', 'windbun'], draw: Array(9).fill('reedcape'), foe: { hp: 32 } });
  s.play('forestmail'); s.mail('dewsling'); s.end();
  assert.deepEqual(s.c.enemies.map(e => e.poison), [2, 2]); eq(s.c.t.poisons, 0);
  const t = ling({ hand: ['streamsow'], enemies: ['windbun', 'windbun'], foe: { hp: 6 } });
  t.play('streamsow'); eq(t.foe.poison, 0); eq(t.c.enemies[1].hp, 32); eq(t.c.result, null);
});

test('蜜露瓣：回合末清理，满手进弃牌堆，不可寄', () => {
  const s = ling({ hand: ['seedpack+', ...Array(8).fill('reedcape')], foe: { hp: 200, move: 1 } });
  s.play('seedpack'); eq(s.c.hand.length, 10); eq(ids(s.c.discard).join(), 'petal');
  assert.throws(() => s.mail('petal'), RuleError);
  s.play('petal'); eq(s.c.buds, 1); eq(s.p.block, 2);
  s.x.closeTurn(); eq(s.c.exhaust.filter(k => k.id === 'petal').length, 3); eq(s.c.exhaust.length, 4);
});

/* ---------- 强制续选 ---------- */

const airing = (opts = {}) => {
  const s = ling({ hand: ['airing+', 'reedcape'], draw: ['dewsling', 'mintwax', 'wakestaff', 'nutshell'], energy: 3, ...opts });
  return { run: s.run, card: s.find('airing') };
};

test('温棚换气：先看牌再选弃，选完才一次结清', () => {
  const { run, card } = airing();
  const held = ok(run, { type: 'play', uid: card.uid });
  const c = held.combat;
  assert.deepEqual(ids(c.pending.hand), ['reedcape', 'nutshell', 'wakestaff', 'mintwax']);
  for (const k of ['energy', 'buds', 'hand', 'draw', 'discard', 't', 'n']) assert.deepEqual(c[k], run.combat[k], `${k} 尚未改动`);
  assert.deepEqual(held.rng, run.rng); 
  const wake = c.pending.hand[2].uid;
  const done = ok(held, { type: 'choose', uid: wake });
  eq(done.combat.pending, null); eq(done.combat.phase, 'player'); eq(done.combat.energy, 2); eq(done.combat.buds, 2); eq(done.combat.t.plays, 1);
  assert.deepEqual(ids(done.combat.hand), ['reedcape', 'nutshell', 'mintwax']); assert.deepEqual(ids(done.combat.discard), ['wakestaff', 'airing']);
});

test('续选期间不能取消、结束回合、用药或寄信，重复提交被拒绝', () => {
  const { run, card } = airing({ run: { potions: ['silverfizz', null] } });
  const held = ok(run, { type: 'play', uid: card.uid }), other = held.combat.pending.hand[0].uid;
  for (const a of [{ type: 'endTurn' }, { type: 'potion', slot: 0 }, { type: 'dropPotion', slot: 0 }, { type: 'mail', uid: other }, { type: 'play', uid: other }, { type: 'play', uid: card.uid }]) assert.match(no(held, a), /先选好/);
  assert.match(no(held, { type: 'choose', uid: card.uid }), /可选范围/); no(held, { type: 'choose' });
  const done = ok(held, { type: 'choose', uid: other, rev: held.rev });
  assert.match(no(done, { type: 'choose', uid: other, rev: held.rev }), /已经处理/); no(done, { type: 'choose', uid: other });
  no(run, { type: 'choose', uid: other });
  eq(ok(held, { type: 'abandon' }).result, 'lose');
});

test('续选时刷新：牌不变，洗牌结果与随机游标也不变', () => {
  const run = door('ling', 'normal'), c = run.combat;
  c.hand[0].id = 'airing'; c.discard = c.draw.splice(0, 4); const card = c.hand[0];
  const held = ok(run, { type: 'play', uid: card.uid });
  const m = new Map(), store = new Store({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) });
  store.save(held);
  const back = store.load().run;
  assert.deepEqual(back, held);
  assert.deepEqual(ok(run, { type: 'play', uid: card.uid }).combat.pending, held.combat.pending);
  let a = ok(held, { type: 'choose', uid: held.combat.pending.hand[1].uid }), b = ok(back, { type: 'choose', uid: held.combat.pending.hand[1].uid });
  for (let i = 0; i < 3; i++) { assert.deepEqual(a, b); a = ok(a, { type: 'endTurn' }); b = ok(b, { type: 'endTurn' }); }
  eq(validateRun(held), null);
  assert.deepEqual([held.combat.pending.draw.length, held.combat.pending.discard.length], [2, 0], '抽牌堆 1、弃牌堆 4，抽 3 张途中洗牌');
  const bad = structuredClone(held); bad.combat.pending = null; assert.ok(validateRun(bad));
});

test('抽不到牌且手空时跳过弃牌；预览标出待弃而不揭示抽牌', () => {
  const s = ling({ hand: ['airing'], energy: 3 });
  const after = ok(s.run, { type: 'play', uid: s.find('airing').uid });
  eq(after.combat.pending, null); eq(after.combat.t.plays, 1);
  const { run, card } = airing(), before = JSON.stringify(run);
  const v = previewAction(run, { type: 'play', uid: card.uid });
  eq(v.unknown, 3); eq(v.discard, 1); eq(v.buds, 2); assert.ok(v.run.combat.hand.every(k => k.id === null || k.id === 'reedcape'));
  eq(JSON.stringify(run), before);
});

test('弃掉来信会清除标记；弃掉的临时牌回合末仍会消耗', () => {
  const s = ling({ hand: ['airing', { id: 'greenstamp', letter: true, discount: 1 }], draw: [] });
  s.x.pick = s.find('greenstamp').uid; s.play('airing');
  eq(s.c.discard[0].letter, undefined); eq(s.c.discard[0].discount, undefined);
  const t = ling({ hand: ['airing', 'petal'] });
  t.x.pick = t.find('petal').uid; t.play('airing'); eq(t.c.discard[0].id, 'petal');
  t.x.closeTurn(); assert.deepEqual(ids(t.c.exhaust), ['petal']);
});

/* ---------- 牌面、来源与存档 ---------- */

test('牌面按打出顺序判断能否开花，并代入中毒与开花次数', () => {
  const s = ling({ hand: ['earlybloom', 'glassroots', 'petalrise', 'moonshears', 'amberfruit'], buds: 1, player: { str: 1, dex: 2 }, foe: { hp: 200, poison: 5 }, n: { blooms: 2 } });
  const parts = id => describe(id, false, liveContext(s.run, s.foe, s.find(id)));
  eq(parts('earlybloom').find(p => p.s).met, true, '1 + 2 盏够开花');
  s.c.buds = 0; eq(parts('earlybloom').find(p => p.s).met, false);
  eq(parts('glassroots').find(p => p.v === 12).live, 19); eq(parts('petalrise').find(p => p.v === 5).live, 8);
  eq(parts('moonshears').find(p => p.s).met, false); s.c.buds = 2; eq(parts('moonshears').find(p => p.v === 6).live, 17);
  eq(parts('amberfruit').find(p => p.s).met, true);
});

/** 把一局放到固定双线地图的指定节点门口。 */
const door = (char, type, actNo = 1, patch = {}) => {
  const run = Object.assign(newRun({ seed: `s-${char}`, char }), { act: actNo, map: templateMap(actNo), phase: 'map', events: EVENT_LIST.filter(e => e.act === actNo).map(e => e.id) }, patch);
  const node = run.map.nodes.find(n => n.type === type);
  run.at = run.map.nodes.find(n => n.next.includes(node.id))?.id ?? null;
  return ok(run, { type: 'travel', node: node.id });
};

test('奖励、商店、变形、花钟与首领奖励都不串角色', () => {
  for (const char of ['lan', 'ling']) {
    const mine = id => { const p = CARDS[id].pool; assert.ok(p === char || p === 'shared', `${char} 拿到了 ${CARDS[id].name}`); return p; };
    const run = newRun({ seed: `pool-${char}`, char }), got = new Set();
    for (let i = 0; i < 1500; i++) { run.act = 1 + (i % 3); for (const c of drawCardOffer(run, [[65, 30, 5], [35, 50, 15], [0, 0, 100]][i % 3])) { mine(c.id); got.add(c.id); } }
    eq(got.size, 28 + 8, '全部可得牌都能遇到');
    for (let i = 0; i < 40; i++) {
      const shop = door(char, 'shop', 1, { rng: newRun({ seed: `shop-${i}`, char }).rng }).shop.cards;
      assert.deepEqual(shop.map(c => mine(c.id) === char), [true, true, true, true, false]);
      const stream = newRun({ seed: `t-${i}`, char }).rng;
      let r = door(char, 'event', 3, { events: ['latestamp'], rng: stream });
      r.deck.push({ uid: 900, id: char === 'lan' ? 'ribbon' : 'drizzle', up: false }, { uid: 901, id: 'cornerstone', up: false });
      for (const [uid, pool, rarity] of [[r.deck[0].uid, char, 'common'], [900, char, 'fine'], [901, 'shared', 'common']]) {
        const to = CARDS[ok(r, { type: 'event', option: 'blur', uid }).deck.at(-1).id];
        eq(to.pool, pool); eq(to.rarity, rarity);
      }
      r = door(char, 'event', 2, { events: ['flowerclock'], rng: stream });
      eq(CARDS[r.event.roll.card].pool, char);
    }
  }
});

test('禾铃开局 70 血、88 金、自己的牌组与遗物；未知角色被拒绝', () => {
  const run = newRun({ seed: 'x', char: 'ling' });
  eq(run.hp, 70); eq(run.gold, 88); eq(run.deck.length, 10); eq(validateRun(run), null);
  assert.throws(() => newRun({ seed: 'x', char: 'toString' }), RuleError);
  const other = structuredClone(run); other.deck[0].id = 'shuttle'; assert.match(validateRun(other), /别人的牌/);
  const over = door('ling', 'normal'); over.combat.buds = 7; assert.match(validateRun(over), /越界/);
});

test('第 2 版战斗中存档迁移后照常结算', () => {
  const now = door('lan', 'normal'), old = structuredClone(now);
  old.v = 2; delete old.stats.received; delete old.combat.n.taken; delete old.combat.n.healed; delete old.combat.buds; delete old.combat.pending; delete old.combat.n.blooms; delete old.combat.t.poisons; delete old.combat.t.blooms;
  const copy = JSON.stringify(old), up = migrateRun(old);
  eq(JSON.stringify(old), copy, '不改旧档原文'); eq(validateRun(up), null); assert.deepEqual(up, now);
  assert.deepEqual(ok(up, { type: 'endTurn' }), ok(now, { type: 'endTurn' }));
  eq(migrateRun(now), now, '当前版本原样返回');
});

test('两条构筑的固定局面：双敌传毒与催花爆发', () => {
  // 传毒：封蜡上毒，再用拓印分给第二个敌人，根网把毒量换成格挡。
  const venom = ling({ enemies: ['dewweaver', 'nightbloom'], hand: ['mintwax', 'veinrub', 'glassroots'], energy: 4, foe: { hp: 27, maxHp: 27 } });
  for (const id of ['mintwax', 'veinrub', 'glassroots']) venom.play(id);
  assert.deepEqual(venom.c.enemies.map(e => e.poison), [4, 2]); eq(venom.p.block, 18); eq(venom.c.n.blooms, 0);
  eq(forecast(venom.run).loss, 0);
  // 催花：同样 4 能量，连开两次再用千瓣升空收尾。
  const petal = ling({ enemies: ['dewweaver', 'nightbloom'], hand: ['vinecabin', 'earlybloom', 'petalrise'], energy: 4, buds: 4, foe: { hp: 27, maxHp: 27 } });
  for (const id of ['vinecabin', 'earlybloom', 'petalrise']) petal.play(id);
  eq(petal.c.n.blooms, 1); eq(petal.p.block, 10); eq(petal.foe.hp, 27 - 18); eq(petal.c.buds, 3);
  petal.x.closeTurn(); eq(petal.c.n.blooms, 2); eq(petal.p.block, 20);
  assert.ok(ENEMIES.dewweaver);
});

test('同一手牌的取舍：果剪花掉芽灯就没有回合末开花', () => {
  const s = ling({ hand: ['moonshears', 'reedcape'], energy: 1, buds: 3 });
  const cut = previewAction(s.run, { type: 'play', uid: s.find('moonshears').uid, target: s.foe.uid });
  const guard = previewAction(s.run, { type: 'play', uid: s.find('reedcape').uid });
  eq(cut.foes[0].lost, 21); eq(cut.after.loss, 6); eq(guard.after.loss, 0); eq(guard.foes[0].lost, 0);
  eq(playBlocked(s.run, s.find('moonshears')), null);
});
