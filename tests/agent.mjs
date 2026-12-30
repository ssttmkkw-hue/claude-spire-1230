// 代理都只读玩家可见信息。规划代理用界面同款预览搜索出牌顺序，基线代理只看眼前伤害。
// 除战斗内出牌外，选路、交易与拿牌规则相同，便于对照。
// plan 与 base 是第 3 轮以来的历史对照，出牌逻辑不再改动。base 领取和购买药水，却从不使用，解读它的胜率时要记得这一点。
// step 是规划代理的弱化版：同样的估值与用药，但每次只比较下一步，不搜索出牌顺序，更接近没有逐步推演习惯的玩家。
// guard 是另加的对照：与 base 完全相同，只在结束回合会倒下、或残血时喝药。它的结果单独列出，不与 base 合并。
import { CARDS } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { forecast, needsTarget, playBlocked, mailBlocked, previewAction } from '../src/core/combat.js';
import { nodeById, reachable, routesFrom } from '../src/core/map.js';
import { canUpgrade, charterOpen, charterTargets, MIN_DECK, optionBlocked, pickReason, removePrice, sleepAmount } from '../src/core/run.js';
import { EVENTS } from '../src/data/events.js';
import { POTIONS } from '../src/data/potions.js';
import { hashText } from '../src/core/rng.js';

const CARD_VALUE = {
  sixshears: 9, ribbon: 6, longday: 8, sevenwindow: 9, cloudparcel: 7, bluesail: 7, finchtail: 5, rainbowline: 6,
  goldwhistle: 5, skywell: 5, kitedock: 5, eaves: 4, cornerstone: 5, foldreply: 2, masttip: 3, sailknot: 1, shuttle: 0,
  twinkites: 6, dawnmist: 5, skyport: 4, sunsetnet: 6, cloudruler: 6, lowpass: 5, shuttlebox: 5, duskgather: 8, lampship: 7,
  wavecrest: 7, windsleeve: 4, prismpedal: 7, cloudtailor: 5, clearsign: 7, thousandsails: 7, dawnlower: 8, sandfold: 6,
  dewsling: 0, reedcape: 1, springvial: 3, naphouse: 3, fluffrain: 6, brooksprout: 4, mintwax: 6, wakestaff: 5, hedgepath: 5, budlantern: 6,
  amberfruit: 7, nutshell: 6, vinetug: 6, greenstamp: 6, lampmoth: 5, seedpack: 4, earlybloom: 6, vinecabin: 7, veinrub: 6, drizzle: 6,
  moonshears: 7, mossguest: 6, airing: 6, hushspores: 8, streamsow: 7, mistsprout: 4, summerhall: 9, bellfeast: 9, glassroots: 8,
  forestmail: 7, petalrise: 8, rainpick: 7,
  bellpaddle: 3, bridgenote: 4, calmsail: 5, twoshores: 5, dawnbell: 7, starrite: 7,
};
const score = c => CARD_VALUE[c.id] + (c.up ? 1.5 : 0);

function evaluate(run, f) {
  const c = run.combat;
  if (c.result === 'win') return 10000 + run.hp * 10;
  if (f.dead) return -10000 - f.loss;
  // 毒按往后四个敌方回合能跳出的总量估，岚沐只有药水能上毒，沿用粗估。
  const venom = p => (run.char === 'ling' ? [0, 1, 2, 3].reduce((s, i) => s + Math.max(0, p - i), 0) * 0.85 : p * 1.5);
  const foe = c.enemies.reduce((s, e) => s + (e.hp > 0 ? Math.max(0, e.hp - venom(e.poison)) + 6 - e.vuln * 2.5 - Math.min(e.weak, 3) + Math.min(e.block, 12) * 0.3 : 0), 0);
  const low = run.hp < 25 ? 1.8 : 1.25;
  const powers = c.powers.reduce((s, p) => s + ({ longday: 16, ribbon: 9, skywell: 6, clearsign: 13, starrite: 11, cloudtailor: 7, twoshores: 7, vinecabin: 9, drizzle: 8, summerhall: 18, forestmail: 12 }[p.id] || 0), 0);
  const left = c.hand.filter(k => !k.id).length;
  const later = c.next.energy * 5 + c.next.draw * 3 + c.player.str * 5 + c.player.dex * 4;
  return later - foe - f.loss * low + c.color * 0.9 + c.buds * 1.6 + powers + left * 3 + Math.min(c.envelope ? 4 + score(c.envelope) * 0.5 : 0, 9);
}

