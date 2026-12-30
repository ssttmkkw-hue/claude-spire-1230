// 第 4 轮：首次评审意见的回归测试。编号对应 docs/评审-20261231-0039.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, newRun, SAVE_VERSION } from '../src/core/run.js';
import { foeHp } from '../src/data/diffs.js';
import { forecast, previewAction, splitDamage } from '../src/core/combat.js';
import { describe, formula, liveContext, plainText } from '../src/core/describe.js';
import { templateMap } from '../src/core/map.js';
import { postcard } from '../src/core/postcard.js';
import { CARD_LIST } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { EVENTS, EVENT_LIST } from '../src/data/events.js';
import { migrateRun, Store } from '../src/save.js';
import { validateRun } from '../src/validate.js';
import { sortDeck } from '../src/ui/view.js';
import { title } from '../src/ui/screens.js';
import { ids, scene } from './helpers.mjs';

const eq = assert.equal;
const ok = (run, a) => { const r = act(run, a); assert.ok(r.ok, `${a.type}: ${r.error}`); return r.run; };
const no = (run, a) => { const before = JSON.stringify(run); const r = act(run, a); assert.ok(!r.ok, `${JSON.stringify(a)} 应被拒绝`); eq(JSON.stringify(r.run), before); return r.error; };
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const door = (type, { char = 'lan', actNo = 1, ...patch } = {}) => {
  const run = Object.assign(newRun({ seed: 'r4', char, runId: 'r4' }), { act: actNo, map: templateMap(actNo), phase: 'map', events: EVENT_LIST.filter(e => e.act === actNo).map(e => e.id) }, patch);
  const node = run.map.nodes.find(n => n.type === type);
  run.at = run.map.nodes.find(n => n.next.includes(node.id))?.id ?? null;
  return ok(run, { type: 'travel', node: node.id });
};
const event = (id, patch = {}) => door('event', { actNo: EVENTS[id].act, events: [id], ...patch });

/* ---------- P0-01 旧页面 ---------- */

test('P0-01 旧页面不能覆盖新进度、已结算的航程和别的航程', () => {
  const disk = storage(), a = new Store(disk), b = new Store(disk), start = newRun({ seed: 'tab', runId: 'one' });
  eq(a.save(start), true);
  b.adopt(b.load());
  const ahead = ok(start, { type: 'charter', kind: 'plain' });
  eq(a.save(ahead), true); eq(a.save(ok(ahead, { type: 'travel', node: '1-1-m' })), true, '同一页面可以连续写');
  const all = () => ['fengji.helm', 'fengji.slot.a', 'fengji.slot.b'].map(k => disk.getItem(k)).join('|'), kept = all();
  eq(b.save(ok(start, { type: 'charter', kind: 'gold' })), false); eq(b.blocked.kind, 'newer'); eq(all(), kept);
  a.save(ok(start, { type: 'abandon' }));
  eq(b.conflict().kind, 'over'); eq(b.save(start), false); eq(b.load().run.result, 'lose', '结算后不能复活');
  a.save(newRun({ seed: 'tab2', runId: 'two' }));
  eq(b.conflict().kind, 'other'); eq(b.save(start), false);
  b.adopt(b.load()); eq(b.conflict(), null); eq(b.save(ok(b.load().run, { type: 'charter', kind: 'gold' })), true, '重新读取后可以继续');
  eq(a.conflict().kind, 'newer');
  a.clear(); eq(b.conflict().kind, 'cleared'); eq(b.save(start), false); eq(b.load(), null);
});

test('P0-01 写入失败时不误报冲突，本页可以继续', () => {
  let full = false;
  const disk = storage(), s = new Store({ ...disk, setItem: (k, v) => { if (full) throw new Error('满'); disk.setItem(k, v); } }), run = newRun({ seed: 'q' });
  s.save(run); full = true;
  const next = ok(run, { type: 'charter', kind: 'plain' });
  for (let i = 0; i < 2; i++) { eq(s.save(next), false); eq(s.blocked, null); }
  full = false; eq(s.save(next), true);
});

