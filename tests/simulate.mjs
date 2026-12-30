// 批量跑局：node tests/simulate.mjs --char all --policy all --difficulty fair --seed 1000 --runs 500 [--json 文件] [--cards]
//   --policy all 指两种历史代理 plan 与 base。保命用药的对照代理要单独写 --policy guard，结果不与它们合并。
//   --difficulty 可用 novice、fair、gale、all。--beacon、--charter、--build、--favor、--avoid、--mail、--shop 是消融与构筑对照，见下方 ABLATE。
//   --jobs 分给几个线程，默认按处理器数。种子按段切开，合并后的结果与单线程完全相同。
//   --patch <文件> 先载入一个改动内容定义的模块再跑局，用来做改动前后对照，例如 tests/patches/round6.mjs。
// 单局轨迹：node tests/simulate.mjs --char ling --seed 1000 --runs 1 --save <目录>   （每局写一份 JSON）
// 重放轨迹：node tests/simulate.mjs --replay <文件>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { newRun } from '../src/core/run.js';
import { mailBlocked } from '../src/core/combat.js';
import { CARDS, CHARACTERS, PERMANENT } from '../src/data/cards.js';
import { DIFFS } from '../src/data/diffs.js';
import { ENEMIES } from '../src/data/enemies.js';
import { POTIONS } from '../src/data/potions.js';
import { RELICS } from '../src/data/relics.js';
import { BEACONS, BUILDS, CLASSIC, decide, POLICIES } from './agent.mjs';
import { drive, record, recordText, replay } from './replay.mjs';

export const playRun = (seed, { char = 'lan', policy = 'plan', diff = 'fair', opt, watch } = {}) => drive(newRun({ seed, char, diff }), run => decide(run, policy, opt), watch);

/* ---------- 统计 ---------- */

const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const names = ids => ids.map(id => ENEMIES[id].name).join('和');
const TIERS = { normal: '普通', elite: '精英', boss: '首领' };

/** 一组开局的全部计数。分母都是实际出现的次数，不用估算。 */
class Tally {
  constructor() {
    Object.assign(this, {
      runs: 0, end: { win: 0, lose: 0, error: 0, limit: 0 }, passed: [0, 0, 0], left: [],
      turns: {}, taken: {}, healed: {}, mended: {}, net: {}, negative: 0,
      deaths: {}, killers: {}, fails: [], wins: [], broken: [],
      seen: {}, took: {}, rewards: 0, skips: 0, shelf: {}, bought: {},
      mailChance: 0, mailed: 0, mails: 0, receives: 0, cuts: 0, stray: 0,
      relicSeen: {}, relicTook: {}, combos: {}, endRelics: {},
      potion: { got: {}, used: {}, dropped: {}, atDeath: {}, deaths: 0, deathsHolding: 0 },
      charterPick: {}, charterEnd: {}, elites: {}, spend: { 牌: 0, 遗物: 0, 药水: 0, 删牌: 0 }, shops: 0,
      longest: { turns: 0 }, busiest: { plays: 0 },
    });
  }

  /** 逐步观察。出牌峰值从动作本身数，结束战斗的最后一张也算在内。 */
  watcher(seed) {
    let chance = null, plays = 0, turnKey = '';
    return (a, was, now, ev) => {
      const c = was.combat, key = c ? `${was.path.length}/${c.turn}` : '';
      if (key !== turnKey) { turnKey = key; plays = 0; }
      if (ev.some(e => e.t === 'play')) { plays++; if (plays > this.busiest.plays) this.busiest = { plays, seed, at: `${was.act}-${was.floor} 第 ${c.turn} 回合` }; }
      if (c && key !== chance && !c.pending && c.hand.some(k => !mailBlocked(was, k))) { chance = key; this.mailChance++; }
      if (a.type === 'mail') this.mailed++;
      for (const e of ev) if (e.t === 'receive' && e.card.discount) this.cuts++;
      if (a.type === 'potion') add(this.potion.used, was.potions[a.slot]);
      if (a.type === 'dropPotion') add(this.potion.dropped, was.potions[a.slot]);
      const had = [...was.potions]; for (const id of now.potions) { const i = had.indexOf(id); if (i >= 0) had.splice(i, 1); else if (id) add(this.potion.got, id); }
      if (now.reward && !was.reward) { this.rewards++; for (const k of now.reward.cards || []) add(this.seen, k.id); for (const id of now.reward.relics) add(this.relicSeen, id); }
      if (a.type === 'takeCard') add(this.took, was.reward.cards[a.index].id);
      if (a.type === 'skipCard' || (a.type === 'leaveReward' && was.reward.cards)) this.skips++;
      if (now.shop && !was.shop) { this.shops++; for (const k of now.shop.cards) add(this.shelf, k.id); for (const r of now.shop.relics) if (r.id) add(this.relicSeen, r.id); }
      const cost = was.gold - now.gold;
      if (a.type === 'buyCard') { add(this.bought, was.shop.cards[a.index].id); this.spend.牌 += cost; }
      if (a.type === 'buyRelic') { add(this.relicTook, was.shop.relics[a.index].id); this.spend.遗物 += cost; }
      if (a.type === 'takeRelic') add(this.relicTook, was.reward.relics[a.index]);
      if (a.type === 'buyPotion') this.spend.药水 += cost;
      if (a.type === 'removeCard') this.spend.删牌 += cost;
      if (a.type === 'charter') add(this.charterPick, `第 ${was.act} 幕${a.kind === 'gold' ? '金笺' : '素笺'}`);
    };
  }

