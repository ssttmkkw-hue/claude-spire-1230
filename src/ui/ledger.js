// 展示账本：把规则事件逐条记到一份独立的副本上，动画放到哪一步，画面就停在哪一步的数值。
// 无 DOM、不调用规则，也不碰随机数。全部事件记完应与已提交的状态一致，由测试核对。
import { CARDS } from '../data/cards.js';
import { RELICS } from '../data/relics.js';
import { POTIONS } from '../data/potions.js';

const blank = () => ({ plays: 0, attacks: 0, spent: 0, spends: 0, mailed: false, received: 0, dealt: 0, gained: 0, poisons: 0, blooms: 0 });

/** 开战前的一刻：双方就位，牌都还在抽牌堆里。由开战后的状态倒推，用来回放开场。 */
export function opening(run) {
  const next = structuredClone(run), c = next.combat;
  c.draw = [...c.draw, ...c.hand];
  Object.assign(c, { turn: 0, hand: [], energy: 0, color: 0, buds: 0, powers: [], t: blank() });
  Object.assign(c.player, { block: 0, str: 0, dex: 0, weak: 0, vuln: 0, poison: 0 });
  return next;
}

const take = (list, uid) => { const i = list.findIndex(k => k.uid === uid); return i < 0 ? null : list.splice(i, 1)[0]; };
const plain = ({ letter, discount, ...card }) => card;

/** 记一条事件。只改传入的展示副本。 */
export function record(run, e) {
  const c = run.combat, p = c.player;
  const who = id => (id === 'p' ? p : c.enemies.find(k => k.uid === id));
  switch (e.t) {
    case 'turn': c.turn = e.turn; c.phase = 'player'; p.block = 0; c.t = blank(); break;
    case 'refill': c.energy = e.energy; c.next = { energy: 0, draw: 0 }; break;
    case 'play': {
      take(c.hand, e.uid);
      c.energy -= e.cost; c.t.plays++; c.n.plays++;
      if (e.kind === 'attack') c.t.attacks++;
      if (e.kind === 'power') c.n.powers++;
      if (e.letter) c.n.letters++;
      break;
    }
    case 'settle': c[e.to].push(e.to === 'powers' ? { uid: e.uid, id: e.card.id, up: e.card.up, turnUses: 0 } : e.card); break;
    case 'mail': take(c.hand, e.uid); c.envelope = e.card; c.t.mailed = true; c.n.mails++; break;
    case 'receive': c.envelope = null; c.hand.push(e.card); c.t.received++; c.n.receives = e.nth; break;
    case 'draw': take(c.draw, e.uid); c.hand.push(e.card); break;
    case 'shuffle': c.draw = c.discard; c.discard = []; break;
    case 'discard': take(c.hand, e.uid); c.discard.push(e.card); break;
    case 'make': for (const k of e.cards) c[k.to].push(k.card); break;
    case 'sweep':
      for (const zone of ['hand', 'draw', 'discard']) for (const uid of e.burnt) { const k = take(c[zone], uid); if (k) c.exhaust.push(plain(k)); }
      c.discard.push(...c.hand.map(plain)); c.hand = []; c.energy = 0; break;
    case 'energy': c.energy = e.energy; break;
    case 'color': c.color = e.color; if (e.n < 0) { c.t.spent -= e.n; c.t.spends++; } break;
    case 'bud': c.buds = e.buds; break;
    case 'bloom': c.n.blooms++; c.t.blooms++; break;
    case 'block': who(e.who).block = e.block; break;
    case 'heal': run.hp = e.hp; break;
    case 'status': if (e.next) c.next = { ...e.next }; else if (e.key) who(e.who)[e.key] = e.now; break;
    case 'fade': who(e.who)[e.key] = e.now; break;
    case 'hurt': if (e.who === 'p') run.hp = e.hp; else who(e.who).hp = e.hp; who(e.who).block = e.block; break;
    case 'potion': run.potions[e.slot] = null; break;
    case 'enemyAct': who(e.uid).block = 0; break;
    case 'cross': who(e.who).pending = true; break;
    case 'phase': Object.assign(who(e.uid), { phase: 1, pending: false }); break;
    case 'ready': who(e.uid).move = e.move; break;
    case 'die': Object.assign(who(e.who), { dead: true, block: 0 }); break;
    default: break; // endTurn、op、trigger、end 只用于表现
  }
}

