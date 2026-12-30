// 整局记录与重放。记录含规则版本、难度、路线、关键实例编号、全部动作和每一步的状态摘要；
// 重放时逐步比对，指出最早在哪一步、哪个动作之后、哪个字段开始不同，并列出当时的随机游标。
import { act, newRun, RULES_VERSION } from '../src/core/run.js';
import { hashText, STREAMS } from '../src/core/rng.js';
import { validateRun } from '../src/validate.js';

const LIMIT = { steps: 5000, turns: 80 };
const short = x => hashText(JSON.stringify(x)).toString(36).slice(-5);
const cards = l => l.map(k => `${k.uid}${k.up ? '+' : ''}${k.letter ? '@' : ''}`).join(' ');

/** 摘要的各个字段。能直接看懂的写原值，牌堆次序、奖励与货架写短校验值。all 覆盖整份状态，兜住没有单列的字段。 */
export const FIELDS = ['阶段', '位置', '生命', '金币', '牌组', '遗物', '药水', '回合', '能量与资源', '玩家状态', '手牌', '牌堆', '敌人', '节点内容', '随机游标', '整份状态'];
/** 整份状态的校验值不含存档版本：字段没变、只升版本号时，记录仍可比对。第 5 版记录含版本号，重放时照旧代入。 */
export function digest(run, v = 0) {
  const c = run.combat, p = c?.player;
  return [
    run.phase, `${run.act}-${run.floor}${run.at?.slice(-1) ?? ''}`, `${run.hp}/${run.maxHp}`, run.gold, short(run.deck), run.relics.length, run.potions.map(x => x ?? '').join(' '),
    c ? c.turn : '', c ? `${c.energy} ${c.color} ${c.buds}` : '', p ? `${p.block} ${p.str} ${p.dex} ${p.weak} ${p.vuln} ${p.poison}` : '',
    c ? cards(c.hand) : '', c ? short([c.draw, c.discard, c.exhaust, c.powers, c.envelope]) : '', c ? c.enemies.map(e => `${e.hp}:${e.block}:${e.poison}:${e.phase}${e.move}`).join(' ') : '',
    short([run.reward, run.shop, run.event, run.rest, run.charter, run.interlude]), short(run.rng), short({ ...run, v, runId: '' }),
  ].map(String);
}

const cut = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** 按给定的取动作函数跑到终局。end 为 win、lose、error 或 limit，四类互斥。watch 收到每一步的前后状态与事件。 */
export function drive(run, next, watch) {
  const actions = [], out = (end, error) => ({ run, actions, end, error });
  while (!run.result) {
    if (actions.length >= LIMIT.steps) return out('limit', '决策次数超限');
    const a = next(run, actions.length);
    if (!a) return out('error', '轨迹提前结束');
    actions.push(cut(a));
    const before = run, r = act(run, a);
    if (!r.ok) return out(r.limit ? 'limit' : 'error', `${a.type}：${r.error}`);
    run = r.run;
    const bad = validateRun(run);
    if (bad) return out('error', bad);
    watch?.(a, before, run, r.ev);
    if (run.combat?.turn > LIMIT.turns) return out('limit', '单场回合超限');
  }
  return out(run.result);
}

const outcome = run => ({ act: run.act, floor: run.floor, hp: run.hp, gold: run.gold, rng: run.rng, lastHit: run.stats.lastHit });
/** 路线、遭遇与敌人实例编号。 */
const routeOf = (run, uids) => run.path.map((p, i) => cut({ node: p.id, type: p.type, foes: p.foes, uids: uids[i], turns: p.turns, event: p.event }));

/** 把一局写成可以脱离代理重放的完整记录。 */
export function record({ seed, char, diff, policy, opt, start }, r) {
  const steps = [], uids = {};
  let run = start || newRun({ seed, char, diff });
  for (const a of r.actions) { const k = act(run, a); if (!k.ok) break; run = k.run; steps.push(digest(run).join('|')); if (run.combat) uids[run.path.length - 1] = run.combat.enemies.map(e => e.uid); }
  return {
    rules: RULES_VERSION, seed, char, diff, policy, ...(opt ? { opt } : {}), end: r.end, ...(r.error ? { error: r.error } : {}), count: r.actions.length,
    route: routeOf(r.run, uids), deck: r.run.deck.map(c => `${c.uid} ${c.id}${c.up ? '+' : ''}`), relics: r.run.relics.map(k => k.id), potions: r.run.potions,
    expect: outcome(r.run), actions: r.actions, steps,
  };
}
export const recordText = log => {
  const { actions, steps, ...head } = log, lines = l => l.map(x => JSON.stringify(x)).join(',\n');
  return `${JSON.stringify(head).slice(0, -1)},\n"actions":[\n${lines(actions)}\n],\n"steps":[\n${lines(steps)}\n]}\n`;
};

/**
 * 逐步重放。返回 { ok, run, problem, at }。problem 是给人看的一句话，at 含最早分歧的步号、动作、字段、记录值、实际值与随机游标。
 * 缺动作、多动作、动作数对不上、规则版本不符，都算失败。
 */
export function replay(log, { rules = RULES_VERSION } = {}) {
  const fail = (problem, run = null, at = null) => ({ ok: false, run, problem, at });
  if (log.rules !== rules) return fail(`记录的规则版本是 ${log.rules}，当前是 ${rules}，不能直接比对`);
  if (!Array.isArray(log.actions) || log.count !== log.actions.length) return fail(`记录写明 ${log.count} 个动作，实际有 ${log.actions?.length ?? 0} 个`);
  if (log.steps && log.steps.length !== log.actions.length) return fail(`有 ${log.actions.length} 个动作，却有 ${log.steps.length} 份摘要`);
  let run = newRun({ seed: log.seed, char: log.char, diff: log.diff });
  for (let i = 0; i < log.actions.length; i++) {
    const a = log.actions[i], where = { step: i + 1, action: a, rng: { ...run.rng } };
    if (run.result) return fail(`第 ${i} 步已经结束，后面还多出 ${log.actions.length - i} 个动作`, run, where);
    const r = act(run, a);
    if (!r.ok) return fail(`第 ${i + 1} 步 ${JSON.stringify(a)} 被规则拒绝：${r.error}`, run, where);
    run = r.run;
    if (!log.steps) continue;
    const now = digest(run, log.rules === 5 ? 5 : 0), want = log.steps[i].split('|'), k = now.findIndex((v, j) => v !== want[j]);
    if (k >= 0) {
      const fields = FIELDS.filter((_, j) => now[j] !== want[j]);
      return fail(`第 ${i + 1} 步 ${JSON.stringify(a)} 之后首次分歧：${FIELDS[k]}，记录 ${want[k] || '空'}，实际 ${now[k] || '空'}。不同的字段共 ${fields.length} 项：${fields.join('、')}`, run, { ...where, field: FIELDS[k], fields, want: want[k], got: now[k], after: { ...run.rng } });
    }
  }
  if (!run.result) return fail(`动作用完了，航程却没有结束（停在第 ${run.act} 幕第 ${run.floor} 层，${run.phase}）`, run);
  if (run.result !== log.end) return fail(`结局是 ${run.result}，记录是 ${log.end}`, run);
  const got = outcome(run), k = [...STREAMS.map(s => ['rng', s]), ...Object.keys(got).filter(x => x !== 'rng').map(x => [x])].find(([x, s]) => JSON.stringify(s ? got.rng[s] : got[x]) !== JSON.stringify(s ? log.expect.rng[s] : log.expect[x]));
  if (k) return fail(`终局的 ${k.join('.')} 与记录不同`, run);
  return { ok: true, run, problem: null, at: null };
}
