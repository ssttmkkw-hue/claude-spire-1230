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
    mods: { str: p.str, dex: p.dex, weak: p.weak > 0, vuln: !!target && target.vuln > 0 },
    bonus: e => baseBonus(c, e), color: c.color, buds: c.buds, budCap: CHARACTERS[run.char].budCap,
    met: card && (e => (e.op === 'spend' || e.op === 'budHit' ? c[e.op === 'budHit' ? 'buds' : e.res || 'color'] >= (e.upTo ? 1 : val(e.n, card.up)) : condition(c, e, card, { target }))),
  };
}

const sourceOf = e => (e.op === 'spendHit' ? '风彩' : e.op === 'budHit' ? '芽灯' : e.perSpent ? '花费' : e.perBloom ? '开花' : '中毒');
const spendable = (e, live) => (e.op === 'budHit' ? Math.min(e.upTo, live.buds) : live.color);

function phrase(e, up, live, again) {
  const n = val(e.n, up);
  const bonus = live ? live.bonus(e) : 0;
  const num = kind => ({ v: n, live: live && kind ? live[kind](n + bonus) : n });
  const when = s => (live?.met ? { s, met: live.met(e) } : s);
  // 加成已经算进数字里时，只标注算进了多少，不再重复写公式，免得被理解成还要再加一次。
  const grow = bonus ? `（${e.perBloom ? '每段' : ''}已含${sourceOf(e)}加成 ${bonus}）`
    : e.perSpent ? `，本回合每花过 1 风彩加 ${e.perSpent}`
      : e.perBloom ? `，本场每开花 1 次每段加 1，最多加 ${e.perBloom}`
        : e.perPoison ? `，敌方每有 1 层中毒加 1，最多加 ${e.perPoison}` : '';
  const more = again ? '再' : '';
  switch (e.op) {
    case 'hit': {
      const times = val(e.times, up) || 1;
      return [`${e.all ? '对全体' : ''}${more}造成 `, num('hit'), ` 伤害${times > 1 ? TIMES[times] : ''}${grow}`, ...(e.after ? ['，每段后', ...join(e.after, up, live)] : [])];
    }
    case 'spendHit': case 'budHit': {
      const per = val(e.per, up), name = sourceOf(e), used = live ? spendable(e, live) : 0;
      if (used) return [e.op === 'budHit' ? when(`花 ${used} 芽灯`) : `花掉全部 ${used} 风彩`, '，造成 ', { v: n, live: live.hit(n + per * used) }, ` 伤害（已含${name}加成 ${per * used}）`];
      return [e.op === 'budHit' ? when('花至多 3 芽灯') : '花掉全部风彩', '，造成 ', num('hit'), ` 伤害，每花 1 点加 ${per}`];
    }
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

/** 战斗中的算式：基础值与每一项已经计入的加成，最后给出结果。没有任何修正时返回空数组。 */
export function formula(id, up, live) {
  const out = [], { mods } = live;
  const walk = fx => {
    for (const e of fx) {
      const base = val(e.n, up), extra = [];
      if (e.op === 'spendHit' || e.op === 'budHit') { const used = spendable(e, live), per = val(e.per, up); if (used) extra.push(`${used} ${sourceOf(e)} × ${per} 加 ${used * per}`); }
      else if (live.bonus(e)) extra.push(`${sourceOf(e)}加 ${live.bonus(e)}`);
      const sum = base + (e.op === 'spendHit' || e.op === 'budHit' ? spendable(e, live) * val(e.per, up) : live.bonus(e));
      if (['hit', 'spendHit', 'budHit'].includes(e.op)) {
        if (mods.str) extra.push(`力量加 ${mods.str}`);
        if (mods.weak) extra.push('虚弱乘 0.75');
        if (mods.vuln) extra.push('目标易伤乘 1.4');
        const times = val(e.times, up) || 1;
        if (extra.length) out.push(`基础 ${base}，${extra.join('，')}，${times > 1 ? '每段' : ''}得 ${live.hit(sum)} 伤害${times > 1 ? `，${times} 段共 ${live.hit(sum) * times}` : ''}`);
      } else if (e.op === 'block') {
        if (mods.dex) extra.push(`敏捷加 ${mods.dex}`);
        if (extra.length) out.push(`基础 ${base}，${extra.join('，')}，得 ${live.block(sum)} 格挡`);
      }
      for (const k of ['then', 'each', 'after']) if (e[k]) walk(e[k]);
    }
  };
  walk(CARDS[id].fx);
  return [...new Set(out)];
}

/** 一项敌方行动的中文写法。 */
export function moveText(op) {
  return { charge: () => '蓄势，下一次必定打出后面的攻击', atk: () => `攻击 ${op.n}${op.t > 1 ? ` × ${op.t}` : ''}`, block: () => `格挡 ${op.n}`, str: () => `力量 +${op.n}`, weak: () => `给你虚弱 ${op.n}`, vuln: () => `给你易伤 ${op.n}`, poison: () => `给你中毒 ${op.n}` }[op.op]();
}

export const plainText = parts => parts.map(p => (typeof p === 'string' ? p : p.s ?? p.live ?? p.v)).join('');