/** 画面上能看到的那部分状态。核对账本时用，牌堆不计顺序。 */
export function visible(run) {
  const c = run.combat, pile = list => list.map(k => k.uid).sort((a, b) => a - b);
  const { vulnFresh, ...player } = c.player;
  return {
    hp: run.hp, potions: run.potions, turn: c.turn, energy: c.energy, color: c.color, buds: c.buds, next: c.next, player,
    hand: c.hand.map(k => [k.uid, k.id, k.up, !!k.letter, k.discount || 0]), envelope: c.envelope?.uid ?? null,
    draw: pile(c.draw), discard: pile(c.discard), exhaust: pile(c.exhaust), powers: c.powers.map(k => k.uid),
    plays: c.t.plays, mailed: c.t.mailed, receives: c.n.receives, blooms: c.n.blooms,
    foes: c.enemies.map(e => [e.uid, e.hp, e.block, e.str, e.weak, e.vuln, e.poison, e.phase, e.pending, e.move]),
  };
}

/**
 * 把一次动作的结果写成一句中文。减少动态、跳过动画时靠它交代发生了什么，其他模式下留在说明栏里供回看。
 * nameOf 收敌人编号，返回画面上的称呼。
 */
export function digest(ev, nameOf) {
  const out = [], foes = new Map(), me = { lost: 0, absorbed: 0, hits: 0, block: 0 }, died = [], fired = [];
  const add = (who, h) => { const s = foes.get(who) || { lost: 0, absorbed: 0, hits: 0, other: [] }; foes.set(who, s); return Object.assign(s, h(s)); };
  let own = {}, letter = null, drew = 0, turn = 0;
  for (const e of ev) {
    if (e.t === 'hurt' && e.who === 'p') {
      if (e.direct) out.push(`因${e.source}失去 ${e.lost} 生命`);
      else { me.lost += e.lost; me.absorbed += e.absorbed; me.hits++; }
    } else if (e.t === 'hurt') add(e.who, s => (e.direct ? { other: [...s.other, `因${e.source}失去 ${e.lost}`] } : { lost: s.lost + e.lost, absorbed: s.absorbed + e.absorbed, hits: s.hits + 1 }));
    else if (e.t === 'status' && e.who !== 'p') add(e.who, s => ({ other: [...s.other, e.text] }));
    else if (e.t === 'status') out.push(e.good ? e.text : `你得到${e.text}`);
    else if (e.t === 'block' && e.who === 'p') me.block += e.n;
    else if (e.t === 'block') add(e.who, s => ({ other: [...s.other, `格挡 +${e.n}`] }));
    else if (e.t === 'color' || e.t === 'bud') { const k = e.t === 'color' ? '风彩' : '芽灯'; own[k] = (own[k] || 0) + e.n; }
    else if (e.t === 'heal' && e.n) out.push(`回复 ${e.n} 生命`);
    else if (e.t === 'bloom') out.push('开花');
    else if (e.t === 'energy') out.push(`能量 +${e.n}`);
    else if (e.t === 'make') out.push(e.text);
    else if (e.t === 'draw') drew++;
    else if (e.t === 'turn') turn = e.turn;
    else if (e.t === 'mail') out.push(`寄出“${CARDS[e.card.id].name}”`);
    else if (e.t === 'potion') out.push(`用掉“${POTIONS[e.id].name}”`);
    else if (e.t === 'receive') letter = e.card;
    else if (e.t === 'die') died.push(e.who);
    else if (e.t === 'phase') out.push(`${nameOf(e.uid)}变招：${e.title}`);
    else if (e.t === 'trigger') { const n = (RELICS[e.id] || CARDS[e.id]).name; if (!fired.includes(n)) fired.push(n); }
  }
  const head = [];
  for (const [who, s] of foes) {
    const bits = [];
    if (s.hits) bits.push(`失去 ${s.lost}${s.hits > 1 ? `（${s.hits} 段合计）` : ''}${s.absorbed ? `，格挡吸收 ${s.absorbed}` : ''}`);
    bits.push(...s.other);
    if (died.includes(who)) bits.push('倒下');
    if (bits.length) head.push(`${nameOf(who)}${bits.join('，')}`);
  }
  if (me.hits) head.push(`受到攻击，失去 ${me.lost} 生命${me.absorbed ? `，格挡吸收 ${me.absorbed}` : ''}`);
  if (me.block) out.push(`格挡 +${me.block}`);
  for (const [k, n] of Object.entries(own)) if (n) out.push(`${k} ${n > 0 ? '+' : ''}${n}`);
  if (letter) out.push(`收到来信“${CARDS[letter.id].name}”${letter.discount ? '，减 1 费' : ''}`);
  if (drew && !turn) out.push(`抽 ${drew} 张`);
  if (fired.length) out.push(`${fired.map(n => `“${n}”`).join('')}触发`);
  const all = [...head, ...out];
  return all.length ? `${all.join('；')}。` : '';
}
