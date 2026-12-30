// 批量跑局：node tests/simulate.mjs --char all --policy all --seed 1000 --runs 100
// 单局轨迹：node tests/simulate.mjs --char ling --seed 1000 --runs 1 --save <目录>   （每局写一份 JSON）
// 重放轨迹：node tests/simulate.mjs --replay <文件>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { act, newRun, SAVE_VERSION } from '../src/core/run.js';
import { CARDS, CHARACTERS } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { validateRun } from '../src/validate.js';
import { decide, POLICIES } from './agent.mjs';

const LIMIT = { steps: 5000, turns: 80 };

/** 按给定的取动作函数跑到终局。end 为 win、lose、error 或 limit，四类互斥。 */
function drive(run, next, onStep) {
  const actions = [], peak = { plays: 0, turns: 0, battle: '' };
  while (!run.result) {
    if (actions.length >= LIMIT.steps) return { run, actions, peak, end: 'limit', error: '决策次数超限' };
    const a = next(run, actions.length);
    if (!a) return { run, actions, peak, end: 'error', error: '轨迹提前结束' };
    actions.push(a);
    const r = act(run, a);
    if (!r.ok) return { run, actions, peak, end: r.limit ? 'limit' : 'error', error: `${a.type}：${r.error}` };
    run = r.run;
    const bad = validateRun(run);
    if (bad) return { run, actions, peak, end: 'error', error: bad };
    const c = run.combat;
    if (c) {
      peak.plays = Math.max(peak.plays, c.t.plays);
      if (c.turn > LIMIT.turns) return { run, actions, peak, end: 'limit', error: '单场回合超限' };
    }
    onStep?.(a, run);
  }
  for (const p of run.path) if (p.turns > peak.turns) Object.assign(peak, { turns: p.turns, battle: `${p.act}-${p.floor} ${p.foes.map(id => ENEMIES[id].name).join('和')}` });
  return { run, actions, peak, end: run.result };
}
export const playRun = (seed, { char = 'lan', policy = 'plan', onStep } = {}) => drive(newRun({ seed, char }), run => decide(run, policy), onStep);

/** 可以脱离代理重放的完整记录。expect 用来发现规则改动造成的分歧。 */
export const record = (seed, char, policy, r) => ({
  rules: SAVE_VERSION, seed, char, policy, end: r.end, ...(r.error ? { error: r.error } : {}),
  expect: { act: r.run.act, floor: r.run.floor, hp: r.run.hp, gold: r.run.gold, rng: r.run.rng, lastHit: r.run.stats.lastHit },
  actions: r.actions,
});
export function replay(log) {
  return drive(newRun({ seed: log.seed, char: log.char }), (run, i) => log.actions[i]);
}

const q = (l, p) => (l.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : '无样本');
const spread = l => `中位 ${q(l, 0.5)}，九成分位 ${q(l, 0.9)}，最长 ${l.length ? Math.max(...l) : '无样本'}`;

