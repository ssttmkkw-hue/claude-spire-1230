// 用法：node tests/simulate.mjs --seed 1000 --runs 100 [--trace]
import { act, newRun } from '../src/core/run.js';
import { CARDS } from '../src/data/cards.js';
import { validateRun } from '../src/save.js';
import { decide } from './agent.mjs';

const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const trace = process.argv.includes('--trace');

export function playRun(seed, onStep) {
  let run = newRun({ seed });
  const actions = [];
  while (!run.result) {
    if (actions.length > 5000) return { run, actions, end: 'limit' };
    const a = decide(run);
    actions.push(a);
    const r = act(run, a);
    if (!r.ok) return { run, actions, end: 'error', error: `${a.type}: ${r.error}` };
    run = r.run;
    const bad = validateRun(run);
    if (bad) return { run, actions, end: 'error', error: bad };
    if (run.combat?.turn > 80) return { run, actions, end: 'limit' };
    onStep?.(a, run);
  }
  return { run, actions, end: run.result };
}

if (process.argv[1]?.endsWith('simulate.mjs')) {
  const start = arg('seed', 1000), runs = arg('runs', 100);
  const count = { win: 0, lose: 0, error: 0, limit: 0 }, deaths = {}, turns = { normal: [], elite: [], boss: [] }, lost = [[], [], []], left = [], wins = [];
  const passed = [0, 0, 0], charters = {}, tally = {};
  for (let s = start; s < start + runs; s++) {
    const { run, actions, end, error } = playRun(String(s), trace ? (a, r) => console.log(JSON.stringify(a), r.phase, r.hp) : null);
    count[end]++;
    if (error) console.error(`种子 ${s} 异常：${error}\n${JSON.stringify(actions.slice(-20))}`);
    if (end === 'win') { wins.push(s); left.push(run.hp); }
    if (end === 'lose') { const p = run.path.at(-1), k = `${p.act}-${p.floor} ${p.foes?.join('+')}`; deaths[k] = (deaths[k] || 0) + 1; }
    for (const p of run.path) if (p.turns) { turns[p.type].push(p.turns); lost[p.act - 1].push(p.lost); }
    for (const c of run.stats.charters) { const k = `${c.kind === 'gold' ? '金笺' : '素笺'}${c.ok ? '完成' : '错过'}`; charters[k] = (charters[k] || 0) + 1; }
    for (const id of run.deck.map(c => c.id)) tally[id] = (tally[id] || 0) + 1;
    for (let i = 0; i < 3; i++) if (end === 'win' || run.act > i + 1) passed[i]++;
  }
  const q = (l, p) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))];
  console.log(`起始种子 ${start}，共 ${runs} 局：胜 ${count.win}，败 ${count.lose}，异常 ${count.error}，超限 ${count.limit}`);
  console.log(`通过第一、二、三幕：${passed.map(n => `${((n / runs) * 100).toFixed(1)}%`).join('、')}`);
  for (const [k, l] of Object.entries(turns)) if (l.length) console.log(`${k} 回合数 中位 ${q(l, 0.5)}，九成分位 ${q(l, 0.9)}，最长 ${Math.max(...l)}`);
  lost.forEach((l, i) => { if (l.length) console.log(`第 ${i + 1} 幕单场失血 中位 ${q(l, 0.5)}，九成分位 ${q(l, 0.9)}，最多 ${Math.max(...l)}`); });
  if (left.length) console.log(`胜局终局生命 中位 ${q(left, 0.5)}，最低 ${Math.min(...left)}`);
  console.log('死亡节点：', deaths);
  console.log('委托：', charters);
  if (process.argv.includes('--cards')) console.log('终局牌组张数：', Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${CARDS[k].name} ${n}`).join('，'));
  console.log('胜局种子：', wins.slice(0, 20).join(' ') || '无');
  if (count.error || count.limit) process.exitCode = 1;
}