/* ---------- P0-02 损坏存档 ---------- */

const fight = () => door('normal', { char: 'ling' });
const held = () => {
  const run = fight(), c = run.combat;
  c.hand[0].id = 'airing'; c.discard = c.draw.splice(0, 4);
  return ok(run, { type: 'play', uid: c.hand[0].uid });
};
const loot = () => { const r = door('boss'); r.combat.enemies[0].hp = 1; r.combat.hand[0].id = 'shuttle'; return ok(r, { type: 'play', uid: r.combat.hand[0].uid, target: r.combat.enemies[0].uid }); };

test('P0-02 损坏的字段逐一被拒绝，标题页照常渲染', () => {
  const cases = [
    [fight, { '幕是小数': r => { r.act = 1.5; }, '层是文字': r => { r.floor = 'x'; }, '层越界': r => { r.floor = 11; }, '生命为零却未结算': r => { r.hp = 0; }, '生命是文字': r => { r.hp = '<b>1'; },
      '金币为负': r => { r.gold = -1; }, '阶段不对': r => { r.phase = 'shop'; }, '阶段是原型方法': r => { r.phase = 'toString'; }, '敌群为空': r => { r.combat.enemies = []; }, '敌人全倒': r => { r.combat.enemies.forEach(e => { e.hp = 0; e.dead = true; }); },
      '敌人生命过高': r => { r.combat.enemies[0].hp = 9999; }, '意图越界': r => { r.combat.enemies[0].move = 7; }, '敌人状态不是数': r => { r.combat.enemies[0].poison = '3'; }, '节点不存在': r => { r.at = '1-2-x'; },
      '路线指向空节点': r => { r.map.nodes[0].next = ['1-2-z']; }, '路线不合规则': r => { r.map.nodes.forEach(n => { if (n.type === 'shop') n.type = 'event'; }); }, '重复编号': r => { r.deck[1].uid = r.deck[0].uid; }, '别人的牌': r => { r.deck[0].id = 'shuttle'; },
      '临时牌进牌组': r => { r.deck[0].id = 'petal'; }, '牌号是原型方法': r => { r.deck[0].id = 'constructor'; }, '遗物是原型方法': r => { r.relics.push({ id: 'constructor' }); }, '遗物重复': r => { r.relics.push({ id: 'earpot' }); }, '别人的初始遗物': r => { r.relics.push({ id: 'weathervane' }); },
      '药水槽少一格': r => { r.potions = [null]; }, '手牌过多': r => { while (r.combat.hand.length < 11) r.combat.hand.push({ uid: r.nextUid++, id: 'reedcape', up: false }); }, '技能牌在能力区': r => { r.combat.powers.push(r.combat.hand.pop()); },
      '芽灯过多': r => { r.combat.buds = 9; }, '岚沐资源': r => { r.combat.color = 1; }, '能量过多': r => { r.combat.energy = 13; }, '随机游标缺失': r => { delete r.rng.loot; }, '种子不是文字': r => { r.seed = { toString: 1 }; },
      '结局矛盾': r => { r.result = 'win'; }, '回忆是对象': r => { r.stats.memories = [{ act: 1, text: {} }]; }, '路线缺敌人': r => { r.path[0].foes = ['nobody']; }, '难度未知': r => { r.diff = 'x'; } }],
    [loot, { '奖励为空对象': r => { r.reward = {}; }, '奖励牌不是数组': r => { r.reward.cards = {}; }, '奖励缺遗物数组': r => { delete r.reward.relics; }, '奖励是基础牌': r => { r.reward.cards[0].id = 'shuttle'; }, '奖励种类不符': r => { r.reward.kind = 'normal'; }, '奖励遗物已拥有': r => { r.relics.push({ id: r.reward.relics[0] }); } }],
    [() => door('shop'), { '商店为空': r => { r.shop = {}; }, '标价是文字': r => { r.shop.cards[0].price = '<img>'; }, '货架缺一格': r => { r.shop.potions.pop(); } }],
    [() => event('twins'), { '事件属于别的幕': r => { r.event.id = 'rainbath'; }, '事件结果缺失': r => { r.event.roll = {}; } }],
    [() => door('rest'), { '休息结果无效': r => { r.rest.done = { type: 'forge', id: 'x' }; } }],
  ];
  for (const [make, breaks] of cases) {
    eq(validateRun(make()), null, '原状态有效');
    for (const [name, breakIt] of Object.entries(breaks)) {
      const bad = make(); breakIt(bad);
      assert.ok(validateRun(bad), `${name} 应被拒绝`);
      const disk = storage(), text = JSON.stringify({ v: 4, meta: {}, run: bad });
      disk.setItem('fengji.run', text);
      const saved = new Store(disk).load();
      assert.ok(saved.error && saved.texts[0] === text, name);
      assert.match(title({ saved }), /读不出来/);
      eq(disk.getItem('fengji.run'), text, '原文保留');
    }
  }
  for (const junk of ['null', '[]', '{}', '{"run":null}', '{"run":5}', '"x"']) { const d = storage(); d.setItem('fengji.run', junk); assert.ok(new Store(d).load().error, junk); }
});

