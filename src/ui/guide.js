// 首次引导与查词。只读当前局面，挑出此刻真正做得到的一步来提示；不改规则状态，不动随机数，不拦操作。
import { BLOOM, CARDS, CHARACTERS } from '../data/cards.js';
import { ENEMIES } from '../data/enemies.js';
import { GLOSSARY } from '../data/acts.js';
import { cardCost, drawQuota, ENEMY_GUST_ROUND, forecast, gustLoss, mailBlocked, needsTarget, playBlocked, PLAYER_GUST_TURN, previewAction, shownMoves } from '../core/combat.js';
import { moveText } from '../core/describe.js';

const quote = card => `“${CARDS[card.id].name}”`;
const at = card => `.hand .card[data-uid="${card.uid}"]`;
const spends = fx => fx.some(e => ['spend', 'spendHit', 'budHit'].includes(e.op) || [e.then, e.each, e.after].some(l => l && spends(l)));

/** 这张牌现在打出就能少失血。劝人寄信时要避开它。 */
const saves = (run, c, k) => {
  const v = previewAction(run, { type: 'play', uid: k.uid, target: c.enemies.find(e => e.hp > 0).uid });
  return !v.error && v.after.loss < forecast(run).loss;
};

/** 每条返回 { text, at }，眼下不适用时返回 null，留到合适的时候再出现。次序就是讲解次序。 */
const FIGHT = {
  intent(run, c) {
    const e = c.enemies.find(k => k.hp > 0), { loss, dead, foes } = forecast(run), seen = foes[e.uid];
    return { at: `.foe[data-who="${e.uid}"] .intent`, text: `${ENEMIES[e.id].name}头顶是它的下一步：${seen?.dies ? '行动前就会倒下' : shownMoves(run, e, seen).map(moveText).join('，')}。现在就结束回合，会${dead ? '被击倒' : loss ? `失去 ${loss} 生命` : '不失血'}。` };
  },
  block(run, c) {
    const now = forecast(run).loss, foe = c.enemies.find(k => k.hp > 0).uid;
    const best = now && c.hand.filter(k => !playBlocked(run, k)).map(k => ({ k, v: previewAction(run, { type: 'play', uid: k.uid, target: foe }) }))
      .filter(({ v }) => !v.error && !v.unknown && v.block > c.player.block && v.after.loss < now).sort((a, b) => a.v.after.loss - b.v.after.loss || a.k.uid - b.k.uid)[0];
    const head = `这回合有 ${c.energy} 点能量，牌左上角写着费用。`;
    if (!best) return { at: '.energy', text: `${head}格挡会先替生命挨打，到你下回合开始时清空。` };
    return { at: at(best.k), text: `${head}${quote(best.k)}花 ${cardCost(best.k)} 费得 ${best.v.block - c.player.block} 格挡${run.char === 'ling' && c.buds < BLOOM.cost && best.v.buds >= BLOOM.cost ? `，还凑满 ${BLOOM.cost} 盏芽灯，回合结束会自动开花再加格挡` : ''}。这回合的失血会从 ${now} 降到 ${best.v.after.loss}。` };
  },
  attack(run, c) {
    const k = c.hand.find(x => CARDS[x.id].type === 'attack' && needsTarget(CARDS[x.id]) && !playBlocked(run, x));
    return k && { at: at(k), text: `${quote(k)}是攻击牌：点一下选中，再点敌人。选中后，这里会写出打出、寄出和现在结束各有什么结果。` };
  },
  res(run, c) {
    const spend = c.hand.find(k => spends(CARDS[k.id].fx));
    if (run.char === 'ling') {
      if (!c.buds) return null;
      const ripe = c.buds >= BLOOM.cost;
      return { at: '.colors', text: `芽灯有 ${c.buds} 盏，会留到下回合。${ripe ? '' : `满 ${BLOOM.cost} 盏时，`}回合结束会自动开花：得 ${BLOOM.block} 格挡，中毒最多的敌人再加 ${BLOOM.poison} 层中毒。${spend ? `${quote(spend)}也要花芽灯，先想好留给哪一边。` : '花掉芽灯的牌会和开花抢灯。'}` };
    }
    return c.color ? { at: '.colors', text: `风彩有 ${c.color} 点，会留到下回合。${spend ? `${quote(spend)}可以花掉它换来更多效果。` : '有些牌能花掉它，换来更多效果。'}攒起来一次用完，或分几次花，都可以。` } : null;
  },
  mail(run, c) {
    const free = c.hand.filter(k => !mailBlocked(run, k)), dear = free.filter(k => playBlocked(run, k)).sort((a, b) => cardCost(b) - cardCost(a) || a.uid - b.uid)[0], k = dear || (c.energy <= 1 && free.find(x => !saves(run, c, x)));
    return k ? { at: '.mailbox', text: `${quote(k)}${dear ? '这回合打不出' : '要是不急着用'}，可以选中后“寄给明天”。寄信不花能量，每回合限 1 张，下回合必定回到手里。` } : null;
  },
  letter(run, c) {
    const k = c.hand.find(x => x.letter);
    return k && { at: at(k), text: `${quote(k)}回来了。来信占掉一张抽牌数，所以这回合基础新抽 ${Math.max(0, drawQuota(run, c.turn) - 1)} 张。本场第 2、4、6……封来信当回合减 1 费。` };
  },
  piles(run, c) {
    return c.turn >= 2 && c.discard.length ? { at: '.piles', text: `打出的牌和回合末没用的手牌进弃牌堆，现在有 ${c.discard.length} 张。抽牌堆空了，就把弃牌堆洗回来接着抽。标着“消耗”的牌本场不再回来。` } : null;
  },
};
const PAGES = {
  skip: run => (run.phase === 'reward' && run.reward.cards ? { at: '[data-do="skipCard"]', text: '牌可以一张也不拿。牌组越薄，好牌来得越勤；拿之前先看看和手上的牌合不合。' } : null),
  route: run => (run.phase === 'map' && run.stats.wins ? { at: null, text: '点一个落脚点，先看后面几层再出发。精英更硬，但会留下遗物；商店能付钱删掉弱牌；休息能回复生命，也能升级一张牌。' } : null),
};
export const TIP_IDS = [...Object.keys(FIGHT), ...Object.keys(PAGES)];

