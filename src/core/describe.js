// 由结构化效果生成中文牌面，返回片段数组：字符串、{ v: 数值, live: 当前修正后的数值 }，或 { s: 条件, met: 当前是否满足 }。
import { CARDS, val, valsOf } from '../data/cards.js';
import { attackDamage, condition } from './combat.js';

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
    spent: c.t.spent, color: c.color,
    met: card && (e => (e.op === 'spend' ? c.color >= (e.upTo ? 1 : val(e.n, card.up)) : condition(c, e, card))),
  };
}

function phrase(e, up, live, again) {
  const n = val(e.n, up);
  const bonus = live && e.perSpent ? e.perSpent * live.spent : 0;
  const num = kind => ({ v: n, live: live && kind ? live[kind](n + bonus) : n });
  const when = s => (live?.met ? { s, met: live.met(e) } : s);
  const grow = e.perSpent ? `，本回合每花过 1 风彩加 ${e.perSpent}` : '';
  const more = again ? '再' : '';
  switch (e.op) {
    case 'hit': {
      const times = val(e.times, up) || 1;
      return [`${e.all ? '对全体' : ''}${more}造成 `, num('hit'), ` 伤害${times > 1 ? TIMES[times] : ''}${grow}`];
    }
    case 'spendHit': return ['花掉全部风彩，造成 ', { v: n, live: live ? live.hit(n + val(e.per, up) * live.color) : n }, ` 伤害，每花 1 点加 ${val(e.per, up)}`];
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
      return [when(`花 ${n} 风彩：`), ...join(e.then, up, live, true)];
    case 'if': return [when({ mailed: '若本回合已寄信，', letter: '若为来信，', color4: '若打出前有至少 4 风彩，' }[e.cond]), ...join(e.then, up, live, true), ...(e.once ? ['，每场限 1 次'] : [])];
    default: return [];
  }
}

const join = (fx, up, live, again) => fx.flatMap((e, i) => [...(i ? ['，'] : []), ...phrase(e, up, live, again)]);

export function describe(id, up, live = null) {
  const def = CARDS[id];
  if (def.text) return def.text(valsOf(def, up)).map(s => (typeof s === 'object' ? { v: s.v, live: s.v } : s));
  const out = def.fx.flatMap(e => [...phrase(e, up, live), '。']);
  if (def.exhaust) out.push('消耗。');
  return out;
}

export const plainText = parts => parts.map(p => (typeof p === 'string' ? p : p.s ?? p.live ?? p.v)).join('');