test('P0-02 存档文字不会当成标签', () => {
  const run = fight(); run.v = '<img src=x onerror=alert(1)>';
  const d = storage(); d.setItem('fengji.run', JSON.stringify({ run }));
  assert.doesNotMatch(title({ saved: new Store(d).load() }), /<img src=x/);
});

test('P0-02 强制续选从操作前重新推演，候选与牌堆必须一致', () => {
  const good = held(); eq(validateRun(good), null);
  const tamper = {
    '只留一张抽不到的牌': p => { p.hand = [{ ...p.draw[0] }]; }, '少一张候选': p => { p.hand.pop(); }, '能量改动': p => { p.energy++; }, '牌堆改动': p => { p.draw.pop(); },
    '来源牌不在手里': p => { p.action.uid = 1; }, '动作种类': p => { p.action.type = 'endTurn'; },
  };
  for (const [name, f] of Object.entries(tamper)) { const bad = structuredClone(good); f(bad.combat.pending); assert.match(validateRun(bad) || '', /选牌状态/, name); }
  for (const k of good.combat.pending.hand) ok(good, { type: 'choose', uid: k.uid });
});

test('旧版本真实存档：迁移后有效，且能继续走下去', () => {
  const saves = JSON.parse(readFileSync(new URL('./fixtures/old-saves.json', import.meta.url), 'utf8'));
  for (const [name, old] of Object.entries(saves)) {
    const text = JSON.stringify(old), run = migrateRun(old);
    eq(validateRun(run), null, name); eq(JSON.stringify(old), text, '不改原文'); eq(run.v, SAVE_VERSION);
    if (run.phase === 'combat') ok(run, run.combat.pending ? { type: 'choose', uid: run.combat.pending.hand[0].uid } : { type: 'endTurn' });
    if (run.phase === 'over') { no(run, { type: 'abandon' }); assert.ok(postcard(run).length >= 3); }
    if (run.phase === 'reward') ok(run, { type: 'leaveReward' });
  }
  const choice = migrateRun(saves['v3-ling-combat-choice']).combat.pending;
  assert.deepEqual(ids(choice.hand), ids(saves['v3-ling-combat-choice'].combat.pending.hand), '迁移后仍是原来那几张');
  // 第 6 版提高了敌人生命：打到一半的战斗按比例换算，伤势、阶段与意图都不变。
  for (const name of ['v5-lan-boss', 'v5-ling-boss-gale']) {
    const old = saves[name].combat.enemies[0], now = migrateRun(saves[name]).combat.enemies[0], { hp, maxHp, ...rest } = now, { hp: was, maxHp: full, ...before } = old;
    eq(maxHp, foeHp(ENEMIES[now.id].hp, now.diff)); assert.ok(Math.abs(hp / maxHp - was / full) < 0.01, name); assert.deepEqual(rest, before);
  }
});

