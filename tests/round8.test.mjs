// 第 8 轮：结局与战报文字、挥手告别、旧规则存档续玩、术语统一。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { act, newRun, SAVE_VERSION } from '../src/core/run.js';
import { postcard } from '../src/core/postcard.js';
import { validateRun } from '../src/validate.js';
import { ACTS } from '../src/data/acts.js';
import { CARDS } from '../src/data/cards.js';
import { EVENT_LIST } from '../src/data/events.js';
import * as S from '../src/ui/screens.js';

const dir = new URL('./replays/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const files = readdirSync(dir, { recursive: true }).filter(f => /^(builds\/)?[^/]+\.json$/.test(f));
/** 逐步走一份现行记录，把每个阶段交给 see。 */
const walk = (log, see) => { let run = newRun(log); for (const a of log.actions) { run = act(run, a).run; see(run); } return run; };

test('明信片：两名角色各有归航的话，败局按所在的一幕落款', () => {
  const ends = files.map(f => walk(read(f), () => {})), last = r => postcard(r).at(-1);
  const wins = Object.fromEntries(ends.filter(r => r.result === 'win').map(r => [r.char, last(r)]));
  assert.notEqual(wins.lan, wins.ling); for (const t of Object.values(wins)) assert.match(t, /记得开窗。$/);
  for (const r of ends.filter(k => k.result === 'lose')) assert.equal(last(r), ACTS[r.act - 1].cared);
});

test('幕间、奖励与结局页：文字完整，数字与路线记录一致', () => {
  let rewards = 0, breaks = 0;
  for (const f of files) {
    const end = walk(read(f), run => {
      if (run.phase === 'reward') { const p = run.path.at(-1), html = S.reward(run); rewards++; assert.ok(html.includes(`${p.turns} 回合`)); assert.ok(html.includes(p.taken ? `失去 ${p.taken} 生命` : '没有失血')); assert.doesNotMatch(html, /undefined|NaN/); }
      if (run.phase === 'interlude') { const from = run.interlude.from, html = S.interlude(run), met = run.stats.memories.filter(m => m.act === from).at(-1); breaks++; assert.ok(html.includes(ACTS[from - 1].lit)); if (met) assert.ok(html.includes(met.text)); assert.doesNotMatch(html, /undefined|NaN/); }
    });
    const html = S.over(end, { ms: 0 }), n = end.path.filter(p => p.turns).length;
    assert.ok(html.includes(`逐场战报（${n} 场）`)); assert.equal(html.split('封</span></li>').length + html.split('没有收信</span></li>').length - 2, n); assert.doesNotMatch(html, /undefined|NaN/);
    assert.equal(html.includes('class="fell"'), end.result === 'lose');
  }
  assert.ok(rewards > 50 && breaks >= 10);
});

test('从旧版迁移来的战斗没有失血记录，战报就不写，也不冒出空值', () => {
  const saves = JSON.parse(readFileSync(new URL('./fixtures/old-saves.json', import.meta.url), 'utf8'));
  return import('../src/save.js').then(({ migrateRun }) => { for (const [name, s] of Object.entries(saves)) { const run = migrateRun(s), html = run.phase === 'over' ? S.over(run, {}) : run.phase === 'reward' ? S.reward(run) : ''; assert.doesNotMatch(html, /undefined|NaN/, name); } });
});

test('每个事件都有一句道别，不与正文重复', () => {
  const all = EVENT_LIST.map(e => e.bye); assert.equal(new Set(all).size, EVENT_LIST.length);
  for (const e of EVENT_LIST) { assert.match(e.bye, /^[^A-Za-z]{8,40}。$/u, e.name); assert.ok(!e.lines.join('').includes(e.bye)); }
});

test('规则第 6 版时存下的战斗能直接续玩，不需要迁移', () => {
  assert.equal(SAVE_VERSION, 6);
  const log = read('v6/ling-plan-1002-win.json'); let run = newRun(log), fights = 0;
  for (const a of log.actions.slice(0, 120)) {
    const r = act(run, a); if (!r.ok || r.run.result) break; run = r.run; assert.equal(validateRun(JSON.parse(JSON.stringify(run))), null); if (run.combat) fights++;
  }
  assert.ok(fights > 5); assert.deepEqual(CARDS.reedcape.fx, [{ op: 'block', n: [5, 9] }]);
});

test('第 4 版存档：没有难度字段，补成顺风，敌人生命按剩余比例换算，还能续玩', async () => {
  const { migrateRun } = await import('../src/save.js'), v5 = JSON.parse(readFileSync(new URL('./fixtures/old-saves.json', import.meta.url), 'utf8'))['v5-lan-boss'];
  // 第 5 版只加了难度字段，把它去掉就是第 4 版的样子。
  const v4 = structuredClone(v5); v4.v = 4; delete v4.diff; for (const e of v4.combat.enemies) delete e.diff;
  const run = migrateRun(v4); assert.equal(validateRun(run), null); assert.deepEqual(run, migrateRun(v5));
  assert.ok(act(run, { type: 'endTurn' }).ok);
});

test('术语统一：同一件事只用一个叫法', () => {
  const src = new URL('../src/', import.meta.url), text = readdirSync(src, { recursive: true }).filter(f => /^(ui|data|core)\/.*\.js$/.test(f)).map(f => readFileSync(new URL(f, src), 'utf8').split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).map(l => l.replace(/\/\/ .*$/, '').replace(/\/\*.*?\*\//g, '')).join('\n')).join('\n');
  for (const [bad, good] of [['怪物', '幻兽或敌人'], ['护甲', '格挡'], ['血量', '生命'], ['掉血', '失血'], ['扣血', '失去生命'], ['关卡', '层'], ['牌库', '牌组或抽牌堆'], ['墓地', '弃牌堆'], ['法力', '能量'], ['回血', '回复生命'], ['本局', '这一程']]) assert.ok(!text.includes(bad), `“${bad}”应写成“${good}”`);
});
