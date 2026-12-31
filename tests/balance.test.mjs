// 第 7 轮：现行数值、内容可达性、故障上限与奖励次数。这里读的是游戏实际使用的内容表，不载入旧数值快照。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { act, newRun } from '../src/core/run.js';
import { Battle, cardCost, LIMITS, playLimit } from '../src/core/combat.js';
import { BLOOM, CARDS, CHARACTERS, PERMANENT } from '../src/data/cards.js';
import { ENEMIES, ENEMY_LIST, GROUPS, movesFor, phaseLine } from '../src/data/enemies.js';
import { EVENT_LIST } from '../src/data/events.js';
import { POTION_LIST } from '../src/data/potions.js';
import { RELIC_LIST, RELICS } from '../src/data/relics.js';
import { GLOSSARY } from '../src/data/acts.js';
import { DIFFS, foeHp } from '../src/data/diffs.js';
import { templateMap } from '../src/core/map.js';
import { BUILDS, decide } from './agent.mjs';
import { drive, replay } from './replay.mjs';

const eq = assert.equal, ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${JSON.stringify(a)}：${r.error}`); return r.run; };
const blow = m => m.reduce((s, op) => s + (op.op === 'atk' ? op.n * op.t : 0), 0);
/** 直接走进指定类型的节点。 */
const enter = (type, n, patch = {}, char = 'lan', diff = 'fair') => { const r = newRun({ seed: '7', char, diff }); Object.assign(r, { act: n, phase: 'map', map: templateMap(n), events: [], ...patch }); const to = r.map.nodes.find(k => k.type === type); if (to.floor > 1) r.at = r.map.nodes.find(k => k.next.includes(to.id)).id; return ok(r, { type: 'travel', node: to.id }); };

test('开局：岚沐 80 生命、禾铃 64 生命，难度只改金币与药水', () => {
  for (const [char, hp] of [['lan', 80], ['ling', 64]]) for (const d of Object.values(DIFFS)) { const r = newRun({ seed: '1', char, diff: d.id }); eq(r.hp, hp); eq(r.maxHp, hp); eq(r.gold, 88 + d.gold); assert.deepEqual(r.potions.filter(Boolean), d.potions); }
});

test('敌人强度逐幕上升，三档难度逐档变难，没有一招能从满生命直接打倒', () => {
  const tough = (n, tier) => ENEMY_LIST.filter(e => e.act === n && e.tier === tier && !e.small), hp = l => l.reduce((s, e) => s + e.hp, 0) / l.length;
  for (const tier of ['normal', 'elite', 'boss']) for (const n of [2, 3]) assert.ok(hp(tough(n, tier)) > hp(tough(n - 1, tier)), `${tier} 第 ${n} 幕生命`);
  for (const e of ENEMY_LIST) {
    const [a, b, c] = ['novice', 'fair', 'gale'].map(d => foeHp(e.hp, d)); assert.ok(a < b && b < c, e.name);
    for (const ph of e.phase ? [0, 1] : [0]) {
      for (const [i, m] of movesFor(e.id, ph, 'fair').entries()) if (blow(m)) assert.ok(blow(movesFor(e.id, ph, 'novice')[i]) < blow(m) && blow(m) < blow(movesFor(e.id, ph, 'gale')[i]), e.name);
      assert.ok(Math.max(...movesFor(e.id, ph, 'gale').map(blow)) < CHARACTERS.ling.hp, `${e.name}一击过重`);
    }
  }
});

test('词语、角色与遗物的说明写的就是执行时的数值', () => {
  for (const s of [GLOSSARY.开花, CHARACTERS.ling.res.text]) { assert.ok(s.includes(`花 ${BLOOM.cost} 芽灯`), s); assert.ok(s.includes(`得 ${BLOOM.block} 格挡`), s); assert.ok(s.includes(`${BLOOM.poison} 层中毒`), s); }
  assert.ok(GLOSSARY.开花.includes(`这 ${BLOOM.block} 格挡不受敏捷`));
  const plume = CARDS.plume.fx, petal = CARDS.petal.fx;
  assert.ok(GLOSSARY.彩羽签.includes(`造成 ${plume[0].n} 伤害，得 ${plume[1].n} 风彩`)); assert.ok(GLOSSARY.蜜露瓣.includes(`得 ${petal[0].n} 格挡和 ${petal[1].n} 芽灯`));
  const gov = RELICS.moongovernor; assert.ok(gov.text.includes(`每回合最多打出 ${gov.mods.playLimit} 张牌`)); assert.ok(gov.state({ t: { plays: 2 } }).includes(`2/${gov.mods.playLimit}`));
});

test('内容可达：两名角色按正常流程就能遇到全部牌、遗物、药水、敌人与事件', () => {
  const met = { card: new Set(), relic: new Set(), potion: new Set(), foe: new Set(), event: new Set(), phase: new Set() };
  for (let i = 0; i < 60; i++) {
    const char = i % 2 ? 'ling' : 'lan', run = newRun({ seed: `可达-${i}`, char }); run.hp = run.maxHp = 900; // 只加生命，好让每局都走完三幕
    const r = drive(run, k => decide(k, 'base', { charter: i % 4 < 2 ? 'gold' : 'plain' }), (a, was, now) => {
      met.phase.add(now.phase);
      for (const c of now.reward?.cards || []) met.card.add(c.id);
      for (const id of now.reward?.relics || []) met.relic.add(id);
      if (now.reward?.potion) met.potion.add(now.reward.potion);
      if (now.shop) { now.shop.cards.forEach(c => met.card.add(c.id)); now.shop.relics.forEach(x => x.id && met.relic.add(x.id)); now.shop.potions.forEach(x => met.potion.add(x.id)); }
      if (now.event) met.event.add(now.event.id);
      for (const e of now.combat?.enemies || []) { met.foe.add(e.id); if (e.phase) met.foe.add(`${e.id}·变招`); }
    });
    eq(r.end, 'win', r.error); met.relic.add(CHARACTERS[char].relic); CHARACTERS[char].deck.forEach(id => met.card.add(id));
  }
  const lack = (list, set) => list.filter(x => !set.has(x.id)).map(x => x.name);
  assert.deepEqual(lack(PERMANENT, met.card), []); assert.deepEqual(lack(RELIC_LIST, met.relic), []); assert.deepEqual(lack(POTION_LIST, met.potion), []);
  assert.deepEqual(lack(ENEMY_LIST, met.foe), []); assert.deepEqual(lack(EVENT_LIST, met.event), []);
  for (const e of ENEMY_LIST) if (e.phase) assert.ok(met.foe.has(`${e.id}·变招`), e.name);
  for (const p of ['charter', 'map', 'combat', 'reward', 'shop', 'event', 'rest', 'delivery', 'interlude', 'over']) assert.ok(met.phase.has(p), p);
  assert.deepEqual([...new Set(Object.values(GROUPS).flat(2))].filter(id => !ENEMIES[id]), []);
});

test('只守不攻也会结束：逆风保证每一场都在 80 回合内分出胜负', () => {
  for (const [type, n] of [['normal', 1], ['elite', 2], ['boss', 3]]) for (const char of ['lan', 'ling']) for (const diff of Object.keys(DIFFS)) {
    let run = enter(type, n, { hp: 999, maxHp: 999 }, char, diff), turns = 0;
    while (run.combat) {
      const shield = run.combat.hand.find(k => CARDS[k.id].fx.some(e => e.op === 'block') && !CARDS[k.id].fx.some(e => e.op === 'hit') && cardCost(k) <= run.combat.energy);
      run = ok(run, shield && run.combat.t.plays < playLimit(run) ? { type: 'play', uid: shield.uid, target: run.combat.enemies[0].uid } : { type: 'endTurn' });
      if (run.combat) turns = run.combat.turn;
      assert.ok(turns < 80, `${type} ${n} 超过 80 回合`);
    }
    assert.ok(char === 'ling' || run.result === 'lose', '岚沐不出手，只能是战败'); // 禾铃的自动开花会慢慢毒倒敌人
  }
});

test('每回合出牌上限：零费连打会停在上限，之后仍能寄信、用药和结束回合', () => {
  for (const [relics, cap] of [[[], LIMITS.plays], [['moongovernor'], RELICS.moongovernor.mods.playLimit]]) {
    let run = enter('boss', 3, { potions: ['silverfizz', null] }); run.relics = relics.map(id => ({ id }));
    const c = run.combat; c.enemies[0].hp = c.enemies[0].maxHp; c.hand = []; let n = 0;
    for (;;) {
      const uid = run.nextUid++; run.combat.hand.push({ uid, id: 'eaves', up: false, src: null });
      const r = act(run, { type: 'play', uid, target: run.combat.enemies[0].uid });
      if (!r.ok) { assert.match(r.error, new RegExp(`打满 ${cap} 张`)); break; }
      run = r.run; assert.ok(++n <= cap);
    }
    eq(n, cap); run = ok(run, { type: 'mail', uid: run.combat.hand[0].uid }); run = ok(run, { type: 'potion', slot: 0 }); run = ok(run, { type: 'endTurn' }); eq(run.combat.t.plays, 0);
  }
});

test('奖励只给一次：领取、跳过、付款、交付、休息重复提交都被拒绝，状态不变', () => {
  const twice = (run, a) => { const next = ok(run, a), again = act(next, a); eq(again.ok, false, JSON.stringify(a)); assert.deepEqual(again.run, next); const stale = act(next, { ...a, rev: run.rev }); eq(stale.ok, false); return next; };
  const beat = (type, n) => { const run = enter(type, n); run.combat.enemies.forEach(e => { e.hp = 1; }); const x = new Battle(run); run.combat.enemies.forEach(e => { if (!x.over) x.directDamage(e, 1, '测试'); }); run.relics.push({ id: 'gullledger' }); run.combat.result = null; run.combat.enemies.forEach(e => { e.hp = 1; delete e.dead; }); run.combat.hand = [{ uid: run.nextUid++, id: 'thousandsails', up: false, src: null }]; run.combat.energy = 9; return ok(run, { type: 'play', uid: run.combat.hand[0].uid }); };
  for (const [type, n] of [['normal', 1], ['elite', 2], ['boss', 1], ['boss', 2]]) {
    let run = beat(type, n); eq(run.phase, 'reward'); const { gold } = run; const deck = run.deck.length;
    run = twice(run, { type: 'takeCard', index: 0 }); eq(run.deck.length, deck + 1);
    if (run.reward.relics.length) run = twice(run, { type: 'takeRelic', index: 0 });
    if (run.reward.potion) run = twice(run, { type: 'takePotion' });
    run = twice(run, { type: 'leaveReward' }); eq(run.gold, gold);
  }
  let shop = enter('shop', 1, { gold: 999 });
  for (const type of ['buyCard', 'buyRelic', 'buyPotion']) shop = twice(shop, { type, index: 0 });
  twice(shop, { type: 'removeCard', uid: shop.deck[0].uid });
  twice(enter('rest', 1, { hp: 20 }), { type: 'sleep' });
});

test('四条构筑：每条都有一份可重放的顺风胜局，终局牌组确实偏向这条构筑', () => {
  const dir = new URL('./replays/builds/', import.meta.url), files = readdirSync(dir).filter(f => f.endsWith('.json'));
  for (const [id, b] of Object.entries(BUILDS)) {
    const file = files.find(f => f.includes(`-${id}-`)); assert.ok(file, b.name);
    const log = JSON.parse(readFileSync(new URL(file, dir), 'utf8')), r = replay(log); assert.ok(r.ok, r.problem);
    eq(log.char, b.char); eq(log.diff, 'fair'); eq(log.end, 'win'); eq(r.run.act, 3);
    const got = r.run.deck.filter(c => CARDS[c.id].rarity !== 'basic'), mine = got.filter(c => b.cards.includes(c.id));
    assert.ok(mine.length >= 5 && mine.length * 2 >= got.length, `${b.name} ${mine.length}/${got.length}`);
  }
});

test('难度说明与数值一致', () => {
  eq(phaseLine({ maxHp: foeHp(ENEMIES.organship.hp, 'fair') }), Math.floor(ENEMIES.organship.hp / 2));
  for (const d of Object.values(DIFFS)) { if (d.atk) assert.ok(d.text.includes(`${Math.abs(d.atk)}`)); if (d.gold) assert.ok(d.text.includes(`${-d.gold}`)); }
});

test('故障上限：连锁过深或过长都整步撤回，局面与随机游标不变，之后照常寄信和结束回合', () => {
  // 现有内容触发不到上限，用临时遗物造两种失控连锁：自己触发自己，以及一次触发里做太多事。
  const make = (id, on) => { RELICS[id] = { id, name: '测试', rarity: 'common', text: '', on }; };
  make('loopdeep', { played(x) { x.emit('played', { type: 'attack' }); } });
  make('looplong', { played(x) { for (;;) x.block(1); } });
  try {
    for (const [id, word] of [['loopdeep', /过深/], ['looplong', /过长/]]) {
      let run = enter('boss', 1); run.relics = [{ id }]; run.combat.hand[0].id = 'shuttle';
      const before = structuredClone(run), r = act(run, { type: 'play', uid: run.combat.hand[0].uid, target: run.combat.enemies[0].uid });
      eq(r.ok, false); eq(r.limit, true); assert.match(r.error, word); assert.match(r.error, /已撤回/); assert.deepEqual(r.run, before); assert.deepEqual(run, before); assert.deepEqual(r.ev, []);
      run = ok(run, { type: 'mail', uid: run.combat.hand[1].uid }); run = ok(run, { type: 'endTurn' }); eq(run.combat.turn, 2);
      const end = drive(before, () => ({ type: 'play', uid: before.combat.hand[0].uid, target: before.combat.enemies[0].uid })); eq(end.end, 'limit', '模拟器把它记成超限，不算战败');
    }
  } finally { delete RELICS.loopdeep; delete RELICS.looplong; }
});