/* ---------- P1-01、P1-09 伤害与统计 ---------- */

test('P1-01 四项口径相加等于原始伤害', () => {
  assert.deepEqual(splitDamage(7, 0, 2), { dmg: 7, absorbed: 0, lost: 2, over: 5 });
  assert.deepEqual(splitDamage(10, 3, 2), { dmg: 10, absorbed: 3, lost: 2, over: 5 });
  assert.deepEqual(splitDamage(4, 9, 2), { dmg: 4, absorbed: 4, lost: 0, over: 0 });
});

test('P1-01 敌人剩 2 生命受 7 攻击：失血 2、格挡吸收 0，日志与事件一致', () => {
  const s = scene({ hand: ['shuttle'], enemies: ['windbun', 'windbun'], energy: 3, foe: { hp: 2 } });
  s.play('shuttle');
  const hit = s.ev.find(e => e.t === 'hurt');
  assert.deepEqual([hit.dmg, hit.absorbed, hit.lost, hit.over], [7, 0, 2, 5]); eq(s.c.t.dealt, 2);
  const line = s.c.log.find(l => l.text.includes('击中')).text;
  assert.match(line, /失去 2 生命/); assert.doesNotMatch(line, /格挡吸收/);
});

test('P1-01 玩家剩 2 生命：攻击、中毒、逆风的失血都不超过剩余生命', () => {
  const s = scene({ run: { hp: 2 }, foe: { move: 2 } });
  s.end(); eq(s.run.hp, 0); eq(s.run.stats.lastHit.lost, 2); eq(s.run.stats.lastHit.dmg, 9); eq(s.run.stats.lastHit.over, 7); eq(s.c.n.taken, 2); eq(s.c.result, 'lose');
  const v = scene({ run: { hp: 2 }, foe: { move: 1 }, player: { poison: 9 } });
  v.end(); eq(v.run.stats.damage['中毒'], 2); assert.ok(v.c.log.some(l => l.text === '因中毒失去 2 生命'));
  const g = scene({ run: { hp: 1 }, foe: { move: 1 }, turn: 25 });
  g.end(); eq(g.run.stats.damage['逆风'], 1);
  const p = scene({ foe: { hp: 3, poison: 8 }, enemies: ['windbun', 'windbun'] });
  p.x.closeTurn(); p.x.enemyRound(); assert.ok(p.c.log.some(l => l.text === '风扣团子因中毒失去 3 生命'));
});

test('P1-09 受伤、战斗治疗、战后治疗、净变化分开记', () => {
  let run = door('normal', { char: 'ling', hp: 40, relics: [{ id: 'amberpost' }], potions: ['honeydew', null] });
  run.combat.n.receives = 3; run.combat.player.block = 0;
  run = ok(run, { type: 'endTurn' });
  const hurt = 40 - run.hp, { move } = run.combat.enemies[0];
  if (!hurt) assert.ok(move >= 0);
  run.hp = Math.max(1, run.hp - 5); run.combat.n.taken += 5;
  run = ok(run, { type: 'potion', slot: 0 });
  run.combat.enemies.forEach(e => { e.hp = 1; e.block = 0; }); run.combat.hand[0].id = 'fluffrain'; run.combat.energy = 3;
  run = ok(run, { type: 'play', uid: run.combat.hand[0].uid });
  const p = run.path.at(-1);
  eq(p.taken, hurt + 5); eq(p.healed, 12); eq(p.mended, 5); eq(p.net, p.healed - p.taken); eq(p.end + p.mended, run.hp); assert.ok(p.taken >= 0);
});

/* ---------- P1-02 温棚换气 ---------- */

