// 交付检查：内容数量、静态入口、站外地址、密钥、界面文字和文档链接。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, plainText } from '../src/core/describe.js';
import { CARD_LIST, CHARACTERS, PERMANENT } from '../src/data/cards.js';
import { DIFFS } from '../src/data/diffs.js';
import { ENEMY_LIST } from '../src/data/enemies.js';
import { EVENT_LIST } from '../src/data/events.js';
import { POTIONS } from '../src/data/potions.js';
import { RELIC_LIST } from '../src/data/relics.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const walk = dir => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const read = f => readFileSync(join(root, f), 'utf8');
const shipped = ['index.html', 'styles.css', ...walk('src')];
const count = (list, f) => list.reduce((o, x) => { o[f(x)] = (o[f(x)] || 0) + 1; return o; }, {});

test('内容数量与开发提示词一致', () => {
  assert.equal(PERMANENT.length, 72);
  assert.deepEqual(count(PERMANENT, c => c.pool), { lan: 32, ling: 32, shared: 8 });
  assert.equal(CARD_LIST.length - PERMANENT.length, 2, '临时牌');
  assert.equal(RELIC_LIST.length, 18);
  assert.equal(Object.keys(POTIONS).length, 8);
  assert.equal(EVENT_LIST.length, 9);
  assert.deepEqual(count(EVENT_LIST, e => e.act), { 1: 3, 2: 3, 3: 3 });
  assert.equal(ENEMY_LIST.length, 21);
  assert.deepEqual(count(ENEMY_LIST, e => e.act), { 1: 7, 2: 7, 3: 7 });
  assert.equal(ENEMY_LIST.filter(e => e.tier === 'boss').length, 3);
  assert.deepEqual([Object.keys(CHARACTERS).length, Object.keys(DIFFS).length], [2, 3]);
});

test('网站只有本地文本文件，没有站外地址、联网调用和动态执行', () => {
  for (const f of shipped) {
    assert.match(f, /\.(html|css|js)$/, `${f} 不是文本源文件`);
    const text = read(f);
    assert.deepEqual([...text.matchAll(/(?:https?:|wss?:)?\/\/[\w-]+\.[\w.-]+[^\s'"`)]*/g)].map(m => m[0]).filter(u => u !== 'http://www.w3.org/2000/svg'), [], f);
    assert.doesNotMatch(text, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\beval\s*\(|new Function|document\.write|debugger|console\.|@import|@font-face/, f);
  }
  assert.match(read('index.html'), /default-src 'none'/); assert.match(read('index.html'), /connect-src 'none'/);
});

test('模块都用相对路径引用，文件存在，没有闲置模块', () => {
  const used = new Set(['src/ui/app.js']);
  for (const f of walk('src')) for (const [, to] of read(f).matchAll(/(?:from|import)\s*'([^']+)'/g)) {
    assert.match(to, /^\.\.?\//, `${f} 引用了 ${to}`);
    const at = join(dirname(f), to); assert.ok(existsSync(join(root, at)), `${f} 缺少 ${to}`); used.add(at);
  }
  assert.deepEqual(walk('src').filter(f => !used.has(f)), []);
  for (const [, to] of read('index.html').matchAll(/(?:src|href)="(?!data:)([^"]+)"/g)) assert.ok(to.startsWith('./') && existsSync(join(root, to)), to);
});

test('仓库文本里没有密钥', () => {
  const bad = /\bsk-[A-Za-z0-9_-]{16,}|\bAKIA[0-9A-Z]{16}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bAIza[\w-]{30,}|\bxox[abp]-|BEGIN [A-Z ]*PRIVATE KEY/;
  for (const f of ['index.html', 'styles.css', 'README.md', 'package.json', ...walk('src'), ...walk('tests'), ...walk('docs')].filter(f => !/\.webp$/.test(f) && f !== relative(root, fileURLToPath(import.meta.url)))) assert.doesNotMatch(read(f), bad, f);
});

test('玩家看到的内容文字都是中文', () => {
  const strings = (o, key, out = []) => { if (typeof o === 'string') { if (/[一-鿿]/.test(o)) out.push(o); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) strings(v, k, out); return out; };
  // 牌文按数值现算，原版与升级版都要展开来看。
  const faces = CARD_LIST.flatMap(c => (c.rarity === 'temp' ? [false] : [false, true]).map(up => plainText(describe(c.id, up))));
  assert.equal(faces.length, 146);
  const all = [...faces, ...strings([CARD_LIST, CHARACTERS, DIFFS, ENEMY_LIST, EVENT_LIST, POTIONS, RELIC_LIST])];
  for (const s of all) assert.doesNotMatch(s.replace(/\{[^}]*\}|\$\{[^}]*\}|<[^>]*>/g, ''), /[A-Za-z]{2,}/, s);
  for (const x of [...CARD_LIST, ...ENEMY_LIST, ...EVENT_LIST, ...RELIC_LIST, ...Object.values(POTIONS)]) assert.match(x.name, /^[一-鿿·]+$/, x.id);
});

test('说明文档里的本地链接都有效', () => {
  for (const f of ['README.md', ...walk('docs').filter(f => f.endsWith('.md'))]) for (const [, to] of read(f).matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g)) assert.ok(existsSync(join(root, dirname(f), decodeURIComponent(to.split('#')[0]))), `${f} 的链接 ${to}`);
});