  close(seed, { run, end, error }) {
    this.runs++; this.end[end]++;
    const s = run.stats;
    for (let i = 0; i < 3; i++) if (end === 'win' || run.act > i + 1) this.passed[i]++;
    this.mails += s.mails; this.receives += s.receives; this.stray += Math.max(0, s.mails - s.receives - (run.combat?.envelope ? 1 : 0));
    for (const p of run.path) if (p.turns) {
      const k = `${p.act}/${p.type}`;
      for (const f of ['turns', 'taken', 'healed', 'mended', 'net']) (this[f][k] ||= []).push(p[f]);
      if (p.taken < 0) this.negative++;
      if (p.turns > this.longest.turns) this.longest = { turns: p.turns, seed, at: `${p.act}-${p.floor} ${names(p.foes)}` };
    }
    for (const c of s.charters) add(this.charterEnd, `${c.kind === 'gold' ? '金笺' : '素笺'}${c.ok ? '完成' : '错过'}`);
    for (const n of [1, 2, 3]) if (run.act > n || end === 'win') add(this.elites, `第 ${n} 幕 ${run.path.filter(p => p.act === n && p.type === 'elite').length} 场`);
    for (const r of run.relics) add(this.endRelics, r.id);
    const beacons = run.relics.map(r => r.id).filter(id => RELICS[id].rarity === 'beacon').map(id => RELICS[id].name).join('＋');
    if (beacons) add(this.combos, beacons);
    if (end === 'win') { this.left.push(run.hp); this.wins.push(seed); }
    if (end === 'lose') {
      const p = run.path.at(-1), at = `${p.act}-${p.floor} ${p.foes ? names(p.foes) : p.type}`, by = s.lastHit?.source ?? '主动结束', held = run.potions.filter(Boolean);
      add(this.deaths, at); add(this.killers, by); this.fails.push({ seed, at, by, turn: s.lastHit?.turn });
      this.potion.deaths++; if (held.length) this.potion.deathsHolding++;
      for (const id of held) add(this.potion.atDeath, id);
    }
    if (error) this.broken.push({ seed, end, error });
  }
}

/** 把另一段种子的统计并进来：计数相加，样本接上，最值取大。两段须按种子先后合并。 */
function merge(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (k === 'longest') { if (v.turns > a.longest.turns) a.longest = v; } else if (k === 'busiest') { if (v.plays > a.busiest.plays) a.busiest = v; }
    else if (Array.isArray(v)) a[k] = k === 'passed' ? v.map((n, i) => n + a[k][i]) : [...(a[k] || []), ...v];
    else if (v && typeof v === 'object') merge(a[k] ||= {}, v);
    else a[k] = (a[k] || 0) + v;
  }
  return a;
}