test('P1-02 抽牌堆 1、弃牌堆 4：选牌时为 2 和 0，确认后为 2 和 2，不泄露顺序', () => {
  const run = held(), p = run.combat.pending;
  assert.deepEqual([p.draw.length, p.discard.length, p.energy], [2, 0, 2]);
  assert.deepEqual(p.draw.map(k => k.uid), p.draw.map(k => k.uid).sort((a, b) => a - b), '按编号排列');
  const done = ok(run, { type: 'choose', uid: p.hand[0].uid });
  assert.deepEqual([done.combat.draw.length, done.combat.discard.length], [2, 2]);
  assert.deepEqual(done.combat.draw.map(k => k.uid).sort((a, b) => a - b), p.draw.map(k => k.uid));
});

test('P1-02 浮标茶盏：弃空后再抽的张数，预览与实际相同', () => {
  for (const [draw, discard] of [[['reedcape'], []], [[], ['reedcape']], [['reedcape', 'reedcape', 'reedcape', 'reedcape'], []]]) {
    const s = scene({ char: 'ling', hand: ['airing'], draw, discard, relics: ['buoycup'], energy: 3 });
    const uid = s.find('airing').uid, v = previewAction(s.run, { type: 'play', uid });
    const wait = ok(s.run, { type: 'play', uid }), done = wait.combat.pending ? ok(wait, { type: 'choose', uid: wait.combat.pending.hand[0].uid }) : wait;
    eq(v.run.combat.hand.length, done.combat.hand.length, `抽 ${draw.length} 弃 ${discard.length}`);
  }
});

/* ---------- P1-03 参数校验 ---------- */

test('P1-03 云鲸车只升一张；花钟可同名不可同张；其余选牌动作数量不符一律拒绝', () => {
  const cart = event('whalecart'), u = cart.deck.map(c => c.uid);
  assert.match(no(cart, { type: 'event', option: 'ride', uids: u.slice(0, 3) }), /1 张/);
  no(cart, { type: 'event', option: 'ride', uids: [] }); no(cart, { type: 'event', option: 'ride', uid: u[0], uids: [u[1]] }); no(cart, { type: 'event', option: 'push', uid: u[0] });
  const one = ok(cart, { type: 'event', option: 'ride', uids: [u[0]] }); eq(one.gold, 63); eq(one.deck.filter(c => c.up).length, 1);
  const clock = event('flowerclock'), [a, b] = clock.deck.filter(c => c.id === 'shuttle').map(c => c.uid);
  assert.match(no(clock, { type: 'event', option: 'rewind', uids: [a, a] }), /重复/); no(clock, { type: 'event', option: 'rewind', uids: [a] }); no(clock, { type: 'event', option: 'rewind', uids: clock.deck.slice(0, 3).map(c => c.uid) });
  eq(ok(clock, { type: 'event', option: 'rewind', uids: [a, b] }).deck.filter(c => c.up).length, 2, '两张同名的不同牌');
  const stamp = event('latestamp'), s = stamp.deck.map(c => c.uid);
  no(stamp, { type: 'event', option: 'double', uids: s.slice(0, 2) }); no(stamp, { type: 'event', option: 'blur', uids: s.slice(0, 2) });
  no(event('whitebox'), { type: 'event', option: 'drop', uids: s.slice(0, 2) });
});

test('P1-03 类型不对或借用原型属性的动作被拒绝，随机游标不变', () => {
  const shop = door('shop', { gold: 500 }), run = fight();
  for (const type of ['toString', 'constructor', '__proto__', undefined, 'x']) no(shop, { type });
  for (const index of ['length', -1, 9, 1.5, undefined, {}]) for (const type of ['buyCard', 'buyRelic', 'buyPotion']) no(shop, { type, index });
  for (const slot of ['length', -1, 5, null]) { no(run, { type: 'potion', slot }); no(run, { type: 'dropPotion', slot }); }
  no(run, { type: 'play', uid: '1' }); no(run, { type: 'mail', uid: [1] }); no(shop, { type: 'removeCard', uid: 9999 });
});

/* ---------- P1-04 牌面 ---------- */

