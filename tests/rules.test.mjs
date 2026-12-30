import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, CARD_LIST } from '../src/data/cards.js';
import { attackDamage, Battle, cardCost, chargedHit, forecast, previewAction, RuleError, LimitError } from '../src/core/combat.js';
import { describe, liveContext, plainText } from '../src/core/describe.js';
import { ENEMIES, ENEMY_LIST, movesOf } from '../src/data/enemies.js';
import { ids, scene } from './helpers.mjs';

const eq = assert.equal;
const five = ['shuttle', 'sailknot', 'masttip', 'eaves', 'rainbowline'];

test('伤害公式：只在最后取整', () => {
  eq(attackDamage(7 + 2, true, true), 9);
  eq(attackDamage(6, false, true), 8);
  eq(attackDamage(5, false, true), 7);
  eq(attackDamage(5, true, false), 3);
  eq(attackDamage(-3, false, false), 0);
});

test('三段 9 伤打在 11 格挡上，扣血 16', () => {
  const s = scene({ player: { str: 2, weak: 1 }, foe: { hp: 60, maxHp: 60, block: 11, vuln: 1 } });
  for (let i = 0; i < 3; i++) s.x.attack([s.foe], 7);
  eq(s.foe.hp, 44);
  eq(s.foe.block, 0);
});

test('敏捷加成牌面格挡，不加成遗物格挡', () => {
  const s = scene({ hand: ['sailknot', 'shuttle'], player: { dex: 2 }, energy: 3, relics: ['bathpaper'] });
  s.play('sailknot');
  eq(s.p.block, 8);
  s.mail('shuttle');
  eq(s.p.block, 14);
});

test('敌人开始行动时先结中毒，4 血 20 格 4 毒会倒下且不行动', () => {
  const s = scene({ foe: { hp: 4, block: 20, poison: 4 } });
  const f = forecast(s.run);
  eq(f.win, true); eq(f.loss, 0);
  s.end();
  eq(s.c.result, 'win'); eq(s.run.hp, 76);
});

test('施加虚弱影响敌人接下来的整次行动，之后衰减', () => {
  const s = scene({ enemies: ['louverwarden'] });
  s.x.addStatus(s.foe, 'weak', 1);
  s.end();
  eq(s.run.hp, 76 - 9);
  eq(s.foe.weak, 0);
});

test('给敌人的易伤持续到下一玩家回合结束', () => {
  const s = scene({ hand: ['cloudparcel'], energy: 3, foe: { hp: 200, maxHp: 200 } });
  s.play('cloudparcel');
  eq(s.foe.hp, 187); eq(s.foe.vuln, 1);
  s.end(); eq(s.foe.vuln, 1);
  s.end(); eq(s.foe.vuln, 0);
});

test('敌人给玩家的易伤覆盖下一敌方轮，多敌只扣一次', () => {
  const s = scene({ enemies: ['windbun', 'organship'] });
  s.c.enemies[1].move = 2;
  s.end();
  eq(s.run.hp, 70); eq(s.p.vuln, 1);
  s.c.enemies[0].move = 0; s.c.enemies[1].move = 0;
  s.p.block = 0;
  s.end();
  eq(s.run.hp, 70 - 8 - 11); eq(s.p.vuln, 0);
});

test('敌方先加力后攻击，投影与实际一致', () => {
  const s = scene({ enemies: ['clockstag'], foe: { move: 3 } });
  const f = forecast(s.run);
  assert.deepEqual(f.foes[s.foe.uid].hits, [10]);
  s.end();
  eq(s.run.hp, 76 - f.loss); eq(f.loss, 10);
});

test('玩家中毒在清盾后结算，致死即失败', () => {
  const s = scene({ player: { poison: 3 }, foe: { move: 1 } });
  s.end();
  eq(s.run.hp, 73); eq(s.p.poison, 2);
  const d = scene({ player: { poison: 3 }, foe: { move: 1 }, run: { hp: 3 } });
  d.end();
  eq(d.c.result, 'lose');
});

test('旧格挡在自己下回合开始才清空', () => {
  const s = scene({ player: { block: 20 } });
  s.end();
  eq(s.run.hp, 76); eq(s.p.block, 0);
});

test('同批双方归零判负', () => {
  const s = scene({});
  s.run.hp = 0; s.foe.hp = 0;
  s.x.checkDeaths();
  eq(s.c.result, 'lose');
});

