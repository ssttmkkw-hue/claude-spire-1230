// 规划代理：只读玩家可见信息，用界面同款预览逐步搜索出牌顺序。
import { CARDS } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { forecast, needsTarget, playBlocked, mailBlocked, previewAction } from '../src/core/combat.js';
import { nodeById, reachable } from '../src/core/map.js';
import { canUpgrade, optionBlocked, pickReason, removePrice, sleepAmount } from '../src/core/run.js';
import { EVENTS } from '../src/data/events.js';

const CARD_VALUE = {
  sixshears: 9, ribbon: 6, longday: 8, sevenwindow: 9, cloudparcel: 7, bluesail: 7, finchtail: 5, rainbowline: 6,
  goldwhistle: 5, skywell: 5, kitedock: 5, eaves: 4, cornerstone: 5, foldreply: 2, masttip: 3, sailknot: 1, shuttle: 0,
};
const score = c => CARD_VALUE[c.id] + (c.up ? 1.5 : 0);

function evaluate(run, f) {
  const c = run.combat;
  if (c.result === 'win') return 10000 + run.hp * 10;
  if (f.dead) return -10000 - f.loss;
  const foe = c.enemies.reduce((s, e) => s + e.hp + (e.hp > 0 ? 6 - e.vuln * 2.5 : 0), 0);
  const low = run.hp < 25 ? 1.8 : 1.25;
  const powers = c.powers.reduce((s, p) => s + { longday: 16, ribbon: 9, skywell: 6 }[p.id], 0);
  const left = c.hand.filter(k => !k.id).length;
  return -foe - f.loss * low + c.color * 0.9 + powers + left * 3 + Math.min(c.envelope ? 4 + score(c.envelope) * 0.5 : 0, 9);
}

/** 深度优先搜索；遇到未知抽牌即停，由下一步重新规划。 */
export function planCombat(run) {
  let best = { s: -Infinity, seq: [{ type: 'endTurn' }] }, budget = 260;
  const visit = (state, seq, depth) => {
    const f = state.combat.result ? { loss: 0 } : forecast(state);
    const s = evaluate(state, f) - depth * 0.01;
    if (s > best.s) best = { s, seq: [...seq, { type: 'endTurn' }] };
    if (state.combat.result || depth >= 6) return;
    const seen = new Set();
    for (const card of state.combat.hand) {
      if (!card.id || budget <= 0) continue;
      const key = `${card.id}${card.up}${!!card.letter}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const targets = needsTarget(CARDS[card.id]) ? state.combat.enemies.filter(e => e.hp > 0).map(e => e.uid) : [undefined];
      const actions = [];
      if (!playBlocked(state, card)) actions.push(...targets.map(target => ({ type: 'play', uid: card.uid, target })));
      if (!mailBlocked(state, card)) actions.push({ type: 'mail', uid: card.uid });
      for (const a of actions) {
        budget--;
        const r = previewAction(state, a);
        if (r.error) continue;
        if (r.unknown) {
          const u = evaluate(r.run, r.after);
          if (u > best.s) best = { s: u, seq: [...seq, a] };
        } else visit(r.run, [...seq, a], depth + 1);
      }
    }
  };
  const danger = forecast(run);
  const c = run.combat;
  for (let slot = 0; slot < run.potions.length; slot++) {
    const id = run.potions[slot];
    const target = c.enemies.find(e => e.hp > 0).uid;
    if (id === 'honeydew' && run.maxHp - run.hp >= 12 && (run.hp < 30 || danger.dead)) return [{ type: 'potion', slot }];
    if (id === 'silverfizz' && danger.loss >= 12 && (c.kind !== 'normal' || danger.dead)) return [{ type: 'potion', slot }];
    if (id === 'emberwash' && c.kind !== 'normal') return [{ type: 'potion', slot, target }];
  }
  visit(run, [], 0);
  return best.seq;
}

// 同一份计划在状态未被他人改动时逐步执行，避免每步重算。
let plan = { seq: [], seed: null, rev: -1 };
function nextCombatStep(run) {
  if (!(plan.seed === run.seed && plan.rev === run.rev && plan.seq.length)) plan = { seq: planCombat(run), seed: run.seed };
  const [a, ...seq] = plan.seq;
  plan = { seq, seed: run.seed, rev: run.rev + 1 };
  return a;
}

const worst = (run, mode) => run.deck.filter(c => !pickReason(mode, c, run)).sort((a, b) => score(a) - score(b) || a.uid - b.uid)[0];
const forgePick = run => run.deck.filter(canUpgrade).sort((a, b) => score(b) - score(a) || a.uid - b.uid)[0];

export function decide(run) {
  switch (run.phase) {
    case 'map': {
      const nodes = reachable(run).map(id => nodeById(run.map, id));
      // 露帆湾走右线拿遗物，其余在血线允许时走右线。
      const right = run.hp / run.maxHp > (run.act === 1 ? 0.6 : 0.75);
      return { type: 'travel', node: (nodes.find(n => n.lane === (right ? 'r' : 'l')) || nodes[0]).id };
    }
    case 'combat': return nextCombatStep(run);
    case 'reward': {
      const r = run.reward;
      if (r.potion && run.potions.includes(null)) return { type: 'takePotion' };
      if (r.relics.length) {
        const order = ['tidemast', 'fireflycoach', 'moongovernor', 'dawnport'];
        const i = r.relics.map((id, k) => [order.indexOf(id), k]).sort((a, b) => a[0] - b[0])[0][1];
        return { type: 'takeRelic', index: i };
      }
      if (r.cards) {
        const ranked = r.cards.map((c, i) => [score(c) - run.deck.filter(d => d.id === c.id).length * 1.5, i]).sort((a, b) => b[0] - a[0]);
        return ranked[0][0] >= (run.deck.length > 17 ? 6 : 4) ? { type: 'takeCard', index: ranked[0][1] } : { type: 'skipCard' };
      }
      return { type: 'leaveReward' };
    }
    case 'interlude': return { type: 'sail' };
    case 'shop': {
      const s = run.shop;
      const relic = s.relics.findIndex(r => !r.sold && r.price <= run.gold);
      if (relic >= 0) return { type: 'buyRelic', index: relic };
      const card = s.cards.findIndex(c => !c.sold && c.price <= run.gold && score(c) >= 7);
      if (card >= 0) return { type: 'buyCard', index: card };
      if (!s.removed && run.gold >= removePrice(run)) return { type: 'removeCard', uid: worst(run, 'remove').uid };
      const potion = s.potions.findIndex(p => !p.sold && p.price <= run.gold);
      if (potion >= 0 && run.potions.includes(null)) return { type: 'buyPotion', index: potion };
      return { type: 'leaveShop' };
    }
    case 'rest':
      if (run.rest.done) return { type: 'leaveRest' };
      if (sleepAmount(run) >= 14 || !forgePick(run)) return sleepAmount(run) ? { type: 'sleep' } : { type: 'leaveRest' };
      return { type: 'forge', uid: forgePick(run).uid };
    case 'event': {
      if (run.event.echo) return { type: 'leaveEvent' };
      const open = id => !optionBlocked(run, EVENTS[run.event.id].options.find(o => o.id === id));
      if (run.event.id === 'twins') return open('swap') ? { type: 'event', option: 'swap', uid: worst(run, 'transformBasic').uid } : { type: 'leaveEvent' };
      if (run.event.id === 'rainbath') return { type: 'event', option: run.hp > 40 && open('gamble') ? 'gamble' : 'dry' };
      return { type: 'event', option: open('front') ? 'front' : 'back' };
    }
  }
  throw new Error(`代理不认识阶段 ${run.phase}`);
}
