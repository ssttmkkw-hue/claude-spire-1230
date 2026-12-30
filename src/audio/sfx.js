// 音效配方。每条都由短促的振荡器和滤波噪声拼成，写法是 (一次触发的工具, 参数)。
import { RANK } from './engine.js';

const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]; // 五声音阶，资源音按点数往上走

export const SFX = {
  tap: s => { s.tone(620, 0.07, 0.2, { src: 'triangle', f2: 480 }); s.hiss(['bandpass', 2600, 1.2], 0.03, 0.12); },
  play: s => { s.hiss(['bandpass', 1500, 0.8, 3200], 0.11, 0.16); s.tone(240, 0.06, 0.08, { src: 'triangle', f2: 180, at: 0.09 }); },
  draw: s => s.hiss(['bandpass', 2400, 1.4, 4200], 0.07, 0.3),
  shuffle: s => { for (let i = 0; i < 6; i++) s.hiss(['bandpass', 1800 + (i % 3) * 500, 1.6], 0.045, 0.12, { at: i * 0.036 }); },
  // 寄信：两声折纸，落进木匣。收信：开盖，展开，邮戳一按。
  mail: s => { s.hiss(['highpass', 2600, 0.7], 0.09, 0.14); s.hiss(['highpass', 3400, 0.7], 0.07, 0.13, { at: 0.13 }); s.tone(190, 0.12, 0.19, { src: 'triangle', f2: 120, at: 0.31 }); s.hiss(['bandpass', 700, 2], 0.05, 0.2, { at: 0.31 }); },
  receive: s => { s.tone(330, 0.07, 0.14, { src: 'triangle', f2: 440 }); s.hiss(['bandpass', 3000, 0.8, 1800], 0.13, 0.13, { at: 0.05 }); s.tone(150, 0.1, 0.2, { src: 'sine', f2: 90, at: 0.2 }); s.tone(P[4], 0.3, 0.09, { at: 0.24 }); s.tone(P[7], 0.36, 0.07, { at: 0.31 }); },
  exhaust: s => { s.hiss(['lowpass', 3800, 0.6, 300], 0.34, 0.15); s.tone(700, 0.26, 0.05, { f2: 210 }); },
  // 攻击：音高下滑，叠一记瞬态。连击逐段略高、略轻。
  hit: s => { s.key(); s.tone(300, 0.2, 0.55, { src: 'triangle', f2: 78 }); s.hiss(['lowpass', 2600, 0.8, 500], 0.1, 0.45); s.hiss(['bandpass', 4200, 1], 0.03, 0.2); },
  combo: (s, { nth = 1 }) => { s.key(); const k = 1 + Math.min(nth, 6) * 0.09; s.tone(320 * k, 0.14, 0.42, { src: 'triangle', f2: 100 * k }); s.hiss(['bandpass', 2300 * k, 1], 0.05, 0.26); },
  hurt: s => { s.key(); s.tone(170, 0.26, 0.6, { src: 'triangle', f2: 58 }); s.hiss(['lowpass', 1100, 0.9, 300], 0.13, 0.36); },
  block: s => { s.tone(392, 0.16, 0.15, { src: 'triangle' }); s.tone(588, 0.2, 0.1, { at: 0.02 }); s.hiss(['bandpass', 1200, 2], 0.05, 0.1); },
  guard: s => { s.key(); s.tone(210, 0.1, 0.3, { src: 'square', f2: 170, band: ['lowpass', 900] }); s.tone(840, 0.12, 0.1); },
  shatter: s => { s.key(); for (const [f, at] of [[1870, 0], [2490, 0.02], [3320, 0.055], [2210, 0.09]]) s.tone(f, 0.24, 0.1, { at, f2: f * 0.94 }); s.hiss(['highpass', 3800, 0.8], 0.16, 0.2); },
  poison: s => { for (const [f, at] of [[210, 0], [290, 0.07], [240, 0.13]]) s.tone(f, 0.09, 0.2, { at, f2: f * 1.7, band: ['lowpass', 760, 4] }); },
  sting: s => { s.tone(900, 0.16, 0.18, { src: 'sawtooth', f2: 180, band: ['lowpass', 2200] }); s.hiss(['bandpass', 1700, 1.6], 0.07, 0.18); },
  hex: s => { s.tone(466, 0.26, 0.2, { src: 'triangle', f2: 311 }); s.tone(440, 0.26, 0.15, { src: 'triangle', f2: 294, at: 0.03 }); },
  buff: s => { s.tone(392, 0.12, 0.13, { src: 'triangle', f2: 523 }); s.tone(P[2], 0.2, 0.1, { at: 0.08 }); },
  charge: s => { s.key(); s.tone(110, 0.42, 0.12, { src: 'sawtooth', f2: 330, band: ['lowpass', 500, 3, 1800], attack: 0.2 }); s.hiss(['bandpass', 500, 2, 2400], 0.4, 0.12, { attack: 0.25 }); },
  heal: s => [0, 2, 4].forEach((k, i) => s.tone(P[k], 0.34, 0.13, { at: i * 0.07 })),
  bloom: s => { [0, 2, 3, 5].forEach((k, i) => s.tone(P[k], 0.42, 0.12, { at: i * 0.05, src: i % 2 ? 'triangle' : 'sine' })); s.hiss(['bandpass', 1200, 0.7, 5200], 0.3, 0.1); },
  gather: (s, { n = 1 }) => { for (let i = 0; i < Math.min(n, 4); i++) s.tone(P[2 + i], 0.13, 0.1, { at: i * 0.045 }); },
  spend: (s, { n = 1 }) => { for (let i = 0; i < Math.min(n, 4); i++) s.tone(P[6 - i], 0.11, 0.1, { at: i * 0.035, src: 'triangle' }); s.hiss(['bandpass', 3600, 1, 1600], 0.12, 0.08); },
  power: s => { s.tone(196, 0.5, 0.14, { src: 'triangle', attack: 0.05 }); [1, 3, 5].forEach((k, i) => s.tone(P[k], 0.46, 0.08, { at: 0.05 + i * 0.05 })); },
  relic: s => { s.tone(1568, 0.26, 0.09); s.tone(2093, 0.3, 0.07, { at: 0.06 }); },
  potion: s => { s.tone(520, 0.05, 0.2, { f2: 1100, band: ['lowpass', 1800] }); for (let i = 0; i < 4; i++) s.tone(300 + i * 70, 0.07, 0.15, { at: 0.08 + i * 0.055, f2: 520 + i * 90, band: ['lowpass', 1100, 3] }); },
  coin: s => { s.tone(1319, 0.09, 0.13, { src: 'triangle' }); s.tone(1760, 0.24, 0.12, { src: 'triangle', at: 0.07 }); },
  reward: s => [0, 2, 3, 5, 7].forEach((k, i) => s.tone(P[k], 0.4, 0.07 + i * 0.013, { at: i * 0.07 })),
  upgrade: s => { s.hiss(['highpass', 2000, 0.6, 7000], 0.36, 0.09, { attack: 0.15 }); [3, 4, 5, 7].forEach((k, i) => s.tone(P[k], 0.36, 0.11, { at: 0.1 + i * 0.06, src: 'triangle' })); },
  sail: s => { s.hiss(['bandpass', 500, 0.8, 1700], 0.4, 0.16, { attack: 0.14 }); s.tone(150, 0.09, 0.26, { src: 'sine', f2: 95, at: 0.02 }); },
  rest: s => { [4, 2, 0].forEach((k, i) => s.tone(P[k] / 2, 0.6, 0.12, { at: i * 0.16, attack: 0.03 })); },
  phase: s => { s.key(); s.tone(98, 0.9, 0.3, { src: 'sawtooth', f2: 196, band: ['lowpass', 400, 2, 2400], attack: 0.12 }); s.hiss(['bandpass', 600, 1, 5000], 0.7, 0.18, { attack: 0.4 }); [0, 3, 5, 7].forEach((k, i) => s.tone(P[k], 0.5, 0.12, { at: 0.42 + i * 0.06, src: 'triangle' })); },
  fall: s => { s.tone(420, 0.3, 0.18, { src: 'triangle', f2: 130 }); s.hiss(['lowpass', 1500, 0.7, 260], 0.28, 0.16); },
  win: s => { s.key(); [0, 2, 3, 5].forEach((k, i) => s.tone(P[k], 0.5, 0.16, { at: i * 0.09, src: 'triangle' })); s.tone(261.6, 0.7, 0.14, { at: 0.27, src: 'triangle' }); },
  lose: s => { s.key(); [392, 349.2, 293.7, 196].forEach((f, i) => s.tone(f, 0.55, 0.17, { at: i * 0.17, src: 'triangle' })); },
  deny: s => { s.tone(220, 0.09, 0.16, { src: 'triangle' }); s.tone(208, 0.12, 0.14, { src: 'triangle', at: 0.08 }); },
};

export class Sfx {
  constructor(engine) { this.engine = engine; this.recent = new Map(); this.played = {}; }

  play(name, opts = {}) {
    const { engine: g } = this, recipe = SFX[name];
    if (!recipe || !g.on) return false;
    const t = g.now + (opts.at || 0), last = this.recent.get(name);
    if (last && t - last.t < 0.024) return false; // 同一瞬间的重复只响一次
    const run = last && t - last.t < 0.22 ? last.run + 1 : 0, soft = Math.max(0.35, 0.8 ** run); // 连着响时逐次放轻
    this.recent.set(name, { t, run });
    this.played[name] = (this.played[name] || 0) + 1;
    let rank = RANK.sfx;
    recipe({
      key: () => { rank = RANK.key; },
      tone: (f, dur, gain, { at = 0, ...o } = {}) => g.voice({ f, dur, gain: gain * soft, at: t + at, rank, ...o }),
      hiss: (band, dur, gain, { at = 0, ...o } = {}) => g.voice({ src: 'noise', band, dur, gain: gain * soft, at: t + at, rank, ...o }),
    }, opts);
    return true;
  }
}
