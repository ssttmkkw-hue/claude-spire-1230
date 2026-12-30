// 内容定义校验：字段、数值、引用和配图逐项核对，录错一个数就会在这里失败。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, CARD_LIST, CHARACTERS, POOL, RARITY, TYPE, val } from '../src/data/cards.js';
import { RELICS, RELIC_LIST, RELIC_RARITY } from '../src/data/relics.js';
import { POTION_LIST } from '../src/data/potions.js';
import { ENEMIES, ENEMY_LIST } from '../src/data/enemies.js';
import { GLOSSARY } from '../src/data/acts.js';
import { describe, plainText } from '../src/core/describe.js';
import { cardArt } from '../src/art/cards.js';
import { ACTORS } from '../src/art/actors.js';
import { potionIcon, relicIcon } from '../src/art/icons.js';
import { DEFS } from '../src/art/defs.js';
import { DECKS, harbor, SCENES } from '../src/art/scenes.js';
import { readFileSync } from 'node:fs';

/** 每种效果允许的字段。值为真表示必填。 */
const OPS = {
  hit: { n: 1, times: 0, all: 0, perSpent: 0, perBloom: 0, after: 0 }, spendHit: { n: 1, per: 1 }, budHit: { n: 1, per: 1, upTo: 1 },
  block: { n: 1, perSpent: 0, perPoison: 0 }, color: { n: 1 }, fillColor: {}, bud: { n: 1 }, fillBud: {}, bloom: {}, draw: { n: 1 }, discard: {},
  energy: { n: 1 }, str: { n: 1 }, dex: { n: 1 }, weak: { n: 1, all: 0 }, vuln: { n: 1, all: 0 }, poison: { n: 1, all: 0 }, spread: { cap: 1 },
  make: { card: 1, n: 1 }, spend: { n: 0, upTo: 0, res: 0, then: 0, each: 0 }, if: { cond: 1, then: 1, once: 0, turnKey: 0 }, nextEnergy: { n: 1 }, nextDraw: { n: 1 },
};
const CONDS = ['mailed', 'received', 'letter', 'color4', 'poisoned'];
const whole = x => (Array.isArray(x) ? x.length === 2 && x.every(n => Number.isInteger(n) && n >= 0) : Number.isInteger(x) && x >= 0);

function checkFx(fx, where) {
  for (const e of fx) {
    const spec = OPS[e.op];
    assert.ok(spec, `${where} 未知效果 ${e.op}`);
    for (const k of Object.keys(e)) assert.ok(k === 'op' || k in spec, `${where} 的 ${e.op} 有多余字段 ${k}`);
    for (const [k, must] of Object.entries(spec)) if (must) assert.ok(k in e, `${where} 的 ${e.op} 缺 ${k}`);
    for (const k of ['n', 'times', 'per', 'upTo', 'cap', 'perSpent', 'perBloom', 'perPoison']) if (k in e) assert.ok(whole(e[k]), `${where} 的 ${k} 不是非负整数`);
    if (e.op === 'if') assert.ok(CONDS.includes(e.cond), `${where} 条件 ${e.cond}`);
    if (e.op === 'make') assert.equal(CARDS[e.card]?.rarity, 'temp', `${where} 只能生成临时牌`);
    if (e.op === 'spend') assert.ok(('n' in e) !== ('upTo' in e) && !!e.then !== !!e.each, `${where} 花费写法有误`);
    for (const k of ['then', 'each', 'after']) if (e[k]) checkFx(e[k], where);
  }
}

test('卡牌定义：字段、引用、升级差异、编号与名称唯一', () => {
  assert.equal(new Set(CARD_LIST.map(c => c.id)).size, CARD_LIST.length);
  assert.equal(new Set(CARD_LIST.map(c => c.name)).size, CARD_LIST.length);
  for (const c of CARD_LIST) {
    assert.ok(POOL[c.pool] && TYPE[c.type] && RARITY[c.rarity], c.name);
    assert.ok(whole(c.cost) && [0, 1].every(u => val(c.cost, u) <= 3), `${c.name} 费用`);
    checkFx(c.fx, c.name);
    if (c.type === 'power') assert.ok(c.on && c.text && !c.fx.length && !c.exhaust, `${c.name} 能力牌写法`);
    else assert.ok(c.fx.length && !c.on, `${c.name} 缺效果`);
    assert.equal(c.type === 'attack', c.fx.some(e => ['hit', 'spendHit', 'budHit'].includes(e.op)), `${c.name} 类型与效果不符`);
    const face = up => `${val(c.cost, up)}|${plainText(describe(c.id, up))}`;
    if (c.rarity === 'temp') assert.ok(c.exhaust && face(false) === face(true), `${c.name} 临时牌`);
    else assert.notEqual(face(false), face(true), `${c.name} 升级后牌面没有变化`);
  }
});

test('两名角色的资源效果互不混用', () => {
  const uses = JSON.stringify;
  for (const c of CARD_LIST) {
    const code = uses(c.fx) + Object.values(c.on || {}).join('');
    if (c.pool !== 'lan') assert.doesNotMatch(code, /"color"|fillColor|spendHit|perSpent|color4|gainColor|"plume"/, c.name);
    if (c.pool !== 'ling') assert.doesNotMatch(code, /"bud"|fillBud|"bloom"|budHit|perBloom|"buds"|gainBud|"petal"/, c.name);
  }
});