test('寄信固定剧本：弃 3 收 1 抽 4，第二封 0 费', () => {
  const s = scene({ hand: five, draw: Array(12).fill('shuttle'), energy: 3, foe: { hp: 200, maxHp: 200 } });
  s.mail('rainbowline'); s.play('shuttle');
  eq(s.c.hand.length, 3); eq(s.c.energy, 2);
  assert.throws(() => s.mail('sailknot'), RuleError);
  s.end();
  eq(s.c.discard.length, 4); eq(s.c.hand.length, 5); eq(s.c.draw.length, 8);
  const letter = s.find('rainbowline');
  eq(letter.letter, true); eq(cardCost(letter), 1);
  assert.throws(() => s.mail('rainbowline'), RuleError);
  s.mail('shuttle');
  s.end();
  const free = s.c.hand.find(k => k.letter);
  eq(cardCost(free), 0);
  s.x.play(free.uid, s.foe.uid);
  eq(s.c.discard.at(-1).discount, undefined);
  eq(cardCost(s.c.discard.at(-1)), 1);
});

test('未打出的来信弃掉后恢复原费用；未寄信则抽 5', () => {
  const s = scene({ hand: [{ id: 'shuttle', letter: true, discount: 1 }], draw: Array(9).fill('sailknot') });
  s.end();
  eq(cardCost(s.c.discard[0]), 1); eq(s.c.discard[0].letter, undefined);
  eq(s.c.hand.length, 5);
});

test('第 2.4 节回放：先寄帆剪保血，下回合打出 22', () => {
  const s = scene({
    enemies: ['tideidol'], hand: ['rainbowline', 'sailknot', 'sixshears', 'cloudparcel', 'shuttle'],
    draw: ['shuttle', 'shuttle', 'shuttle', 'cloudparcel'], energy: 3, color: 1, foe: { hp: 54 }, n: { receives: 1, mails: 1, powers: 0, plays: 0 },
  });
  s.mail('sixshears'); s.play('rainbowline'); s.play('sailknot'); s.play('shuttle');
  eq(s.p.block, 11); eq(s.c.color, 3); eq(s.foe.hp, 47);
  eq(forecast(s.run).loss, 0);
  s.end();
  eq(s.run.hp, 76); eq(s.p.block, 0); eq(s.c.hand.length, 5);
  eq(cardCost(s.find('sixshears')), 0);
  // 陶偶第二轮给自己 10 格挡，发生在它行动时；此刻意图是盾 10 力 2，尚未执行。
  eq(s.foe.block, 0);
  s.play('cloudparcel'); eq(s.foe.hp, 34);
  s.play('sixshears');
  eq(s.foe.hp, 12); eq(s.c.energy, 1); eq(s.c.color, 0); eq(s.c.t.spends, 1); eq(s.c.t.spent, 3);
});

test('第 2.4 节对照：全力进攻会失血 10，预览提前显示', () => {
  const s = scene({ enemies: ['tideidol'], hand: ['cloudparcel', 'shuttle'], energy: 3, foe: { hp: 54 } });
  s.play('cloudparcel');
  const v = previewAction(s.run, { type: 'play', uid: s.find('shuttle').uid, target: s.foe.uid });
  eq(v.foes[0].lost, 9); eq(v.after.loss, 10);
  s.play('shuttle');
  eq(s.foe.hp, 54 - 22);
  s.end(); eq(s.run.hp, 66);
});

test('抽牌：洗回、两堆皆空、手满停止、结算区不重抽', () => {
  const a = scene({ draw: ['shuttle'], discard: ['sailknot', 'masttip'] });
  a.x.draw(5);
  eq(a.c.hand.length, 3); eq(a.c.draw.length + a.c.discard.length, 0);
  const b = scene({ hand: Array(9).fill('shuttle'), draw: ['sailknot', 'masttip'] });
  b.x.draw(2);
  eq(b.c.hand.length, 10); eq(b.c.draw.length, 1);
  const c = scene({ hand: ['goldwhistle'], energy: 3, color: 1 });
  c.play('goldwhistle');
  eq(c.c.hand.length, 0); assert.deepEqual(ids(c.c.discard), ['goldwhistle']);
});

test('花费只记一次事件，花 0 不触发', () => {
  const s = scene({ hand: ['ribbon', 'sixshears', 'sixshears'], energy: 3, color: 3, foe: { hp: 200, maxHp: 200 } });
  s.play('ribbon'); s.play('sixshears');
  eq(s.p.block, 3); eq(s.foe.hp, 200 - 17);
  s.play('sixshears');
  eq(s.p.block, 3); eq(s.foe.hp, 200 - 22);
});

test('天井引流只认本回合首次花费，错过不补', () => {
  const s = scene({ hand: ['bluesail', 'skywell', 'bluesail'], draw: Array(5).fill('shuttle'), energy: 3, color: 3 });
  s.play('bluesail'); s.play('skywell'); s.play('bluesail');
  eq(s.c.hand.length, 0); eq(s.p.block, 24);
  eq(s.c.powers.length, 1); eq(s.c.discard.length, 2);
});

