// 由结构化效果生成中文牌面，返回片段数组：字符串，或 { v: 数值, live: 当前修正后的数值 }。
import { CARDS, val, valsOf } from '../data/cards.js';
import { attackDamage } from './combat.js';

const TIMES = ['', '', '两次', '三次', '四次', '五次'];

/** 战斗中把力量、虚弱、易伤、敏捷代入牌面。 */
export function liveContext(run, target) {
  const c = run?.combat;
  if (!c) return null;
  const p = c.player;
  return {
    hit: n => attackDamage(n + p.str, p.weak > 0, !!target && target.vuln > 0),
    block: n => Math.max(0, n + p.dex),
  };
}

function phrase(e, up, live, again) {
  const n = val(e.n, up);
  const num = kind => ({ v: n, live: live && kind ? live[kind](n) : n });
  const more = again ? '再' : '';
  switch (e.op) {
    case 'hit': {
      const times = val(e.times, up) || 1;
      return [`${e.all ? '对全体' : ''}${more}造成 `, num('hit'), ` 伤害${times > 1 ? TIMES[times] : ''}`];
    }
    case 'block': return [`${more}得 `, num('block'), ' 格挡'];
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
      if (e.each) return [`花至多 ${val(e.upTo, up)} 风彩，每点追加一段 `, { v: val(e.each[0].n, up), live: live ? live.hit(val(e.each[0].n, up)) : val(e.each[0].n, up) }, ' 伤害'];
      return [`花 ${n} 风彩：`, ...join(e.then, up, live, true)];
    case 'if': return [{ mailed: '若本回合已寄信，', letter: '若为来信，' }[e.cond], ...join(e.then, up, live, true)];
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

export const plainText = parts => parts.map(p => (typeof p === 'string' ? p : p.live ?? p.v)).join('');