function batch(char, policy, { start, runs, save, trace, cards }) {
  const count = { win: 0, lose: 0, error: 0, limit: 0 }, passed = [0, 0, 0], deaths = {}, charters = {}, tally = {};
  const turns = { normal: [], elite: [], boss: [] }, lost = [[], [], []], care = [[], [], []], after = [[], [], []], net = [[], [], []], left = [], wins = [], fails = [];
  let longest = { turns: 0 }, busiest = { plays: 0 };
  for (let s = start; s < start + runs; s++) {
    const seed = String(s), r = playRun(seed, { char, policy, onStep: trace ? (a, k) => console.log(JSON.stringify(a), k.phase, k.hp) : null }), { run } = r;
    count[r.end]++;
    const bad = r.end === 'error' || r.end === 'limit';
    if (save || bad) {
      const dir = save || tmpdir();
      mkdirSync(dir, { recursive: true });
      const file = `${dir}/${char}-${policy}-${seed}-${r.end}.json`;
      const log = record(seed, char, policy, r);
      writeFileSync(file, `${JSON.stringify({ ...log, actions: undefined }).slice(0, -1)},"actions":[\n${log.actions.map(a => JSON.stringify(a)).join(',\n')}\n]}\n`);
      if (bad) console.error(`种子 ${seed} ${r.end === 'limit' ? '超限' : '异常'}：${r.error}。完整动作见 ${file}`);
    }
    if (r.peak.turns > longest.turns) longest = { ...r.peak, seed };
    if (r.peak.plays > busiest.plays) busiest = { plays: r.peak.plays, seed };
    if (r.end === 'win') { wins.push(seed); left.push(run.hp); }
    if (r.end === 'lose') {
      const p = run.path.at(-1), k = `${p.act}-${p.floor} ${p.foes.map(id => ENEMIES[id].name).join('和')}`;
      deaths[k] = (deaths[k] || 0) + 1;
      fails.push(`${seed}（${k}，${run.stats.lastHit.source}）`);
    }
    for (const p of run.path) if (p.turns) { turns[p.type].push(p.turns); lost[p.act - 1].push(p.taken); care[p.act - 1].push(p.healed); after[p.act - 1].push(p.mended); net[p.act - 1].push(p.net); }
    for (const c of run.stats.charters) { const k = `${c.kind === 'gold' ? '金笺' : '素笺'}${c.ok ? '完成' : '错过'}`; charters[k] = (charters[k] || 0) + 1; }
    for (const c of run.deck) tally[c.id] = (tally[c.id] || 0) + 1;
    for (let i = 0; i < 3; i++) if (r.end === 'win' || run.act > i + 1) passed[i]++;
  }
  const list = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('，') || '无';
  console.log(`\n【${CHARACTERS[char].name}｜${POLICIES[policy]}】种子 ${start} 至 ${start + runs - 1}，共 ${runs} 局：胜 ${count.win}，败 ${count.lose}，异常 ${count.error}，超限 ${count.limit}`);
  console.log(`通过第一、二、三幕：${passed.map(n => `${((n / runs) * 100).toFixed(1)}%`).join('、')}`);
  console.log(`回合数｜普通战 ${spread(turns.normal)}｜精英 ${spread(turns.elite)}｜首领 ${spread(turns.boss)}`);
  console.log(`单场实际受伤｜${lost.map((l, i) => `第 ${i + 1} 幕 中位 ${q(l, 0.5)}，九成分位 ${q(l, 0.9)}，最多 ${l.length ? Math.max(...l) : '无样本'}`).join('｜')}`);
  const total = l => l.flat().reduce((a, b) => a + b, 0), n = lost.flat().length;
  console.log(`每场平均｜实际受伤 ${(total(lost) / n).toFixed(1)}，战斗内治疗 ${(total(care) / n).toFixed(1)}，战后治疗 ${(total(after) / n).toFixed(1)}，战斗净变化 ${(total(net) / n).toFixed(1)}；受伤为负的战斗 ${lost.flat().filter(x => x < 0).length} 场`);
  console.log(`最长战斗：${longest.turns} 回合（种子 ${longest.seed}，${longest.battle}）；单回合出牌最多 ${busiest.plays} 张（种子 ${busiest.seed}）`);
  console.log(`胜局终局生命：中位 ${q(left, 0.5)}，最低 ${left.length ? Math.min(...left) : '无样本'}`);
  console.log(`委托：${list(charters)}`);
  console.log(`死亡节点：${list(deaths)}`);
  console.log(`胜局种子：${wins.slice(0, 12).join(' ') || '无'}`);
  console.log(`败局：${fails.slice(0, 6).join('；') || '无'}`);
  if (cards) console.log(`终局牌组张数：${list(Object.fromEntries(Object.entries(tally).map(([k, n]) => [CARDS[k].name, n])))}`);
  return !count.error && !count.limit;
}

if (process.argv[1]?.endsWith('simulate.mjs')) {
  const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
  const file = arg('replay');
  if (file) {
    const log = JSON.parse(readFileSync(file, 'utf8')), r = replay(log), got = record(log.seed, log.char, log.policy, r);
    const same = r.end === log.end && JSON.stringify(got.expect) === JSON.stringify(log.expect);
    console.log(`${CHARACTERS[log.char].name}，种子 ${log.seed}，${r.actions.length} 步，结局 ${r.end}，第 ${r.run.act} 幕第 ${r.run.floor} 层，生命 ${r.run.hp}。${same ? '与记录一致' : '与记录不一致'}`);
    if (!same) { console.log('记录：', JSON.stringify(log.expect), '\n实际：', JSON.stringify(got.expect), r.error || ''); process.exitCode = 1; }
  } else {
    const pick = (v, all) => { const l = v === 'all' ? Object.keys(all) : [v]; if (!l.every(k => Object.hasOwn(all, k))) { console.error(`可选值：${Object.keys(all).join('、')}、all`); process.exit(2); } return l; };
    const opts = { start: Number(arg('seed', 1000)), runs: Number(arg('runs', 100)), save: arg('save'), trace: process.argv.includes('--trace'), cards: process.argv.includes('--cards') };
    for (const char of pick(arg('char', 'all'), CHARACTERS)) for (const policy of pick(arg('policy', 'plan'), POLICIES)) if (!batch(char, policy, opts)) process.exitCode = 1;
  }
}