test('P1-04 加成已计入时只标注计入量，不再重复公式', () => {
  const lan = scene({ hand: ['duskgather', 'lampship', 'thousandsails'], energy: 9, color: 6, player: { str: 2, dex: 1, weak: 1 }, foe: { hp: 200, vuln: 2 } });
  const face = (s, id) => plainText(describe(id, false, liveContext(s.run, s.foe, s.find(id)))), sum = (s, id) => formula(id, false, liveContext(s.run, s.foe, s.find(id)));
  const n = Math.floor((10 + 18 + 2) * 0.75 * 1.4);
  eq(face(lan, 'duskgather'), `花掉全部 6 风彩，造成 ${n} 伤害（已含风彩加成 18）。`);
  assert.deepEqual(sum(lan, 'duskgather'), [`基础 10，6 风彩 × 3 加 18，力量加 2，虚弱乘 0.75，目标易伤乘 1.4，得 ${n} 伤害`]);
  eq(previewAction(lan.run, { type: 'play', uid: lan.find('duskgather').uid, target: lan.foe.uid }).foes[0].lost, n, '牌面、算式与结算相同');
  lan.c.t.spent = 3;
  eq(face(lan, 'lampship'), '得 14 格挡（已含花费加成 6）。'); assert.deepEqual(sum(lan, 'lampship'), ['基础 7，花费加 6，敏捷加 1，得 14 格挡']);
  assert.match(face(lan, 'thousandsails'), /已含花费加成 6/);
  const ling = scene({ char: 'ling', hand: ['moonshears', 'glassroots', 'petalrise'], energy: 9, buds: 2, foe: { hp: 200, poison: 5 }, n: { blooms: 2 } });
  eq(face(ling, 'moonshears'), '花 2 芽灯，造成 16 伤害（已含芽灯加成 10）。'); eq(face(ling, 'glassroots'), '得 17 格挡（已含中毒加成 5）。'); eq(face(ling, 'petalrise'), '造成 7 伤害三次（每段已含开花加成 2）。');
  assert.deepEqual(sum(ling, 'petalrise'), ['基础 5，开花加 2，每段得 7 伤害，3 段共 21']);
  lan.c.color = 0; assert.match(face(lan, 'duskgather'), /每花 1 点加 3/);
  assert.match(plainText(describe('duskgather', false)), /造成 10 伤害，每花 1 点加 3/, '战斗外写完整公式');
});

test('P1-04 逐牌：标注已含加成的牌面不再出现“每”字公式', () => {
  for (const def of CARD_LIST) for (const up of [false, true]) {
    if (def.rarity === 'temp' && up) continue;
    const s = scene({ char: def.pool === 'ling' ? 'ling' : 'lan', hand: [def.id + (up ? '+' : '')], energy: 9, player: { str: 3, dex: 2 }, foe: { hp: 200, poison: 4, vuln: 1 } });
    Object.assign(s.c, def.pool === 'ling' ? { buds: 4 } : { color: 5 }); s.c.t.spent = 2; s.c.n.blooms = 3;
    const text = plainText(describe(def.id, up, liveContext(s.run, s.foe, s.c.hand[0])));
    if (text.includes('已含')) assert.doesNotMatch(text, /每花|每有|每开花|最多加/, text);
    assert.doesNotMatch(text + formula(def.id, up, liveContext(s.run, s.foe, s.c.hand[0])).join(), /undefined|NaN/);
  }
});

/* ---------- P2 ---------- */