/** 深度优先搜索；遇到未知抽牌即停，由下一步重新规划。reach 为最多往后看几步。 */
export function planCombat(run, reach = 6, mail = true) {
  let best = { s: -Infinity, seq: [{ type: 'endTurn' }] }, budget = 260;
  const visit = (state, seq, depth) => {
    const f = state.combat.result ? { loss: 0 } : forecast(state);
    const s = evaluate(state, f) - depth * 0.01;
    if (s > best.s) best = { s, seq: [...seq, { type: 'endTurn' }] };
    if (state.combat.result || depth >= reach) return;
    const seen = new Set();
    for (const card of state.combat.hand) {
      if (!card.id || budget <= 0) continue;
      const key = `${card.id}${card.up}${!!card.letter}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const targets = needsTarget(CARDS[card.id]) ? state.combat.enemies.filter(e => e.hp > 0).map(e => e.uid) : [undefined];
      const actions = [];
      if (!playBlocked(state, card)) actions.push(...targets.map(target => ({ type: 'play', uid: card.uid, target })));
      if (mail && !mailBlocked(state, card)) actions.push({ type: 'mail', uid: card.uid });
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
    const target = [...c.enemies].filter(e => e.hp > 0).sort((a, b) => b.hp - a.hp || a.uid - b.uid)[0].uid;
    const hard = c.kind !== 'normal', fresh = c.turn === 1;
    if (id && POTIONS[id].blocked?.(run)) continue;
    if ((id === 'ambermorn' || id === 'wisteria') && hard && fresh) return [{ type: 'potion', slot, target }];
    if (id === 'snowplume' && danger.loss >= 12 && (hard || danger.dead)) return [{ type: 'potion', slot }];
    if ((id === 'tidesoda' || id === 'bluebell') && hard && c.turn >= 2 && c.energy >= 3) return [{ type: 'potion', slot }];
    if (id === 'honeydew' && run.maxHp - run.hp >= 12 && (run.hp < 30 || danger.dead)) return [{ type: 'potion', slot }];
    if (id === 'silverfizz' && danger.loss >= 12 && (c.kind !== 'normal' || danger.dead)) return [{ type: 'potion', slot }];
    if (id === 'emberwash' && c.kind !== 'normal') return [{ type: 'potion', slot, target }];
  }
  visit(run, [], 0);
  return best.seq;
}

// 同一份计划在状态未被他人改动时逐步执行，避免每步重算。
let plan = { seq: [], seed: null, rev: -1 };
const keyOf = run => `${run.runId}/${run.seed}/${run.char}/${run.diff}`;
const pickDiscard = run => ({ type: 'choose', uid: [...run.combat.pending.hand].sort((a, b) => keep(a) - keep(b) || a.uid - b.uid)[0].uid });
function nextCombatStep(run, mail) {
  if (run.combat.pending) return pickDiscard(run);
  if (!(plan.seed === keyOf(run) && plan.rev === run.rev && plan.seq.length)) plan = { seq: planCombat(run, 6, mail), seed: keyOf(run) };
  const [a, ...seq] = plan.seq;
  plan = { seq, seed: keyOf(run), rev: run.rev + 1 };
  return a;
}

/** 续选弃牌时的保留价值。临时牌这回合就能用，来信减过费，都尽量留下。 */
const keep = c => (CARDS[c.id].rarity === 'temp' ? 3 : score(c)) + (c.letter ? 1 : 0);

/** 基线：按可支付的最高即时伤害出牌，剩余能量换格挡，再打不要钱的牌。只在余能时寄最贵的一张。 */
function baselineStep(run) {
  const c = run.combat;
  if (c.pending) return pickDiscard(run);
  const foes = c.enemies.filter(e => e.hp > 0), options = [];
  for (const card of c.hand) {
    if (playBlocked(run, card)) continue;
    for (const target of needsTarget(CARDS[card.id]) ? foes.map(e => e.uid) : [undefined]) {
      const a = { type: 'play', uid: card.uid, target }, v = previewAction(run, a);
      if (!v.error) options.push({ a, dmg: v.foes.reduce((s, f) => s + f.lost, 0), block: v.block - c.player.block, win: v.win });
    }
  }
  const top = k => options.filter(o => o[k] > 0).sort((x, y) => y[k] - x[k] || x.a.uid - y.a.uid || (x.a.target || 0) - (y.a.target || 0))[0];
  const best = options.find(o => o.win) || top('dmg') || top('block') || options[0];
  if (best) return best.a;
  const mail = c.hand.filter(k => !mailBlocked(run, k)).sort((a, b) => score(b) - score(a) || a.uid - b.uid)[0];
  return mail ? { type: 'mail', uid: mail.uid } : { type: 'endTurn' };
}

/** 基本保命用药：残血先喝日蜜露；结束回合会倒下时，逐瓶试推演，用第一瓶能活下来的。 */
function guardStep(run) {
  const a = baselineStep(run), c = run.combat;
  if (c.pending) return a;
  const slots = run.potions.map((id, slot) => ({ id, slot })).filter(p => p.id && !POTIONS[p.id].blocked?.(run));
  const sip = slots.find(p => p.id === 'honeydew');
  if (sip && run.hp * 10 <= run.maxHp * 3) return { type: 'potion', slot: sip.slot };
  if (a.type !== 'endTurn' || !forecast(run).dead) return a;
  for (const { id, slot } of slots) for (const target of POTIONS[id].target ? c.enemies.filter(e => e.hp > 0).map(e => e.uid) : [undefined]) {
    const move = { type: 'potion', slot, target }, v = previewAction(run, move);
    if (!v.error && !v.after.dead) return move;
  }
  return a;
}

const worst = (run, mode) => run.deck.filter(c => !pickReason(mode, c, run)).sort((a, b) => score(a) - score(b) || a.uid - b.uid)[0];
const forgePick = run => run.deck.filter(canUpgrade).sort((a, b) => score(b) - score(a) || a.uid - b.uid)[0];

/* ---------- 构筑与航标的对照 ---------- */

/** 两名角色各两条构筑。拿牌和买牌时，成员多 2 分；出牌、选路与交易照旧。 */
export const BUILDS = {
  burst: { char: 'lan', name: '蓄色爆发', cards: ['sixshears', 'duskgather', 'sevenwindow', 'kitedock', 'rainbowline', 'dawnmist', 'longday', 'skyport', 'prismpedal', 'cloudparcel'] },
  trickle: { char: 'lan', name: '分次花费', cards: ['ribbon', 'skywell', 'bluesail', 'goldwhistle', 'lampship', 'thousandsails', 'cloudtailor', 'eaves', 'shuttlebox', 'windsleeve'] },
  venom: { char: 'ling', name: '传毒', cards: ['mintwax', 'veinrub', 'glassroots', 'fluffrain', 'vinetug', 'hushspores', 'bellfeast', 'streamsow', 'amberfruit', 'forestmail', 'drizzle'] },
  blossom: { char: 'ling', name: '催花', cards: ['budlantern', 'earlybloom', 'vinecabin', 'petalrise', 'summerhall', 'rainpick', 'brooksprout', 'greenstamp', 'nutshell', 'wakestaff', 'seedpack'] },
};
const wish = (c, { build, favor, avoid }) => (favor === c.id ? 9 : avoid === c.id ? -9 : score(c)) + (build ? (BUILDS[build].cards.includes(c.id) ? 2 : 0) : 0);

export const BEACONS = ['tidemast', 'fireflycoach', 'moongovernor', 'dawnport'];
/** 按牌组选航标：重牌多要能量，便宜牌多要抽牌，多段攻击与格挡牌多要力量敏捷，零费牌多就避开限牌。 */
function fitBeacon(run, ids) {
  const defs = run.deck.map(c => ({ ...CARDS[c.id], pay: Array.isArray(CARDS[c.id].cost) ? CARDS[c.id].cost[c.up ? 1 : 0] : CARDS[c.id].cost }));
  const share = f => defs.filter(f).length / defs.length;
  const multi = share(d => d.fx.some(e => e.times || e.each || e.after)), heavy = share(d => d.pay >= 2), free = share(d => d.pay === 0), guard = share(d => d.fx.some(e => e.op === 'block'));
  const worth = { tidemast: 5 + heavy * 8, moongovernor: 5 + heavy * 8 - free * 12, fireflycoach: 4 + free * 10 + (run.relics.some(r => ['tidemast', 'moongovernor'].includes(r.id)) ? 3 : 0), dawnport: 2 + multi * 10 + guard * 6 };
  return [...ids].sort((a, b) => worth[b] - worth[a] || a.localeCompare(b))[0];
}
function pickBeacon(run, ids, how) {
  if (how === 'fit') return fitBeacon(run, ids);
  if (how === 'random') return ids[hashText(`${run.seed}/${run.act}/航标`) % ids.length];
  const order = how ? [how, ...BEACONS.filter(k => k !== how)] : BEACONS;
  return [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
}

export const POLICIES = { plan: '规划代理', step: '只看一步的代理', base: '基线代理（不用药）', guard: '基线代理＋保命用药' };
/** 没有指明时跑的两种历史对照。 */
export const CLASSIC = ['plan', 'base'];
/** opt 只供消融实验：beacon 指定航标取舍，charter 固定委托种类，build 指定构筑，favor 让某一张牌见到就拿（估 9 分），avoid 让它永远不拿，
    mail 为 never 时规划类代理从不寄信，shop 指定进店先花钱在哪一类上。不给时与历史代理相同。 */
export function decide(run, policy = 'plan', opt = {}) {
  switch (run.phase) {
    case 'map': {
      // 比较每个落脚点后面最好的一条路线。血量足就多打精英，不足就绕开；委托仍可完成时加分。
      const ratio = run.hp / run.maxHp;
      const worth = { normal: 1.5, elite: ratio > 0.7 ? 5 : ratio > 0.5 ? 1 : -6, shop: run.gold >= 100 ? 3 : 1, event: 2, rest: ratio < 0.6 ? 4 : 2, boss: 0 };
      const rate = id => Math.max(...routesFrom(run.map, [nodeById(run.map, id)]).map(r => r.reduce((s, n, i) => s + worth[n.type] * (i ? 0.8 : 1), 0))) + (charterOpen(run, [id]) ? 2 : 0);
      const best = reachable(run).map(id => [rate(id), id]).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]))[0];
      return { type: 'travel', node: best[1] };
    }
    case 'charter': return { type: 'charter', kind: opt.charter || (run.act < 3 ? 'gold' : 'plain') };
    case 'delivery': return run.charter.state === 'ready' ? { type: 'deliver', uid: charterTargets(run).sort((a, b) => score(b) - score(a) || a.uid - b.uid)[0].uid } : { type: 'leaveDelivery' };
    case 'combat': if (policy === 'step') return run.combat.pending ? pickDiscard(run) : planCombat(run, 1, opt.mail !== 'never')[0];
      return policy === 'base' ? baselineStep(run) : policy === 'guard' ? guardStep(run) : nextCombatStep(run, opt.mail !== 'never');
    case 'reward': {
      const r = run.reward;
      if (r.potion && run.potions.includes(null)) return { type: 'takePotion' };
      if (r.cards) {
        const ranked = r.cards.map((c, i) => [wish(c, opt) - run.deck.filter(d => d.id === c.id).length * 1.5, i]).sort((a, b) => b[0] - a[0]);
        return ranked[0][0] >= (run.deck.length > 17 ? 6 : 4) ? { type: 'takeCard', index: ranked[0][1] } : { type: 'skipCard' };
      }
      if (r.relics.length) {
        const i = r.relics.indexOf(pickBeacon(run, r.relics, opt.beacon));
        return { type: 'takeRelic', index: i };
      }
      return { type: 'leaveReward' };
    }
    case 'interlude': return { type: 'sail' };
    case 'shop': {
      const s = run.shop;
      const wares = {
        relic: () => { const i = s.relics.findIndex(r => !r.sold && r.price <= run.gold); return i >= 0 && { type: 'buyRelic', index: i }; },
        card: () => { const i = s.cards.findIndex(c => !c.sold && c.price <= run.gold && wish(c, opt) >= 7); return i >= 0 && { type: 'buyCard', index: i }; },
        remove: () => !s.removed && run.gold >= removePrice(run) && run.deck.length > MIN_DECK && { type: 'removeCard', uid: worst(run, 'remove').uid },
        potion: () => { const i = s.potions.findIndex(p => !p.sold && p.price <= run.gold); return i >= 0 && run.potions.includes(null) && { type: 'buyPotion', index: i }; },
      };
      for (const k of [...(opt.shop ? [opt.shop] : []), 'relic', 'card', 'remove', 'potion']) { const a = wares[k](); if (a) return a; }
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
      if (run.event.id === 'observatory') return { type: 'event', option: open('front') ? 'front' : 'back' };
      const healthy = run.hp > 45, leave = { type: 'leaveEvent' }, go = (option, extra) => ({ type: 'event', option, ...extra });
      const forge = (mode, n = 1) => run.deck.filter(c => !pickReason(mode, c, run)).sort((a, b) => score(b) - score(a) || a.uid - b.uid).slice(0, n).map(c => c.uid);
      switch (run.event.id) {
        case 'whalecart': return healthy ? go('push') : open('ride') ? go('ride', { uid: forge('upgradeBasic')[0] }) : leave;
        case 'whitebox': return healthy && open('drop') ? go('drop', { uid: worst(run, 'remove').uid }) : open('bless') ? go('bless') : leave;
        case 'flowerclock': return healthy && open('rewind') ? go('rewind', { uids: forge('upgrade', 2) }) : open('basket') ? go('basket') : leave;
        case 'lampbreeze': return open('lend') ? go('lend', { slot: run.potions.findIndex(Boolean) }) : open('blow') ? go('blow', { uid: worst(run, 'remove').uid }) : leave;
        case 'latestamp': return healthy && open('double') ? go('double', { uid: forge('copy')[0] || worst(run, 'copy').uid }) : open('blur') ? go('blur', { uid: worst(run, 'transform').uid }) : leave;
        case 'returnticket': return run.hp < run.maxHp - 15 && open('bench') ? go('bench') : run.hp > 60 && open('store') ? go('store', { uids: [worst(run, 'remove').uid] }) : leave;
        default: return leave;
      }
    }
  }
  throw new Error(`代理不认识阶段 ${run.phase}`);
}
