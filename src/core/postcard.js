// 归航明信片。正文只写这一程真实发生过的事，缺项改写为经过的战斗。
import { CARDS } from '../data/cards.js';
import { ENEMIES } from '../data/enemies.js';
import { ACTS, CHARTERS } from '../data/acts.js';

/** 归航时各自的一句话。 */
const HOME = {
  lan: '我把剩下的一截风彩系在桅尖上。以后谁家的信想寄给明天，抬头就能找到船。',
  ling: '背匣空了一半，种子都留在了路上。等明年这时候，沿途该开花了。',
};

export const foesOf = p => p.foes.map(id => ENEMIES[id].name).join('和');
const total = o => Object.values(o).reduce((a, b) => a + b, 0);
/** 寄出后没有收回的信。战斗在寄信当回合结束时，信会随这场战斗一起散去。 */
export const undelivered = s => Math.max(0, s.mails - s.receives);

/** 寄信这一段：寄出与收到分开写，没收到的不说成送达。 */
function letters(s) {
  const top = Object.entries(s.mailed).sort((a, b) => b[1] - a[1])[0];
  if (!top) return ['这一程我没有给自己寄过信，下次想试试。'];
  const [id, sent] = top, name = `“${CARDS[id].name}”`;
  // 旧存档没有按牌记收信，只写总数。
  if (total(s.received) !== s.receives) return [`寄给自己最多的一封是${name}，寄出 ${sent} 次。整程一共寄出 ${s.mails} 封，收到 ${s.receives} 封。`];
  const got = s.received[id] || 0, lost = sent - got;
  if (!lost) return [`寄给自己最多的一封是${name}，寄出 ${sent} 次，每次都准时到了。`, ...(undelivered(s) ? [`另有 ${undelivered(s)} 封别的信还没等到明天，战斗就先结束了。`] : [])];
  return [`寄给自己最多的一封是${name}，寄出 ${sent} 次，收到 ${got} 次。剩下 ${lost} 封还在半路，战斗就先结束了，算是写给海风的。`];
}

/** 最后一幕的委托，写交付时的真实结果。没走到第 9 层就写成仍在船上。 */
function deed(run) {
  const here = run.stats.charters.find(c => c.act === run.act), ch = run.charter;
  const name = k => CHARTERS[k].name, place = ACTS[run.act - 1].name;
  if (here) {
    if (!here.ok) return `${place}那封${name(here.kind)}委托没赶上，他们说平安就好。`;
    return ch?.card ? `${place}那封金笺委托送到了，守灯人替我把“${CARDS[ch.card].name}”描了金。` : `${place}那封${name(here.kind)}委托，我赶在第 9 层交到了${ch?.gold ? `，换回 ${ch.gold} 金` : ''}。`;
  }
  return ch?.state === 'open' ? `${place}那封${name(ch.kind)}委托还压在舱里，没来得及交。` : null;
}

/** 最后一场战斗。 */
function finale(run) {
  const { stats: s, path } = run, last = path.at(-1);
  if (run.result === 'win') {
    const got = last?.receives || 0;
    return [`最后一场打了 ${last.turns} 个回合，${got ? `有 ${got} 封信在半道上接住了我` : '一封信也没用上，全凭手里的牌'}。`, '悬日织梦机松开最后一根线，三座风站都转起来了。屋顶上全是灯。', `${HOME[run.char]}天亮以后，记得开窗。`];
  }
  if (s.abandoned) return ['我在半路调了头。信还在船上，换个日子再送。'];
  return s.lastHit ? [`第 ${s.lastHit.turn} 回合，${s.lastHit.source}拦住了我。没送出去的信都还干着，请等下一班船。`, ACTS[run.act - 1].cared] : [];
}

export function postcard(run) {
  const s = run.stats, lines = [], mem = s.memories.at(-1);
  const beaten = run.path.filter(p => p.turns && !(p === run.path.at(-1) && run.result === 'lose')).at(-1);
  if (mem) lines.push(`路过${ACTS[mem.act - 1].name}时，我${mem.text}。`);
  else if (beaten) lines.push(`在${ACTS[beaten.act - 1].name}，我送走了${foesOf(beaten)}，花了 ${beaten.turns} 个回合。`);
  lines.push(...letters(s));
  const d = deed(run);
  if (d) lines.push(d);
  return [...lines, ...finale(run)];
}