test('回旋缎带每回合至多 3 次，多份分别计数', () => {
  const s = scene({ hand: ['ribbon', ...Array(4).fill('bluesail')], energy: 12, color: 8 });
  s.play('ribbon');
  for (let i = 0; i < 4; i++) s.play('bluesail');
  eq(s.p.block, 48 + 9);
});

test('长昼巡航从下一回合开始生效', () => {
  const s = scene({ hand: ['longday'], energy: 3, player: { dex: 5 } });
  s.play('longday'); eq(s.c.color, 1 - 1);
  s.end();
  eq(s.c.color, 2); eq(s.p.block, 3);
});

test('临时牌回合末从各牌区移入消耗堆，不可寄出', () => {
  {
    const s = scene({ hand: ['plume', 'plume', ...Array(7).fill('shuttle')], draw: ['plume'], discard: ['plume'], energy: 3, foe: { hp: 200 } });
    s.x.make('plume', 3);
    eq(s.c.hand.length, 10); eq(s.c.discard.length, 3);
    assert.throws(() => s.mail('plume'), RuleError);
    s.play('plume'); eq(s.c.exhaust.length, 1);
    s.x.closeTurn();
    eq(s.c.exhaust.length, 7);
    assert.ok(![...s.c.draw, ...s.c.discard].some(k => k.id === 'plume'));
  }
});

test('全体效果：击倒其一仍作用于其余，单体后续段不转移', () => {
  CARDS.gale = { id: 'gale', pool: 'lan', name: '测试风', cost: 0, type: 'attack', rarity: 'temp', fx: [{ op: 'hit', n: 6, all: true }, { op: 'vuln', n: 1, all: true }] };
  try {
    const s = scene({ hand: ['gale', 'finchtail'], enemies: ['windbun', 'windbun'], energy: 3, foe: { hp: 5 } });
    s.play('gale');
    eq(s.foe.dead, true); eq(s.c.enemies[1].hp, 26); eq(s.c.enemies[1].vuln, 1); eq(s.c.result, null);
    s.c.enemies[1].hp = 3;
    s.play('finchtail', 1);
    eq(s.c.result, 'win');
  } finally { delete CARDS.gale; }
});

test('目标阵亡时不白花风彩', () => {
  const s = scene({ hand: ['sixshears'], enemies: ['windbun', 'windbun'], energy: 3, color: 3, foe: { hp: 4 } });
  s.play('sixshears');
  eq(s.c.color, 3); eq(s.c.enemies[1].hp, 32);
});

test('遗物：风标、缆扣、信纸、茶盏、日轮、航标', () => {
  const s = scene({ relics: ['weathervane', 'moorclasp', 'bathpaper', 'buoycup', 'sundial'], energy: 3 });
  eq(s.c.color, 1); eq(s.p.block, 8);
  s.c.hand = [{ uid: 901, id: 'shuttle', up: false }]; s.c.draw = Array.from({ length: 12 }, (_, i) => ({ uid: 910 + i, id: 'sailknot', up: false }));
  s.mail('shuttle');
  eq(s.p.block, 14); eq(s.c.hand.length, 2);
  s.end(); eq(s.c.color, 3); eq(s.c.energy, 3);
  s.end(); eq(s.c.energy, 4); eq(s.c.color, 3);
  const m = scene({ relics: ['tidemast'] });
  eq(m.c.energy, 4);
  const f = scene({ relics: ['fireflycoach'], draw: Array(20).fill('shuttle') });
  f.end(); eq(f.c.hand.length, 5); f.end(); eq(f.c.hand.length, 7);
  const g = scene({ relics: ['moongovernor'], hand: Array(7).fill('eaves'), foe: { hp: 200 } });
  for (let i = 0; i < 4; i++) g.play('eaves');
  assert.throws(() => g.play('eaves'), RuleError);
  const d = scene({ relics: ['dawnport'] });
  eq(d.p.str, 3); eq(d.p.dex, 3);
});

test('药水：直伤无视格挡，满血不可喝，空槽报错', () => {
  const s = scene({ foe: { hp: 30, block: 50 }, run: { potions: ['emberwash', 'honeydew'] } });
  s.x.potion(0, s.foe.uid);
  eq(s.foe.hp, 12); eq(s.foe.block, 50); eq(s.run.potions[0], null);
  assert.throws(() => s.x.potion(1), RuleError);
  assert.throws(() => s.x.potion(0), RuleError);
  s.run.hp = 60; s.x.potion(1); eq(s.run.hp, 72);
});

test('逆风：第 16 轮敌人加力并计入意图，第 26 回合玩家失血', () => {
  const s = scene({ turn: 16 });
  eq(forecast(s.run).loss, 7);
  const t = scene({ turn: 25, foe: { move: 1 } });
  t.end();
  eq(t.run.hp, 74); eq(t.c.turn, 26);
});

