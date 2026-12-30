// 原创乐谱。旋律写成“音级:拍数”，+ 为高八度，- 为低八度，r 为休止，竖线分小节，每小节四拍。
// 和声只写每小节的根音音级，编配由 arrange() 按曲式逐小节展开成事件。无随机数，同一小节永远得到同样的音。
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10],
};
export const BAR = 4;

export function parse(text) {
  return text.split('|').map(bar => {
    let at = 0;
    const notes = [];
    for (const word of bar.trim().split(/\s+/)) {
      const m = /^(r|[+-]?[1-7]):([\d.]+)$/.exec(word);
      if (!m) throw new Error(`乐谱写错了：${word}`);
      const len = Number(m[2]);
      if (m[1] !== 'r') notes.push({ at, len, deg: Number(m[1].at(-1)) - 1 + (m[1][0] === '+' ? 7 : m[1][0] === '-' ? -7 : 0) });
      at += len;
    }
    if (Math.abs(at - BAR) > 1e-6) throw new Error(`小节不满四拍：${bar}`);
    return notes;
  });
}
const sec = (chords, tune, reply = null) => ({ chords: chords.split(' ').map(Number), tune: parse(tune), reply: reply && parse(reply) });

/** 曲式里每一段的编配：数值是该声部的力度，缺省即不响。 */
const calm = [
  ['A', { tune: 0.8, pad: 0.8, bass: 0.6 }], ['A', { tune: 0.9, pad: 0.7, bass: 0.8, arp: 0.7, air: 0.8 }],
  ['B', { tune: 1, pad: 1, bass: 0.9, arp: 0.8, echo: 0.6 }], ['B', { echo: 0.9, pad: 0.8, bass: 0.7, arp: 1, air: 1 }],
];
const drive = [
  ['A', { tune: 0.8, bass: 0.9, stab: 0.8, kick: 0.8 }], ['A', { tune: 1, bass: 1, stab: 0.9, kick: 1, hat: 0.7, pad: 0.5 }],
  ['B', { tune: 1, bass: 1, stab: 0.7, kick: 0.9, hat: 0.9, pad: 0.9 }], ['B', { tune: 0.7, echo: 0.8, bass: 0.8, stab: 1, kick: 0.6, hat: 0.5 }],
];

