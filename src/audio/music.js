// 配乐调度：按音频时钟提前约 100 毫秒排音，换场 0.6 秒交叉淡化。任何时候至多一首在响、一首在退。
import { RANK } from './engine.js';
import { arrange, BAR, bars, SCORES } from './score.js';

const AHEAD = 0.1, FADE = 0.6, TICK = 30;
const hz = m => 440 * 2 ** ((m - 69) / 12);

/** 主旋律的几种音色：钟、簧、笛、铜。每种至多两路。 */
const LEAD = {
  bell: (v, f, len, g) => { v({ f, dur: Math.max(0.5, len * 1.25), gain: g, attack: 0.006 }); v({ f: f * 2.76, dur: 0.22, gain: g * 0.16, attack: 0.002 }); },
  reed: (v, f, len, g) => { v({ src: 'triangle', f, dur: len * 1.02, gain: g * 0.95, attack: 0.03, hold: len * 0.45 }); v({ src: 'square', f, dur: len * 0.8, gain: g * 0.1, attack: 0.03, band: ['lowpass', 1500] }); },
  pipe: (v, f, len, g) => { v({ f, dur: len * 1.05, gain: g, attack: 0.05, hold: len * 0.5 }); v({ src: 'noise', dur: 0.12, gain: g * 0.14, attack: 0.02, band: ['bandpass', f * 2, 3] }); },
  brass: (v, f, len, g) => { v({ src: 'sawtooth', f, dur: len * 0.95, gain: g * 0.5, attack: 0.025, hold: len * 0.35, band: ['lowpass', 900, 1, 1700] }); v({ src: 'triangle', f, dur: len, gain: g * 0.55, attack: 0.02, hold: len * 0.3 }); },
};
const PART = {
  tune: (v, e, f, len, s) => LEAD[s.lead](o => v({ rank: RANK.tune, ...o }), f, len, 0.2 * e.vel),
  echo: (v, e, f, len) => v({ f, dur: Math.max(0.35, len), gain: 0.07 * e.vel, attack: 0.008, rank: RANK.tune }),
  reply: (v, e, f, len) => { v({ src: 'triangle', f, dur: len + 0.25, gain: 0.12 * e.vel, attack: 0.006, rank: RANK.tune }); },
  bass: (v, e, f, len) => v({ src: 'triangle', f, dur: len, gain: 0.3 * e.vel, attack: 0.012, hold: len * 0.4, rank: RANK.bass }),
  pad: (v, e, f, len) => v({ src: 'triangle', f, dur: len * 1.12, gain: 0.05 * e.vel, attack: len * 0.3, hold: len * 0.3, detune: (e.midi % 3) * 5 - 5, band: ['lowpass', 1100], rank: RANK.pad }),
  arp: (v, e, f) => v({ f, dur: 0.42, gain: 0.07 * e.vel, attack: 0.005, rank: RANK.pad }),
  stab: (v, e, f) => v({ src: 'sawtooth', f, dur: 0.17, gain: 0.075 * e.vel, attack: 0.004, band: ['lowpass', 1900, 2, 500], rank: RANK.pad }),
  kick: (v, e) => v({ f: 120, f2: 44, dur: 0.2, gain: 0.4 * e.vel, attack: 0.002, rank: RANK.bass }),
  hat: (v, e) => v({ src: 'noise', dur: 0.045, gain: 0.055 * e.vel, attack: 0.001, band: ['highpass', 6500], rank: RANK.air }),
  air: (v, e, f, len) => v({ src: 'noise', dur: len, gain: 0.028 * e.vel, attack: len * 0.45, band: ['bandpass', 520, 0.6, 900], rank: RANK.air }),
};

export class Music {
  constructor(engine) {
    this.engine = engine;
    this.want = null; // 当前场景要的曲子，解锁前先记着
    this.deck = null;
    this.leaving = null;
    this.timer = null;
    this.serial = 0;
  }

  /** 换到某个场景。同一首只调整层次，不重新开始。 */
  scene(name, { act = 0, high = false } = {}) {
    this.want = { name, act, high };
    this.follow();
  }

  follow() {
    const { engine: g, want } = this;
    if (!want || !g.on) return;
    const key = `${want.name}/${want.act}`;
    if (this.deck?.key === key) this.deck.high = want.high;
    else {
      if (this.leaving) this.drop(this.leaving);
      if (this.deck) { this.leaving = this.deck; const p = this.deck.gain.gain; p.cancelScheduledValues(g.now); p.setValueAtTime(p.value, g.now); p.linearRampToValueAtTime(0, g.now + FADE); this.leaving.until = g.now + FADE; }
      const gain = g.ctx.createGain();
      gain.connect(g.music);
      gain.gain.setValueAtTime(0, g.now);
      gain.gain.linearRampToValueAtTime(1, g.now + FADE);
      this.deck = { id: ++this.serial, key, ...want, gain, bar: 0, start: g.now + 0.06, queue: null, until: Infinity };
    }
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
  }

  /** 引擎停下（静音、后台）时计时器也停。时钟被挂起，恢复后从断处继续。 */
  sync() { if (this.engine.on) this.follow(); else { clearInterval(this.timer); this.timer = null; } }

  tick() {
    const { engine: g, leaving } = this;
    if (!g.on) { this.sync(); return; }
    if (leaving && g.now >= leaving.until) { this.drop(leaving); this.leaving = null; }
    if (this.deck) this.fill(this.deck, g.now + AHEAD);
    if (this.leaving) this.fill(this.leaving, Math.min(g.now + AHEAD, this.leaving.until));
  }

  /** 把 until 之前该响的音全部排好。 */
  fill(d, until) {
    const g = this.engine, s = SCORES[d.name], beat = 60 / s.bpm;
    for (;;) {
      d.queue ??= arrange(d.name, d.bar, d);
      const e = d.queue[0], t = d.start + (e ? e.at : BAR) * beat;
      if (t >= until) return;
      if (!e) { d.bar = (d.bar + 1) % bars(s); d.start += BAR * beat; d.queue = null; continue; }
      if (t < g.now - 0.2) { d.start += g.now - t; continue; } // 主线程卡住过：顺延，不把漏掉的音挤在一起补放
      d.queue.shift();
      const at = Math.max(t, g.now);
      PART[e.part](o => g.voice({ at, out: d.gain, owner: d.id, ...o }), e, hz(e.midi), e.len * beat, s);
    }
  }

  drop(d) { this.engine.stopOwner(d.id, 0.02); d.gain.disconnect(); }
}
export { FADE };