const NONE = '无样本';
const sum = l => l.reduce((a, b) => a + b, 0);
const q = (l, p) => (l?.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : NONE);
const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(1)}%` : NONE);
const mean = l => (l.length ? (sum(l) / l.length).toFixed(1) : NONE);
const list = (o, name = k => k, max = 40) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([k, n]) => `${name(k)} ${n}`).join('，') || '无';
const pick = (o, f) => Object.entries(o).filter(([k]) => f(k)).flatMap(([, l]) => l);
/** 选择率：拿取次数除以出现次数，出现不足 min 次的不列。 */
const rates = (seen, took, table, min) => Object.entries(seen).filter(([, n]) => n >= min).map(([k, n]) => [table[k].name, took[k] || 0, n]).sort((a, b) => b[1] / b[2] - a[1] / a[2]);

function report(t, head, { start, cards }) {
  const say = (...x) => console.log(...x), { end, runs } = t;
  say(`\n【${head}】种子 ${start} 至 ${start + runs - 1}，共 ${runs} 局：胜 ${end.win}，败 ${end.lose}，异常 ${end.error}，超限 ${end.limit}（合计 ${sum(Object.values(end))}）`);
  say(`通过第一、二、三幕：${t.passed.map(n => pct(n, runs)).join('、')}`);
  for (const [k, name] of Object.entries(TIERS)) { const l = pick(t.turns, x => x.endsWith(k)); say(`${name}战回合｜中位 ${q(l, 0.5)}，九成分位 ${q(l, 0.9)}，最长 ${l.length ? Math.max(...l) : NONE}，共 ${l.length} 场`); }
  for (const n of [1, 2, 3]) {
    const of = f => pick(t[f], x => x.startsWith(`${n}/`)), hit = of('taken');
    say(`第 ${n} 幕｜战斗 ${hit.length} 场，回合中位 ${q(of('turns'), 0.5)}、九成分位 ${q(of('turns'), 0.9)}｜实际受伤中位 ${q(hit, 0.5)}、九成分位 ${q(hit, 0.9)}、平均 ${mean(hit)}｜战斗内治疗平均 ${mean(of('healed'))}｜战后治疗平均 ${mean(of('mended'))}｜净变化平均 ${mean(of('net'))}`);
  }
  if (t.negative) say(`受伤为负的战斗 ${t.negative} 场，统计有误`);
  say(`死亡节点：${list(t.deaths, undefined, 12)}`);
  say(`最后伤害来源：${list(t.killers, undefined, 12)}`);
  say(`败局种子：${t.fails.slice(0, 8).map(f => `${f.seed}（${f.at}，${f.by}）`).join('；') || '无'}`);
  say(`胜局种子：${t.wins.slice(0, 12).join(' ') || '无'}；终局生命中位 ${q(t.left, 0.5)}，最低 ${t.left.length ? Math.min(...t.left) : NONE}`);
  say(`牌奖 ${t.rewards} 次，跳过 ${t.skips} 次，跳牌率 ${pct(t.skips, t.rewards)}`);
  say(`寄信：有合法机会的回合 ${t.mailChance}，实际寄信 ${t.mailed}，寄信率 ${pct(t.mailed, t.mailChance)}；收信 ${t.receives}，其中减费 ${t.cuts}；未送达 ${t.stray}`);
  const r = rates(t.seen, t.took, CARDS, 100), low = r.filter(([, a, b]) => a / b < 0.05), high = r.filter(([, a, b]) => a / b > 0.8), show = l => l.map(([n, a, b]) => `${n} ${pct(a, b)}（${a}/${b}）`).join('，') || '无';
  say(`牌奖里出现满 100 次的牌 ${r.length} 种｜拿取率高于 80%：${show(high)}｜低于 5%：${show(low)}`);
  if (cards) { say(`全部拿取率：${show(rates(t.seen, t.took, CARDS, 1))}`); say(`商店购买率：${show(rates(t.shelf, t.bought, CARDS, 1))}`); }
  say(`遗物选择率：${show(rates(t.relicSeen, t.relicTook, RELICS, 1))}`);
  say(`航标组合：${list(t.combos)}`);
  say(`药水：取得 ${sum(Object.values(t.potion.got))}，使用 ${sum(Object.values(t.potion.used))}（${list(t.potion.used, k => POTIONS[k].name)}），丢弃 ${sum(Object.values(t.potion.dropped))}；${t.potion.deaths} 局战败中 ${t.potion.deathsHolding} 局还留着药水（${list(t.potion.atDeath, k => POTIONS[k].name)}）`);
  say(`委托选择：${list(t.charterPick)}｜结果：${list(t.charterEnd)}`);
  say(`精英路线：${list(t.elites)}｜进店 ${t.shops} 次，消费：${list(t.spend)} 金`);
  say(`最长战斗：${t.longest.turns} 回合（种子 ${t.longest.seed}，${t.longest.at}）；单回合出牌最多 ${t.busiest.plays} 张（种子 ${t.busiest.seed}，${t.busiest.at}）`);
}

export function batch({ char, policy, diff = 'fair', start, runs, save, trace, opt }) {
  const t = new Tally();
  for (let s = start; s < start + runs; s++) {
    const seed = String(s), watch = t.watcher(seed);
    const r = playRun(seed, { char, policy, diff, opt, watch: trace ? (a, was, now, ev) => { console.log(JSON.stringify(a), now.phase, now.hp); watch(a, was, now, ev); } : watch });
    t.close(seed, r);
    const bad = r.end === 'error' || r.end === 'limit';
    if (!save && !bad) continue;
    const dir = save || tmpdir(), file = `${dir}/${char}-${opt?.build || policy}${diff === 'fair' ? '' : `-${diff}`}-${seed}-${r.end}.json`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, recordText(record({ seed, char, diff, policy, opt }, r)));
    if (bad) console.error(`种子 ${seed} ${r.end === 'limit' ? '超限' : '异常'}：${r.error}。完整动作见 ${file}`);
  }
  return t;
}

/** 消融与构筑对照：只换一项选择，其余与原代理相同。航标的 fit 按牌组挑，random 按种子随机挑。 */
const ABLATE = { beacon: [...BEACONS, 'fit', 'random'], charter: ['gold', 'plain'], build: Object.keys(BUILDS), favor: PERMANENT.map(c => c.id), avoid: PERMANENT.map(c => c.id), mail: ['never'], shop: ['relic', 'card', 'remove', 'potion'] };

const loadPatch = file => (file ? import(pathToFileURL(file)) : null);
/** 把一段种子切成小块交给几个线程，按种子次序合并。 */
async function spread(o, jobs) {
  const size = Math.max(1, Math.ceil(o.runs / (jobs * 3))), parts = [];
  for (let s = o.start; s < o.start + o.runs; s += size) parts.push({ ...o, start: s, runs: Math.min(size, o.start + o.runs - s) });
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, parts.length) }, async () => {
    while (next < parts.length) {
      const i = next++;
      out[i] = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { sim: parts[i] } }).on('message', ok).on('error', no));
    }
  }));
  return out.reduce(merge, new Tally());
}
if (!isMainThread && workerData?.sim) {
  await loadPatch(workerData.sim.patch);
  parentPort.postMessage({ ...batch({ ...workerData.sim }) });
}

if (isMainThread && process.argv[1]?.endsWith('simulate.mjs')) {
  const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
  const file = arg('replay');
  if (file) {
    const log = JSON.parse(readFileSync(file, 'utf8')), { ok, run, problem, at } = replay(log);
    if (ok) console.log(`${CHARACTERS[log.char].name}，${DIFFS[log.diff].name}，种子 ${log.seed}，规则版本 ${log.rules}，${log.count} 步逐步核对，结局 ${log.end}，第 ${run.act} 幕第 ${run.floor} 层，生命 ${run.hp}。与记录一致`);
    else { console.log(`与记录不一致：${problem}`); if (at) console.log(`动作前随机游标：${JSON.stringify(at.rng)}${at.after ? `\n动作后随机游标：${JSON.stringify(at.after)}` : ''}`); process.exitCode = 1; }
  } else {
    const choose = (v, table, all = Object.keys(table)) => { const l = v === 'all' ? all : [v]; if (!l.every(k => Object.hasOwn(table, k))) { console.error(`可选值：${Object.keys(table).join('、')}、all`); process.exit(2); } return l; };
    const opts = { start: Number(arg('seed', 1000)), runs: Number(arg('runs', 100)), save: arg('save'), trace: process.argv.includes('--trace'), cards: process.argv.includes('--cards') };
    if (!(opts.runs > 0) || !Number.isInteger(opts.start)) { console.error('--runs 与 --seed 要是整数'); process.exit(2); }
    let opt, tag = '';
    for (const k of Object.keys(ABLATE)) if (arg(k)) {
      if (!ABLATE[k].includes(arg(k))) { console.error(`--${k} 可用：${ABLATE[k].join('、')}`); process.exit(2); }
      opt = { ...opt, [k]: arg(k) }; tag += `｜消融 ${k}=${arg(k)}`;
    }
    if (opt?.build && arg('char') !== BUILDS[opt.build].char) { console.error(`这条构筑要配 --char ${BUILDS[opt.build].char}`); process.exit(2); }
    const patch = arg('patch'), jobs = opts.trace ? 1 : Math.max(1, Number(arg('jobs', availableParallelism())) || 1);
    await loadPatch(patch);
    if (patch) tag += `｜补丁 ${patch.split('/').at(-1)}`;
    const out = {};
    for (const diff of choose(arg('difficulty', 'fair'), DIFFS)) for (const char of choose(arg('char', 'all'), CHARACTERS)) for (const policy of choose(arg('policy', 'plan'), POLICIES, CLASSIC)) {
      const o = { char, policy, diff, opt, ...opts }, t = jobs > 1 ? await spread({ ...o, patch }, jobs) : batch({ ...o });
      report(t, `${CHARACTERS[char].name}｜${DIFFS[diff].name}｜${POLICIES[policy]}${tag}`, opts);
      out[`${char}/${policy}/${diff}`] = t;
      if (t.end.error || t.end.limit) process.exitCode = 1;
    }
    if (arg('json')) writeFileSync(arg('json'), JSON.stringify(out));
  }
}