/** 当前该提示的一条，没有就返回 null。seen 为已经看过的编号。 */
export function nextTip(run, seen) {
  const c = run.combat;
  if (run.result || (c && (c.phase !== 'player' || c.pending))) return null;
  for (const [id, fn] of Object.entries(c ? FIGHT : PAGES)) {
    if (seen.includes(id)) continue;
    const tip = fn(run, c);
    if (tip) return { id, ...tip };
  }
  return null;
}

/* ---------- 查词 ---------- */

export const STATUS = [['str', '力量', 1], ['dex', '敏捷', 1], ['weak', '虚弱', 0], ['vuln', '易伤', 0], ['poison', '中毒', 0]];
/** 某一方身上某种状态的层数与剩余时间。mine 为玩家自己。 */
export function lasting(who, key, mine) {
  const n = who[key], you = mine ? '你' : '它';
  switch (key) {
    case 'str': return `${n} 点，每段攻击多 ${n}，本场一直有效`;
    case 'dex': return `${n} 点，每条卡牌格挡多 ${n}，本场一直有效`;
    case 'weak': return `${n} 层，还会影响${you}接下来 ${n} 次行动`;
    case 'vuln': return `${n} 层，还会持续 ${n + (who.vulnFresh ? 1 : 0)} 轮${mine ? '敌方行动' : '你的出牌'}${who.vulnFresh ? '（刚施加，这一轮不减）' : ''}`;
    default: return `${n} 层，${you}下回合开始时失去 ${n} 生命，之后剩 ${n - 1} 层`;
  }
}
export const gustNow = turn => {
  const foe = ENEMY_GUST_ROUND - turn, me = PLAYER_GUST_TURN - turn;
  return `现在是第 ${turn} 回合。${foe > 0 ? `再过 ${foe} 回合，敌人行动前开始加力量` : '敌人每次行动前都会得 1 力量'}；${me > 0 ? `再过 ${me} 回合，你开始失血` : `你下回合开始会失去 ${gustLoss(turn + 1)} 生命`}。`;
};

/** 这个词在当前战斗里的实况，没有就返回空数组。name 给出敌人的显示名。 */
export function termNow(run, term, name = e => ENEMIES[e.id].name) {
  const c = run?.combat;
  if (!c) return [];
  const foes = c.enemies.filter(e => e.hp > 0), s = STATUS.find(([, n]) => n === term), res = CHARACTERS[run.char].res;
  if (s) return [...(c.player[s[0]] ? [`你：${lasting(c.player, s[0], true)}。`] : []), ...foes.filter(e => e[s[0]]).map(e => `${name(e)}：${lasting(e, s[0], false)}。`)];
  if (term === '格挡') return [`你有 ${c.player.block} 格挡。`, ...foes.filter(e => e.block).map(e => `${name(e)}有 ${e.block} 格挡。`)];
  if (term === res.name) return [`现在有 ${c[res.key]}/${res.cap}。`];
  if (term === '开花') return run.char === 'ling' ? [`芽灯 ${c.buds}/${res.cap}，这回合结束时${c.buds >= BLOOM.cost ? '会' : '不会'}自动开花。本场已开花 ${c.n.blooms} 次。`] : [];
  if (term === '寄信' || term === '来信') return [`本场已收信 ${c.n.receives} 次，下一封${(c.n.receives + 1) % 2 ? '不减费' : '减 1 费'}。${c.envelope ? `信封里是${quote(c.envelope)}。` : c.t.mailed ? '这回合已经寄过。' : '这回合还能寄 1 张。'}`];
  if (term === '逆风') return [gustNow(c.turn)];
  return [];
}
/** 释义里提到的其他词语，用来接着查。 */
export const related = term => Object.keys(GLOSSARY).filter(k => k !== term && GLOSSARY[term].includes(k));