test('结束回合的推演另列下回合开始的中毒与逆风失血', () => {
  const s = scene({ player: { poison: 3 }, foe: { move: 1 } });
  const f = forecast(s.run);
  eq(f.loss, 0); assert.deepEqual(f.later, { gust: 0, poison: 3 }); eq(f.dead, false);
  s.end(); eq(s.run.hp, 76 - f.later.poison);
  const boss = scene({ enemies: ['clockstag'], foe: { move: 1 } });
  eq(forecast(boss.run).later.poison, 3, '敌人本轮新施加的中毒也算在内');
  const d = scene({ turn: 26, player: { poison: 2 }, foe: { move: 1 }, run: { hp: 6 } });
  const g = forecast(d.run);
  assert.deepEqual(g.later, { gust: 4, poison: 2 }); eq(g.dead, true);
  d.end(); eq(d.c.result, 'lose');
});

test('预览不改状态、不动随机数、不揭示抽牌', () => {
  const s = scene({ hand: ['goldwhistle', 'foldreply'], draw: ['longday', 'ribbon'], energy: 3, color: 2, relics: ['buoycup'] });
  const before = JSON.stringify(s.run);
  const v = previewAction(s.run, { type: 'play', uid: s.find('goldwhistle').uid, target: s.foe.uid });
  eq(v.unknown, 1); assert.ok(v.run.combat.hand.some(k => k.id === null));
  forecast(s.run);
  eq(JSON.stringify(s.run), before);
});

test('连锁超限抛出可回滚的错误', () => {
  const s = scene({});
  assert.throws(() => { for (;;) s.x.block(1); }, LimitError);
});

test('上限：能量 12、风彩 8、格挡 999、每回合 30 张', () => {
  const s = scene({ energy: 11, color: 7, player: { block: 990 } });
  s.x.gainEnergy(5); s.x.gainColor(5); s.x.block(50);
  eq(s.c.energy, 12); eq(s.c.color, 8); eq(s.p.block, 999);
  const p = scene({ hand: ['eaves'], t: { plays: 30, attacks: 0, spent: 0, spends: 0, mailed: false } });
  assert.throws(() => p.play('eaves'), RuleError);
});