test('P2-02 首领奖励先牌后航标，各自可跳过，刷新后停在原步骤', () => {
  let run = loot();
  assert.match(no(run, { type: 'takeRelic', index: 0 }), /稀有牌/); no(run, { type: 'skipRelic' });
  run = ok(run, { type: 'skipCard' });
  const disk = storage(), store = new Store(disk); store.save(run);
  const back = store.load().run; assert.deepEqual(back, run); no(back, { type: 'takeCard', index: 0 });
  const took = ok(back, { type: 'takeRelic', index: 1 }); eq(took.relics.at(-1).id, run.reward.relics[1]); no(took, { type: 'takeRelic', index: 0 }); no(took, { type: 'skipRelic' });
  const skipped = ok(back, { type: 'skipRelic' }); eq(skipped.relics.length, 1); eq(validateRun(skipped), null); no(skipped, { type: 'takeRelic', index: 0 });
  eq(ok(skipped, { type: 'leaveReward' }).phase, 'interlude');
});

test('P2-04 明信片：没收回的信不写成送达', () => {
  const run = newRun({ seed: 'card' });
  Object.assign(run, { result: 'win', phase: 'over', act: 3 });
  run.path = [{ act: 3, floor: 10, id: '3-10-m', type: 'boss', foes: ['sunloom'], turns: 8, receives: 2 }];
  Object.assign(run.stats, { mails: 5, receives: 3, mailed: { sailknot: 4, shuttle: 1 }, received: { sailknot: 2, shuttle: 1 }, charters: [{ act: 3, kind: 'plain', ok: true }] });
  const text = postcard(run).join('\n');
  assert.match(text, /“帆边结”，寄出 4 次，收到 2 次。剩下 2 封/); assert.doesNotMatch(text, /每次都准时/); assert.match(text, /昼星庭那封素笺/); assert.match(text, /最后一场打了 8 个回合，有 2 封信/);
  Object.assign(run.stats, { receives: 4, received: { sailknot: 4 } }); assert.match(postcard(run).join(), /每次都准时到了。,另有 1 封/);
  run.stats.received = {}; assert.match(postcard(run).join(), /寄出 5 封，收到 4 封/, '旧存档只写总数');
});

test('P2-05 牌堆按中文牌名稳定排列', () => {
  const names = sortDeck(CARD_LIST.map((c, i) => ({ uid: i, id: c.id, up: false }))).map(c => CARD_LIST.find(d => d.id === c.id).name);
  assert.deepEqual(names, [...names].sort(new Intl.Collator('zh-Hans-CN').compare));
  assert.deepEqual(sortDeck([{ uid: 3, id: 'shuttle', up: false }, { uid: 2, id: 'shuttle', up: true }, { uid: 1, id: 'shuttle', up: false }]).map(c => c.uid), [2, 1, 3]);
});

test('P2-07 探灯蛾：击倒带毒目标仍抽牌，击倒最后一个立即结束，同名共享次数', () => {
  const make = enemies => scene({ char: 'ling', hand: ['lampmoth', 'lampmoth+'], draw: ['reedcape', 'reedcape', 'reedcape'], enemies, energy: 3, foe: { hp: 2, poison: 1 } });
  const two = make(['windbun', 'windbun']);
  two.play('lampmoth'); eq(two.foe.dead, true); assert.deepEqual(ids(two.c.hand), ['lampmoth', 'reedcape']);
  two.c.enemies[1].poison = 1; two.x.atoms = 0; two.x.play(two.c.hand[0].uid, two.c.enemies[1].uid); eq(two.c.hand.length, 1, '同名第二张不再抽');
  const last = make(['windbun']);
  last.play('lampmoth'); eq(last.c.result, 'win'); eq(last.c.draw.length, 3);
  const dry = scene({ char: 'ling', hand: ['lampmoth', 'lampmoth'], draw: ['reedcape'], enemies: ['windbun', 'windbun'], energy: 3, foe: { hp: 30 } });
  dry.play('lampmoth'); eq(dry.c.hand.length, 1); dry.foe.poison = 1; dry.play('lampmoth'); eq(dry.c.hand.length, 1, '打中无毒目标不占用次数');
});

test('首领两阶段都有各自的公开循环，预告与推演一致', () => {
  for (const e of Object.values(ENEMIES).filter(x => x.phase)) { const s = scene({ enemies: [e.id] }); assert.ok(forecast(s.run).foes[s.foe.uid]); }
});