export const SCORES = {
  title: { bpm: 76, root: 62, mode: 'major', lead: 'bell', form: calm, A: sec('1 5 6 4 1 3 4 5', '3:1 5:1 +1:1.5 7:.5 | 6:1 5:2 r:1 | 6:1 +1:1 +2:1.5 +1:.5 | 6:3 r:1 | 5:1 3:1 +1:1.5 +2:.5 | +3:1 7:2 r:1 | 6:1 +1:1 5:1 4:1 | 5:3 r:1'),
    B: sec('4 5 3 6 2 4 5 1', '+1:1.5 6:.5 4:1 6:1 | 7:1.5 5:.5 +2:1 r:1 | +3:1.5 +2:.5 7:1 5:1 | +1:2 6:1 r:1 | 4:1 6:1 +1:1 +2:1 | +1:1.5 6:.5 4:1 r:1 | 5:1 7:1 +2:1 +4:1 | +3:3 r:1') },
  // 露帆湾：摇橹般的短句，句尾总留一拍给浪声。
  act1: { bpm: 84, root: 67, mode: 'major', lead: 'reed', form: calm, A: sec('1 4 1 5 6 4 2 5', '1:.5 2:.5 3:1 5:1 r:1 | 6:1 4:1 +1:1.5 r:.5 | 7:.5 +1:.5 5:1 3:1 r:1 | 2:2 5:1 r:1 | 6:.5 7:.5 +1:1 +3:1 r:1 | +2:1 +1:1 6:1 r:1 | 4:.5 5:.5 6:1 +1:1 6:1 | 5:3 r:1'),
    B: sec('4 4 1 1 2 5 3 5', '+4:1.5 +3:.5 +1:1 6:1 | r:1 6:1 +1:1 +2:1 | +3:1.5 +1:.5 5:2 | r:2 3:1 5:1 | 6:1 4:1 2:1 4:1 | 7:1.5 +1:.5 +2:1 r:1 | +3:1 7:1 5:1 r:1 | +2:2 7:1 r:1') },
  // 虹穗原：降七级让花田带一点旧民歌的味道。
  act2: { bpm: 78, root: 65, mode: 'mixo', lead: 'pipe', form: calm, A: sec('1 7 4 1 1 5 7 1', '5:1 3:.5 5:.5 6:1 5:1 | 4:1 2:1 7:1.5 r:.5 | +1:1 6:.5 4:.5 6:1 r:1 | 5:3 r:1 | 3:.5 4:.5 5:1 +1:1 +2:1 | +3:1.5 +2:.5 7:1 r:1 | +1:1 7:.5 6:.5 4:1 2:1 | 1:3 r:1'),
    B: sec('6 4 2 5 6 4 5 1', '+1:1 +3:1 +2:.5 +1:.5 6:1 | 4:2 r:1 6:1 | +2:1 +4:1 +3:.5 +2:.5 +1:1 | 7:2 r:2 | 6:.5 7:.5 +1:1 +3:1 +5:1 | +4:1.5 +3:.5 +1:1 r:1 | +2:1 7:1 5:1 7:1 | +1:3 r:1') },
  // 昼星庭：升四级，悬着不落地。
  act3: { bpm: 80, root: 61, mode: 'lydian', lead: 'bell', form: calm, A: sec('1 2 1 2 6 3 2 5', '+1:2 5:1 7:1 | +2:1.5 +1:.5 6:1 r:1 | +3:2 +1:1 5:1 | +4:1 +3:.5 +2:.5 7:1 r:1 | 6:1 +1:1 +3:2 | 7:1 5:1 3:1 r:1 | 4:1 6:1 +1:1 +2:1 | 7:3 r:1'),
    B: sec('3 6 2 1 1 6 2 5', 'r:1 5:.5 7:.5 +2:1 +3:1 | +1:2 6:1 r:1 | r:1 6:.5 +1:.5 +2:1 +4:1 | +3:3 r:1 | +5:1.5 +4:.5 +3:1 +2:1 | +1:1 7:1 6:1 r:1 | +2:1 +3:1 6:1 7:1 | 5:3 r:1') },
  normal: { bpm: 104, root: 57, mode: 'dorian', lead: 'reed', form: drive, A: sec('1 1 4 4 1 7 4 5', '1:.5 r:.5 3:.5 4:.5 5:1 r:1 | 5:.5 6:.5 5:.5 3:.5 4:1 r:1 | 6:.5 r:.5 +1:.5 6:.5 5:1 4:1 | 6:1.5 r:2.5 | 1:.5 r:.5 3:.5 5:.5 +1:1 r:1 | 7:.5 +1:.5 7:.5 5:.5 4:1 2:1 | 4:.5 5:.5 6:1 +1:.5 r:.5 6:1 | 5:2 r:2'),
    B: sec('6 7 1 1 6 7 4 5', '+3:1 +1:.5 r:.5 6:1 +1:1 | +2:1 7:.5 r:.5 5:1 7:1 | +1:1.5 5:.5 3:1 5:1 | +1:1 r:3 | +3:.5 +3:.5 +1:1 6:1 r:1 | +4:.5 +4:.5 +2:1 7:1 r:1 | +1:.5 6:.5 4:1 6:.5 +1:.5 +2:1 | 7:1.5 r:2.5') },
  elite: { bpm: 112, root: 52, mode: 'minor', lead: 'brass', form: drive, A: sec('1 6 4 5 1 3 2 5', '1:.5 1:.5 r:.5 5:.5 4:.5 3:.5 2:1 | 1:.5 1:.5 r:.5 6:.5 5:1 r:1 | 4:.5 4:.5 r:.5 +1:.5 7:.5 6:.5 4:1 | 5:1 7:1 5:1 r:1 | +1:.5 +1:.5 r:.5 7:.5 5:1 3:1 | +3:1 +2:.5 7:.5 5:1 r:1 | 2:.5 4:.5 6:1 +2:.5 +1:.5 6:1 | 7:1.5 5:.5 r:2'),
    B: sec('6 7 5 1 4 1 2 5', '+1:2 6:1 +3:1 | +2:2 7:1 r:1 | 7:1 5:1 +2:1 7:1 | +1:1.5 5:.5 r:2 | 4:.5 6:.5 +1:1 +4:1 +3:1 | +1:.5 5:.5 3:1 5:1 r:1 | +2:1 +1:.5 7:.5 6:1 4:1 | 5:1 r:3') },
  // 首领：reply 是第二阶段才加入的高音回应，专填主旋律的空处。
  boss: { bpm: 116, root: 50, mode: 'minor', lead: 'brass', form: drive, A: sec('1 1 6 7 1 4 6 5', '1:1.5 5:.5 +1:1 7:.5 5:.5 | 3:1.5 2:.5 1:1 r:1 | 6:1.5 +1:.5 +3:1 +1:1 | +2:1 7:1 5:1 r:1 | +1:1.5 5:.5 +3:1 +2:.5 +1:.5 | 4:1 6:1 +1:1.5 r:.5 | +3:.5 +2:.5 +1:1 6:1 4:1 | 5:2 7:1 r:1',
    'r:2.5 +5:.5 +3:.5 +5:.5 | r:3 +3:.5 +5:.5 | r:2 +6:1 +5:1 | r:3 +7:.5 +5:.5 | r:2.5 +5:.5 +6:.5 +5:.5 | r:3 +4:.5 +6:.5 | r:2 +3:1 +6:1 | r:2 +5:.5 +4:.5 +2:1'),
  B: sec('3 7 1 5 6 3 4 5', '+3:1 +5:1 +3:1 +2:.5 +1:.5 | +2:1.5 7:.5 5:1 r:1 | 1:.5 3:.5 5:.5 +1:.5 +3:1 +2:1 | 7:2 r:2 | +1:1 6:.5 +1:.5 +3:1 +4:1 | +5:1.5 +3:.5 7:1 r:1 | 4:.5 6:.5 +1:.5 +4:.5 +3:1 +1:1 | +2:1.5 7:.5 5:1 r:1',
    'r:3 +5:.5 +7:.5 | r:2.5 +4:.5 +2:1 | r:3 +5:.5 +3:.5 | r:1 +2:.5 +4:.5 +7:1 +5:1 | r:3 +6:.5 +3:.5 | r:3 +7:.5 +5:.5 | r:2 +4:.5 +6:.5 +4:1 | r:2.5 +7:.5 +5:.5 +2:.5') },
  win: { bpm: 84, root: 62, mode: 'major', lead: 'bell', form: [['A', { tune: 1, pad: 1, bass: 1, arp: 0.7 }], ['B', { tune: 1, pad: 1, bass: 1, arp: 1, echo: 0.7, air: 0.7 }], ['A', { echo: 1, pad: 0.7, bass: 0.7, arp: 0.8 }]], A: sec('1 5 4 1 6 4 5 1', '5:.5 5:.5 +1:1.5 r:.5 +2:1 | +3:1.5 +2:.5 7:1 r:1 | +1:1 6:1 4:1 6:1 | 5:3 r:1 | 6:.5 7:.5 +1:1.5 r:.5 +3:1 | +4:1.5 +3:.5 +1:1 r:1 | +2:1 7:1 5:1 +2:1 | +1:3 r:1'),
    B: sec('4 5 3 6 2 4 5 1', '+4:1 +3:.5 +4:.5 +1:2 | +5:1 +4:.5 +2:.5 7:2 | +3:1 +2:.5 +3:.5 7:1 5:1 | +1:3 r:1 | 6:1 4:.5 6:.5 +2:1 +1:1 | 6:1 +1:1 +4:1 r:1 | +5:1.5 +4:.5 +2:1 7:1 | +1:3 r:1') },
  lose: { bpm: 70, root: 59, mode: 'minor', lead: 'pipe', form: [['A', { tune: 0.7, pad: 0.8, bass: 0.5 }], ['A', { echo: 0.8, pad: 0.7, bass: 0.5, air: 0.8 }]], A: sec('1 6 3 5 4 1 6 1', '5:1 3:1 1:1.5 r:.5 | 6:1 5:2 r:1 | 3:1 5:1 7:1.5 5:.5 | 5:3 r:1 | 6:1 4:1 +1:1.5 6:.5 | 5:1 3:2 r:1 | 3:1 1:1 -6:1 -7:1 | 1:3 r:1') },
};
/** 三幕的战斗曲各移一个调，色彩不同而骨架相同。 */
const SHIFT = [0, 0, 3, -2];