// 逐张验证：[原版, 升级版] 期望，局面为 4 风彩（岚沐）或 4 芽灯（禾铃）、6 能量、敌人 200 血、抽牌堆 5 张。
const EXPECT = {
  shuttle: { dmg: [7, 10] }, sailknot: { block: [6, 9] }, masttip: { dmg: [5, 8], color: [6, 7] },
  foldreply: { block: [7, 10] }, finchtail: { dmg: [8, 12] }, eaves: { dmg: [3, 5], color: [5, 5], cost: [0, 0] },
  rainbowline: { block: [5, 8], color: [6, 6] }, cloudparcel: { dmg: [13, 16], vuln: [1, 2], cost: [2, 2] },
  bluesail: { block: [12, 15], color: [3, 3] }, goldwhistle: { dmg: [6, 9], color: [3, 3], hand: [1, 1] },
  sixshears: { dmg: [17, 20], color: [1, 1] }, skywell: { cost: [1, 0] }, ribbon: {}, longday: { cost: [2, 2] },
  sevenwindow: { dmg: [21, 28], color: [0, 0], cost: [2, 2] }, kitedock: { block: [8, 8], color: [8, 8], cost: [1, 0], exhaust: true },
  cornerstone: { dmg: [8, 11] },
  twinkites: { dmg: [6, 9] }, dawnmist: { color: [5, 7], hand: [2, 2] }, skyport: { color: [7, 8], cost: [0, 0], exhaust: true },
  sunsetnet: { block: [14, 18], cost: [2, 2] }, cloudruler: { dmg: [8, 8] }, lowpass: { weak: [1, 2], block: [4, 6] },
  shuttlebox: { hand: [2, 3], exhaust: true }, duskgather: { dmg: [22, 26], color: [0, 0], cost: [2, 2] }, lampship: { block: [7, 10] },
  wavecrest: { dmg: [11, 15], weak: [1, 1], cost: [2, 2] }, windsleeve: { color: [2, 2], cost: [-1, -1], hand: [2, 3], exhaust: true },
  prismpedal: { dmg: [9, 13], str: [1, 1] }, cloudtailor: {}, clearsign: {}, thousandsails: { dmg: [21, 21], cost: [3, 2] },
  dawnlower: { block: [18, 24], dex: [2, 2], cost: [2, 2], exhaust: true }, sandfold: { block: [7, 10] },
  bellpaddle: { dmg: [7, 11], cost: [0, 0], exhaust: true }, bridgenote: { cost: [1, 0], hand: [1, 1], nextEnergy: [2, 2], exhaust: true },
  calmsail: { weak: [1, 1], block: [4, 8] }, twoshores: {}, dawnbell: { block: [13, 18], cost: [2, 2], nextEnergy: [1, 1], nextDraw: [2, 2], exhaust: true },
  starrite: { cost: [2, 1] },
  dewsling: { dmg: [6, 9] }, reedcape: { block: [6, 9] }, springvial: { dmg: [4, 4], poison: [3, 5] }, naphouse: { block: [5, 8], buds: [6, 6] },
  fluffrain: { dmg: [4, 6], poison: [1, 2] }, brooksprout: { buds: [5, 5], block: [3, 5], cost: [0, 0] }, mintwax: { poison: [4, 6] },
  wakestaff: { dmg: [7, 10], buds: [5, 5] }, hedgepath: { block: [5, 8], hand: [1, 1] }, budlantern: { buds: [6, 6], hand: [1, 1], cost: [1, 0] },
  amberfruit: { dmg: [14, 18], cost: [2, 2] }, nutshell: { block: [13, 17], buds: [5, 5], cost: [2, 2] }, vinetug: { weak: [1, 2], poison: [2, 3] },
  greenstamp: { dmg: [8, 12] }, lampmoth: { dmg: [3, 5], cost: [0, 0] }, seedpack: { hand: [2, 3], exhaust: true },
  earlybloom: { buds: [3, 3], block: [6, 6], poison: [2, 2], cost: [1, 0], blooms: [1, 1] }, vinecabin: {}, veinrub: { dmg: [7, 10] }, drizzle: {},
  moonshears: { dmg: [21, 24], buds: [1, 1] }, mossguest: { block: [8, 12] }, airing: { hand: [2, 2], buds: [4, 6], pick: true },
  hushspores: { poison: [4, 6], weak: [1, 1], cost: [2, 2] }, streamsow: { dmg: [12, 16], poison: [4, 4], cost: [2, 2] },
  mistsprout: { buds: [2, 2], cost: [-1, -1], hand: [2, 3], exhaust: true }, summerhall: { cost: [2, 2] },
  bellfeast: { poison: [9, 12], buds: [1, 1], block: [6, 6], cost: [2, 2], blooms: [1, 1], exhaust: true }, glassroots: { block: [12, 12], cost: [2, 1] },
  forestmail: {}, petalrise: { dmg: [15, 21], cost: [2, 2] }, rainpick: { buds: [3, 3], block: [6, 6], poison: [2, 2], hand: [2, 2], cost: [1, 0], blooms: [1, 1], exhaust: true },
  petal: { block: [2, 2], buds: [5, 5], cost: [0, 0], exhaust: true },
  plume: { dmg: [4, 4], color: [5, 5], cost: [0, 0], exhaust: true },
};
for (const def of CARD_LIST) for (const up of def.rarity === 'temp' ? [0] : [0, 1]) {
  test(`${def.name}${up ? '（升级）' : ''}：执行与文案一致`, () => {
    const want = EXPECT[def.id];
    const ling = def.pool === 'ling', filler = ling ? 'dewsling' : 'shuttle';
    const s = scene({ char: ling ? 'ling' : 'lan', hand: [def.id + (up ? '+' : '')], draw: Array(5).fill(filler), energy: 6, [ling ? 'buds' : 'color']: 4, foe: { hp: 200, maxHp: 200 } });
    if (want.pick) s.x.pick = s.c.draw.at(-1).uid;
    s.play(def.id);
    const get = (k, d) => (want[k] ? want[k][up] : d);
    eq(200 - s.foe.hp, get('dmg', 0)); eq(s.p.block, get('block', 0)); eq(s.c.color, get('color', ling ? 0 : 4));
    eq(s.c.buds, get('buds', ling ? 4 : 0)); eq(s.foe.poison, get('poison', 0)); eq(s.c.n.blooms, get('blooms', 0));
    eq(6 - s.c.energy, get('cost', 1)); eq(s.foe.vuln, get('vuln', 0)); eq(s.c.hand.length, get('hand', 0));
    eq(s.foe.weak, get('weak', 0)); eq(s.p.str, get('str', 0)); eq(s.p.dex, get('dex', 0));
    eq(s.c.next.energy, get('nextEnergy', 0)); eq(s.c.next.draw, get('nextDraw', 0));
    eq(s.c.exhaust.length, want.exhaust ? 1 : 0); eq(s.c.powers.length, def.type === 'power' ? 1 : 0);
    const text = plainText(describe(def.id, !!up));
    assert.ok(text.length > 3 && !/undefined|NaN|\[object/.test(text), text);
  });
}

test('本回合已寄信的条件牌', () => {
  const s = scene({ hand: ['shuttle', 'cornerstone', 'foldreply'], draw: ['eaves'], energy: 3, foe: { hp: 100 } });
  s.mail('shuttle'); s.play('cornerstone');
  eq(s.p.block, 4);
  s.play('foldreply');
  eq(s.p.block, 11); assert.deepEqual(ids(s.c.hand), ['eaves']);
});

test('战斗副本与永久牌组隔离', () => {
  const s = scene({});
  assert.ok(s.run.deck.every(d => ![...s.c.hand, ...s.c.draw].some(k => k.uid === d.uid)));
  assert.ok(Battle);
});

/* ---------- 第 2 轮 ---------- */

test('同一局面：蓄色爆发与分次花费', () => {
  const start = () => scene({ enemies: ['tideidol'], hand: ['ribbon', 'bluesail', 'goldwhistle', 'duskgather'], draw: ['shuttle', 'shuttle'], energy: 3, color: 6, foe: { hp: 200, maxHp: 200 } });
  const burst = start();
  burst.play('duskgather');
  eq(200 - burst.foe.hp, 28); eq(burst.c.color, 0); eq(burst.c.t.spends, 1); eq(burst.p.block, 0);
  eq(forecast(burst.run).loss, 10);
  const steady = start();
  steady.play('ribbon'); steady.play('bluesail'); steady.play('goldwhistle');
  eq(200 - steady.foe.hp, 6); eq(steady.c.color, 4); eq(steady.c.t.spends, 2);
  eq(steady.p.block, 8 + 4 + 3 + 3); eq(steady.c.hand.length, 2);
  eq(forecast(steady.run).loss, 0);
});

test('灯船掩护与万帆归湾按本回合已花风彩加基数，力量敏捷另算', () => {
  const s = scene({ hand: ['duskgather', 'lampship', 'thousandsails'], enemies: ['windbun', 'windbun'], energy: 12, color: 5, player: { str: 1, dex: 1 }, foe: { hp: 200 } });
  s.c.enemies[1].hp = 200;
  s.play('duskgather'); eq(s.foe.hp, 200 - 26);
  s.play('lampship'); eq(s.p.block, 7 + 10 + 1);
  s.play('thousandsails'); eq(s.foe.hp, 200 - 26 - 32); eq(s.c.enemies[1].hp, 200 - 32);
});

test('来信条件牌：扫云尺、兜住落日、白沙折页', () => {
  const letter = id => ({ id, letter: true });
  const s = scene({ hand: [letter('cloudruler'), letter('sunsetnet'), letter('sandfold')], draw: ['shuttle', 'shuttle', 'shuttle'], energy: 6, foe: { hp: 100, maxHp: 100 } });
  s.play('cloudruler'); eq(s.foe.hp, 87);
  s.play('sunsetnet'); eq(s.p.block, 14); eq(s.p.dex, 1);
  s.play('sandfold'); eq(s.p.block, 22); eq(s.c.hand.length, 2);
});

test('折光踏板每张每场一次，且看打出前的风彩', () => {
  const s = scene({ hand: ['prismpedal', 'prismpedal', 'prismpedal'], energy: 6, color: 4, foe: { hp: 200 } });
  s.play('prismpedal'); eq(s.p.str, 1);
  const first = s.c.discard[0];
  s.c.discard = []; s.c.hand.push(first);
  s.x.atoms = 0; s.x.play(first.uid, s.foe.uid); eq(s.p.str, 1, '同一张不再触发');
  s.play('prismpedal'); eq(s.p.str, 2, '另一张单独计次');
  s.c.color = 3; s.play('prismpedal'); eq(s.p.str, 2);
});

test('剪云学徒只认第二张攻击，进场前错过不补', () => {
  const s = scene({ hand: ['shuttle', 'shuttle', 'cloudtailor+', 'shuttle'], energy: 9, color: 0, foe: { hp: 200 } });
  s.play('shuttle'); s.play('shuttle'); s.play('cloudtailor'); s.play('shuttle');
  eq(s.c.color, 0); eq(s.p.block, 0);
  const t = scene({ hand: ['cloudtailor+', 'shuttle', 'shuttle', 'shuttle'], energy: 9, color: 0, foe: { hp: 200 } });
  t.play('cloudtailor'); t.play('shuttle'); eq(t.c.color, 0);
  t.play('shuttle'); eq(t.c.color, 2); eq(t.p.block, 3);
  t.play('shuttle'); eq(t.c.color, 2);
});

test('晴空签收每场 3 次（升级 4 次），寄星仪式每场 2 次且不追溯', () => {
  for (const [id, cap] of [['clearsign', 3], ['clearsign+', 4]]) {
    const s = scene({ hand: [id, 'shuttle'], draw: Array(30).fill('sailknot'), energy: 9, foe: { hp: 900, maxHp: 900 }, run: { hp: 900, maxHp: 900 } });
    s.play('clearsign');
    for (let i = 0; i < 6; i++) { s.x.atoms = 0; s.x.mail(s.c.hand.find(k => !k.letter).uid); s.end(); }
    eq(s.p.str, cap);
  }
  const r = scene({ hand: [{ id: 'starrite', letter: true }, ...Array(3).fill(0).map(() => ({ id: 'eaves', letter: true }))], energy: 9, foe: { hp: 200 } });
  r.play('starrite'); eq(r.p.str, 0);
  for (let i = 1; i <= 3; i++) { r.play('eaves'); eq(r.p.str, Math.min(i, 2)); eq(r.p.dex, Math.min(i, 2)); }
});

test('下回合能量与抽牌只兑现一次，两岸邮差不吃敏捷', () => {
  const s = scene({ hand: ['dawnbell', 'bridgenote', 'twoshores', 'shuttle'], draw: Array(30).fill('sailknot'), energy: 9, player: { dex: 3 }, foe: { hp: 200 } });
  s.play('twoshores'); s.play('dawnbell'); s.play('bridgenote');
  eq(s.p.block, 16);
  s.mail('shuttle'); eq(s.p.block, 20);
  s.end(); eq(s.c.energy, 6); eq(s.c.hand.length, 7);
  s.end(); eq(s.c.energy, 3); eq(s.c.hand.length, 5);
});

test('留风袖风彩不足仍消耗，不给收益', () => {
  const s = scene({ hand: ['windsleeve'], draw: ['shuttle'], energy: 1, color: 1 });
  s.play('windsleeve');
  eq(s.c.color, 1); eq(s.c.energy, 1); eq(s.c.hand.length, 0); eq(s.c.exhaust.length, 1);
});

test('织风梭匣满手时多出的彩羽签进弃牌堆', () => {
  const s = scene({ hand: ['shuttlebox+', ...Array(8).fill('shuttle')], energy: 3 });
  s.play('shuttlebox');
  eq(s.c.hand.length, 10); eq(ids(s.c.discard).filter(k => k === 'plume').length, 1);
});

test('第 2 轮遗物：量杯、木笛、别针、音叉、印盒', () => {
  const s = scene({ relics: ['dropcup', 'twinflute', 'lightpin', 'sailfork', 'heronseal'], hand: ['ribbon', { id: 'eaves', letter: true }, 'eaves', 'eaves', 'eaves', 'skywell'], draw: Array(20).fill('shuttle'), enemies: ['windbun', 'windbun'], energy: 9, foe: { hp: 90, maxHp: 90 }, run: { hp: 50, potions: ['tidesoda', null] } });
  s.play('ribbon'); eq(s.p.block, 10);
  s.play('skywell'); eq(s.p.block, 10);
  s.play('eaves'); eq(s.foe.vuln, 1); eq(s.c.enemies[1].vuln, 1); eq(s.foe.hp, 87);
  s.play('eaves'); eq(s.p.block, 10); s.play('eaves'); eq(s.p.block, 14); s.play('eaves'); eq(s.p.block, 14);
  s.x.potion(0); eq(s.run.hp, 53); eq(s.c.energy, 9 - 2 + 2);
  s.end(); eq(s.c.hand.length, 7); s.end(); eq(s.c.hand.length, 5);
});

test('第 2 轮药水：汽水、紫藤雾、雪羽酊、晨饮、苏打', () => {
  const s = scene({ hand: ['shuttle'], draw: ['eaves'], discard: ['ribbon'], enemies: ['windbun', 'windbun'], energy: 11, run: { potions: ['tidesoda', 'wisteria'] } });
  s.x.potion(0); eq(s.c.energy, 12);
  s.run.potions[0] = 'tidesoda'; assert.throws(() => s.x.potion(0), /能量/);
  s.x.potion(1, s.c.enemies[1].uid); eq(s.c.enemies[1].poison, 8); eq(s.foe.poison, 0);
  s.run.potions = ['snowplume', 'ambermorn'];
  s.x.potion(0); s.x.potion(1); eq(s.foe.weak, 2); eq(s.c.enemies[1].weak, 2); eq(s.p.str, 2);
  s.run.potions = ['bluebell', 'bluebell'];
  s.x.potion(0); eq(s.c.hand.length, 3);
  assert.throws(() => s.x.potion(1), /没有牌/); eq(s.run.potions[1], 'bluebell');
  s.c.discard.push({ uid: 999, id: 'eaves', up: false }); while (s.c.hand.length < 10) s.c.hand.push({ uid: 2000 + s.c.hand.length, id: 'eaves', up: false });
  assert.throws(() => s.x.potion(1), /已满/);
});

test('首领越过半血：已公开的行动照常，之后换循环', () => {
  const s = scene({ enemies: ['organship'], foe: { hp: 60, move: 3 } });
  s.x.directDamage(s.foe, 1, '测试');
  eq(s.foe.hp, 59); eq(s.foe.pending, true); eq(s.foe.phase, 0); eq(s.foe.move, 3);
  eq(forecast(s.run).loss, 12);
  s.end();
  eq(s.run.hp, 64); eq(s.foe.phase, 1); eq(s.foe.move, 0); eq(s.foe.pending, false);
  assert.deepEqual(chargedHit(s.run, s.foe), { n: 18, t: 1 });
  s.end(); eq(s.run.hp, 64);
  s.end(); eq(s.run.hp, 46);
  s.x.directDamage(s.foe, 30, '测试'); eq(s.foe.pending, false, '第二段不再转');
});

test('恰好高于阈值不转，三名首领阈值为 59、84、112', () => {
  for (const [id, line] of [['organship', 59], ['clockstag', 84], ['sunloom', 112]]) {
    const s = scene({ enemies: [id], foe: { hp: line + 2 } });
    s.x.directDamage(s.foe, 1, '测试'); eq(s.foe.pending, false);
    s.x.directDamage(s.foe, 1, '测试'); eq(s.foe.pending, true);
  }
});

test('连击途中越线不打断；公开的是蓄势时，预告的那一击也要兑现', () => {
  const s = scene({ enemies: ['organship'], hand: ['finchtail'], energy: 3, foe: { hp: 62, block: 0 } });
  s.play('finchtail'); eq(s.foe.hp, 54); eq(s.foe.move, 0);
  const { phase } = ENEMIES.mistbeak;
  ENEMIES.mistbeak.phase = { title: '测试', hint: '', moves: [[{ op: 'atk', n: 1, t: 1 }]] };
  try {
    const m = scene({ enemies: ['mistbeak'], foe: { hp: 37, move: 2 } });
    m.x.directDamage(m.foe, 1, '测试'); eq(m.foe.pending, true);
    m.end(); eq(m.foe.phase, 0); eq(m.foe.move, 3); eq(m.run.hp, 76);
    m.end(); eq(m.run.hp, 55); eq(m.foe.phase, 1);
  } finally { ENEMIES.mistbeak.phase = phase; }
});

test('双敌：雀先攻 4，铃球再上易伤；下一轮 8 + 7 = 15，之后易伤归零', () => {
  const s = scene({ enemies: ['foldfinch', 'bellorb'] });
  eq(forecast(s.run).loss, 4);
  s.end(); eq(s.run.hp, 72); eq(s.p.vuln, 1);
  const f = forecast(s.run);
  eq(f.loss, 15); assert.deepEqual(Object.values(f.foes).map(k => k.through), [8, 7]);
  s.end(); eq(s.run.hp, 57); eq(s.p.vuln, 0);
});

test('每种敌人按行动谱循环一遍，推演与实际失血一致', () => {
  for (const def of ENEMY_LIST) for (const phase of def.phase ? [0, 1] : [0]) {
    const s = scene({ enemies: [def.id], foe: { hp: 9999, maxHp: 9999 }, run: { hp: 999, maxHp: 999 } });
    s.foe.phase = phase; s.foe.maxHp = phase ? 9999 : 10;
    const n = movesOf(s.foe).length;
    for (let i = 0; i < n + 1; i++) {
      eq(s.foe.move, i % n);
      const f = forecast(s.run), before = s.run.hp;
      s.end();
      eq(before - s.run.hp, f.loss + f.later.poison, `${def.name} 第 ${i + 1} 步`);
    }
  }
});

test('牌面标出当前可触发的条件与实际数值', () => {
  const s = scene({ hand: ['duskgather', { id: 'cloudruler', letter: true }, 'cornerstone', 'prismpedal'], color: 4, player: { str: 1 } });
  const parts = id => describe(id, false, liveContext(s.run, null, s.find(id)));
  eq(parts('duskgather').find(p => p.v === 10).live, 23);
  eq(parts('cloudruler').find(p => p.s).met, true);
  eq(parts('cornerstone').find(p => p.s).met, false);
  eq(parts('prismpedal').find(p => p.s).met, true);
});

test('战斗记录有回合小结', () => {
  const s = scene({ hand: ['shuttle', 'bluesail'], energy: 3, color: 1 });
  s.play('shuttle'); s.play('bluesail'); s.end();
  assert.ok(s.c.log.some(l => l.text === '本回合小结：造成 7 伤害，得 12 格挡，花 1 风彩（1 次）'));
});
