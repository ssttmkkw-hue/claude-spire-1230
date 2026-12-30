// 由结构化效果生成中文牌面，返回片段数组：字符串、{ v: 数值, live: 当前修正后的数值 }，或 { s: 条件, met: 当前是否满足 }。
import { BLOOM, CARDS, CHARACTERS, val, valsOf } from '../data/cards.js';
import { attackDamage, baseBonus, condition } from './combat.js';

const TIMES = ['', '', '两次', '三次', '四次', '五次'];

/** 战斗中把力量、虚弱、易伤、敏捷代入牌面。 */
export function liveContext(run, target, card = null) {
  const c = run?.combat;
  if (!c) return null;
  const p = c.player;
  return {
    for: k => liveContext(run, target, k),
    hit: n => attackDamage(n + p.str, p.weak > 0, !!target && target.vuln > 0),
    block: n => Math.max(0, n + p.dex),
    bonus: e => baseBonus(c, e), color: c.color, buds: c.buds, budCap: CHARACTERS[run.char].budCap,
    met: card && (e => (e.op === 'spend' || e.op === 'budHit' ? c[e.op === 'budHit' ? 'buds' : e.res || 'color'] >= (e.upTo ? 1 : val(e.n, card.up)) : condition(c, e, card, { target }))),
  };
}

function phrase(e, up, live, again) {
  const n = val(e.n, up);
  const bonus = live ? live.bonus(e) : 0;
  const num = kind => ({ v: n, live: live && kind ? live[kind](n + bonus) : n });
  const when = s => (live?.met ? { s, met: live.met(e) } : s);
  const grow = e.perSpent ? `，本回合每花过 1 风彩加 ${e.perSpent}`
    : e.perBloom ? `，本场每开花 1 次每段加 1，最多加 ${e.perBloom}`
      : e.perPoison ? `，敌方每有 1 层中毒加 1，最多加 ${e.perPoison}` : '';
  const more = again ? '再' : '';
  switch (e.op) {
    case 'hit': {
      const times = val(e.times, up) || 1;
      return [`${e.all ? '对全体' : ''}${more}造成 `, num('hit'), ` 伤害${times > 1 ? TIMES[times] : ''}${grow}`, ...(e.after ? ['，每段后', ...join(e.after, up, live)] : [])];
    }
    case 'spendHit': return ['花掉全部风彩，造成 ', { v: n, live: live ? live.hit(n + val(e.per, up) * live.color) : n }, ` 伤害，每花 1 点加 ${val(e.per, up)}`];
    case 'budHit': return [when('花至多 3 芽灯'), '，造成 ', { v: n, live: live ? live.hit(n + val(e.per, up) * Math.min(e.upTo, live.buds)) : n }, ` 伤害，每花 1 点加 ${val(e.per, up)}`];
    case 'bud': return n ? ['得 ', num(), ' 芽灯'] : [];
    case 'fillBud': return ['芽灯补满'];
    case 'bloom': return [live?.met ? { s: '立即开花', met: !!e.ready } : '立即开花'];
    case 'spread': return ['目标原有中毒的一半分给其余敌人，最多各 ', { v: val(e.cap, up) }, ' 层'];
    case 'discard': return ['选 ', { v: 1 }, ' 张手牌弃掉'];
    case 'block': return [`${more}得 `, num('block'), ` 格挡${grow}`];
    case 'nextEnergy': return ['下回合多 ', num(), ' 能量'];
    case 'nextDraw': return ['下回合多抽 ', num(), ' 张'];
    case 'color': return ['得 ', num(), ' 风彩'];
    case 'fillColor': return ['风彩补至上限'];
    case 'draw': return ['抽 ', num(), ' 张'];
    case 'energy': return ['得 ', num(), ' 能量'];
    case 'str': return ['得 ', num(), ' 力量'];
    case 'dex': return ['得 ', num(), ' 敏捷'];
    case 'weak': return [`${e.all ? '全体' : ''}施加 `, num(), ' 虚弱'];
    case 'vuln': return [`${e.all ? '全体' : ''}施加 `, num(), ' 易伤'];
    case 'poison': return [`${e.all ? '全体' : ''}施加 `, num(), ' 中毒'];
    case 'make': return ['生成 ', num(), ` 张${CARDS[e.card].name}`];
    case 'spend':
      if (e.each) return [when(`花至多 ${val(e.upTo, up)} 风彩`), `，每点追加一段 `, { v: val(e.each[0].n, up), live: live ? live.hit(val(e.each[0].n, up)) : val(e.each[0].n, up) }, ' 伤害'];
      return [when(`花 ${n} ${e.res === 'buds' ? '芽灯' : '风彩'}：`), ...join(e.then, up, live, true)];
    case 'if': return [when({ mailed: '若本回合已寄信，', letter: '若为来信，', received: '若本回合收过信，', poisoned: '若目标有中毒，', color4: '若打出前风彩满 4，' }[e.cond]), ...join(e.then, up, live, true), ...(e.once ? ['，每场限 1 次'] : []), ...(e.turnKey ? ['，同名每回合限 1 次'] : [])];
    default: return [];
  }
}

const join = (fx, up, live, again) => fx.flatMap((e, i) => [...(i ? ['，'] : []), ...phrase(e, up, live, again)]);

export function describe(id, up, live = null) {
  const def = CARDS[id];
  if (def.text) return def.text(valsOf(def, up)).map(s => (typeof s === 'object' ? { v: s.v, live: s.v } : s));
  // “立即开花”要看轮到它时芽灯够不够，先把前面几句的增减算进去。
  let buds = live?.buds ?? 0;
  const out = def.fx.flatMap(e => {
    if (e.op === 'bud') buds = Math.min(live?.budCap ?? 0, buds + val(e.n, up));
    if (e.op === 'fillBud') buds = live?.budCap ?? 0;
    const text = phrase(e.op === 'bloom' ? { ...e, ready: buds >= BLOOM.cost } : e, up, live);
    return text.length ? [...text, '。'] : [];
  });
  if (def.exhaust) out.push('消耗。');
  return out;
}

export const plainText = parts => parts.map(p => (typeof p === 'string' ? p : p.s ?? p.live ?? p.v)).join('');