export const bars = score => score.form.length * 8;

/** 第 n 小节（从 0 起，超出则循环）的全部事件：{ at 拍, len 拍, part, midi, vel }。 */
export function arrange(name, n, { act = 0, high = false } = {}) {
  const s = SCORES[name], [key, mix] = s.form[Math.floor(n / 8) % s.form.length], part = s[key], i = n % 8;
  const root = s.root + (['normal', 'elite', 'boss'].includes(name) ? SHIFT[act] || 0 : 0), scale = MODES[s.mode], out = [];
  const pitch = deg => root + scale[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7);
  const put = (p, at, len, midi, vel) => { if (mix[p] || p === 'reply') out.push({ part: p, at, len, midi, vel: vel * (mix[p] ?? 1) }); };
  const up = root < 58 ? 12 : 0, base = part.chords[i] - 1, triad = [0, 2, 4].map(k => pitch(base + k));
  const swell = 0.86 + 0.14 * Math.sin((i / 7) * Math.PI); // 每八小节起伏一次
  for (const [k, note] of part.tune[i].entries()) {
    const vel = (k ? 0.82 : 1) * swell;
    put('tune', note.at, note.len, pitch(note.deg) + up, vel);
    put('echo', note.at + 0.02, note.len, pitch(note.deg) + up + 12, vel * 0.8);
  }
  if (high && part.reply) for (const note of part.reply[i]) put('reply', note.at, note.len, pitch(note.deg) + up + 12, 0.9);
  const low = ((triad[0] % 12) + 36) + (triad[0] % 12 < 4 ? 12 : 0);
  const deep = name === 'normal' || name === 'elite' || name === 'boss';
  if (deep) for (const [at, len, off, v] of [[0, 0.9, 0, 1], [1.5, 0.4, 0, 0.7], [2, 0.9, 7, 0.85], [3.5, 0.45, i % 2 ? 0 : 12, 0.6]]) put('bass', at, len, low + off, v);
  else { put('bass', 0, 2.4, low, 1); if (i % 4 !== 3) put('bass', 2.5, 1.2, low + 7, 0.65); }
  for (const m of triad) put('pad', 0, 4, m > 70 ? m - 12 : m, swell);
  const chord = [...triad, triad[0] + 12], order = i % 2 ? [0, 2, 1, 3, 2, 1, 2, 1] : [0, 1, 2, 3, 1, 2, 3, 2];
  order.forEach((k, j) => { if (!(i % 4 === 3 && j > 4)) put('arp', j * 0.5, 0.5, chord[k] + (deep ? 0 : 12), j % 4 ? 0.62 : 0.9); });
  (i % 4 === 3 ? [0, 0.75, 1.5, 2.25, 3, 3.5] : [0, 0.5, 1.5, 2, 2.5, 3.5]).forEach((at, j) => put('stab', at, 0.3, chord[(j * 2 + i) % 4] + up, j ? 0.68 : 1));
  (name === 'boss' ? [0, 1, 1.75, 2, 3] : [0, 1.5, 2]).forEach((at, j) => put('kick', at, 0.2, 0, j ? 0.75 : 1));
  if (i === 7) for (const at of [3, 3.25, 3.5, 3.75]) put('hat', at, 0.1, 0, 0.6 + at / 8);
  else for (const at of [0.5, 1.5, 2.5, 3.5]) put('hat', at, 0.1, 0, at === 2.5 ? 0.9 : 0.6);
  if (i % 2 === 0) put('air', 0, 7, 0, 1);
  return out.sort((a, b) => a.at - b.at);
}