test('起始牌组各 10 张，全部是自己的基础牌，数量与规则一致', () => {
  const count = who => CHARACTERS[who].deck.reduce((m, id) => ({ ...m, [CARDS[id].name]: (m[CARDS[id].name] || 0) + 1 }), {});
  assert.deepEqual(count('lan'), { 晴梭掠: 4, 帆边结: 4, 点亮桅尖: 1, 折风回函: 1 });
  assert.deepEqual(count('ling'), { 露珠弹弓: 4, 苇肩披: 4, 瓶中春汛: 1, 浅眠花房: 1 });
  for (const who of Object.values(CHARACTERS)) {
    assert.ok(who.deck.every(id => CARDS[id].pool === who.id && CARDS[id].rarity === 'basic'));
    assert.equal(RELICS[who.relic].rarity, 'start');
    assert.ok(GLOSSARY[who.res.name] && ACTORS[who.id]);
    assert.equal(who[who.res.key === 'color' ? 'colorCap' : 'budCap'], who.res.cap);
  }
  assert.deepEqual([CHARACTERS.lan.hp, CHARACTERS.ling.hp], [80, 64]);
});

test('每张牌、遗物、药水和敌人都有独立配图，渐变引用存在', () => {
  const arts = [...CARD_LIST.map(c => [c.name, cardArt(c.id)]), ...RELIC_LIST.map(r => [r.name, relicIcon(r.id)]), ...POTION_LIST.map(p => [p.name, potionIcon(p.id)]), ...ENEMY_LIST.map(e => [e.name, ACTORS[e.id] || ''])];
  assert.equal(new Set(arts.map(a => a[1])).size, arts.length, '有重复的图');
  for (const [name, svg] of arts) {
    assert.ok(svg.length > 250 && !svg.includes('undefined'), `${name} 缺图`);
    for (const [, id] of svg.matchAll(/url\(#([\w-]+)\)/g)) assert.ok(DEFS.includes(`id="${id}"`), `${name} 引用了不存在的渐变 ${id}`);
  }
});

test('遗物与敌人定义', () => {
  for (const r of RELIC_LIST) assert.ok(RELIC_RARITY[r.rarity] && r.text.length > 6, r.name);
  assert.deepEqual(['start', 'common', 'rare', 'beacon'].map(k => RELIC_LIST.filter(r => r.rarity === k).length), [2, 7, 5, 4]);
  for (const e of Object.values(ENEMIES)) for (const m of [...e.moves, ...(e.phase?.moves || [])]) for (const op of m) assert.ok(op.op === 'charge' || (whole(op.n) && op.n > 0), e.name);
});

test('场景分层：每层自带渐变，页面内没有重复编号，两种构图都有坐标', () => {
  const all = [...Object.values(SCENES), ...Object.values(DECKS), ...[0, 1, 2, 3].map(harbor)];
  for (const html of all) {
    assert.doesNotMatch(html, /undefined|NaN/);
    assert.doesNotMatch(html.replace(/src="[^"]*"/g, ''), /\bid="/, '页面内的矢量不得自带编号');
    for (const [, uri] of html.matchAll(/src="data:image\/svg\+xml,([^"]*)"/g)) {
      const svg = decodeURIComponent(uri);
      for (const [, id] of svg.matchAll(/url\(#([\w-]+)\)/g)) assert.equal(svg.split(`id='${id}'`).length, 2, `渐变 ${id}`);
    }
    for (const [, style] of html.matchAll(/class="lay (?:far|isle|station|ship)[^>]*style="([^"]*)"/g)) assert.match(style, /--x:.*--px:.*--py:.*--pw:/);
  }
  for (const [name, html] of Object.entries(SCENES)) for (const layer of ['far', 'band', 'ground', 'isle']) assert.ok(html.includes(`lay ${layer}`), `第 ${name} 幕缺 ${layer}`);
  assert.equal(harbor(0).split(' dark"').length - 1, 3); assert.equal(harbor(3).split(' lit"').length - 1, 3);
});

test('角色与幻兽：部件都有旋转轴，首领两阶段各有专属部件，资源随状态亮起', () => {
  for (const [id, svg] of Object.entries(ACTORS)) {
    const parts = [...svg.matchAll(/<g class="a-(?:head|arm|tail|body)"( style="transform-origin:-?\d+px -?\d+px")?/g)];
    assert.ok(parts.length >= 3 && parts.every(p => p[1]), id); assert.doesNotMatch(svg, /\bid="/);
  }
  for (const e of ENEMY_LIST) assert.equal(ACTORS[e.id].includes('class="p1"') && ACTORS[e.id].includes('class="p2"'), !!e.phase, e.name);
  assert.equal(ACTORS.lan.split('class="hue').length - 1, 8); assert.equal(ACTORS.ling.split('class="lamp').length - 1, 6);
});

test('配色对比度：正文 4.5∶1，关键图形 3∶1', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8'), v = n => new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(css)[1];
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const fg of ['ink', 'soft', 'danger', 'leaf']) for (const bg of ['#fff8e7', '#f9ecd0', '#ffffff', '#ffeebf']) assert.ok(ratio(v(fg), bg) >= 4.5, `${fg} 在 ${bg} 上 ${ratio(v(fg), bg).toFixed(2)}`);
  const deep = [...css.matchAll(/--deep: (#[0-9a-f]{6})/g)].map(m => m[1]); assert.equal(deep.length, 3);
  for (const bg of [...deep, '#6b2430', '#573da4', v('danger')]) assert.ok(ratio('#ffffff', bg) >= 4.5, `白字在 ${bg} 上`);
  for (const bg of ['#f4bc58', '#a8e6df', '#ffb1a4', '#f58877', '#8fdcae']) assert.ok(ratio(v('ink'), bg) >= 4.5, `墨字在 ${bg} 上`);
  for (const bg of deep) assert.ok(ratio('#ffe19a', bg) >= 3, `星孔在 ${bg} 上`);
});
