// 声音引擎：总音量、音乐、音效三条母线接限幅器，全部音色当场合成，不加载任何音频文件。
// 浏览器不支持、被拒绝或中途出错时整体退成静音，游戏照常进行。
export const MAX_VOICES = 24;
/** 两条母线的补偿增益：音效要压得过配乐，过响的部分交给限幅器。 */
export const TRIM = { music: 1.5, sfx: 2.4 };
/** 数字越大越要紧。超过上限时先让最不要紧、最早的那一路淡出。 */
export const RANK = { air: 0, pad: 1, bass: 2, tune: 3, sfx: 4, key: 5 };

export class Engine {
  /** make 返回一个 AudioContext，测试与离线渲染可替换。 */
  constructor(make = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' })) {
    this.make = make;
    this.ctx = null;
    this.failed = false;
    this.voices = new Set();
    this.level = { master: 0.8, music: 0.6, sfx: 0.8 };
    this.muted = false;
    this.hidden = false;
    this.peak = 0;
  }

  /** 只应在用户操作里调用。可以反复调用，只会建一次上下文。 */
  unlock() {
    if (this.failed) return false;
    if (!this.ctx) {
      try {
        const ctx = this.ctx = this.make();
        this.master = ctx.createGain(); this.music = ctx.createGain(); this.sfx = ctx.createGain();
        this.limit = ctx.createDynamicsCompressor();
        for (const [k, v] of Object.entries({ threshold: -9, knee: 6, ratio: 16, attack: 0.003, release: 0.16 })) this.limit[k].value = v;
        this.music.connect(this.master); this.sfx.connect(this.master); this.master.connect(this.limit); this.limit.connect(ctx.destination);
        this.noise = this.makeNoise();
        ctx.onstatechange = () => this.sync(); // 快速开关静音时，挂起与恢复会交错完成，以最后的意愿为准
        this.apply();
      } catch { this.failed = true; this.ctx = null; return false; }
    }
    this.sync();
    return true;
  }

  get on() { return !!this.ctx && !this.muted && !this.hidden; }
  get now() { return this.ctx?.currentTime ?? 0; }

  /** 静音与切后台都直接挂起上下文，恢复时时钟从原处接着走，不会补播也不会叠播。 */
  sync() {
    if (!this.ctx) return;
    const { state } = this.ctx;
    if (this.on) { if (state !== 'running') this.ctx.resume?.()?.catch?.(() => {}); } else if (state === 'running') this.ctx.suspend?.()?.catch?.(() => {});
  }
  apply() {
    if (!this.ctx) return;
    const t = this.now, set = (g, v) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); };
    // 人耳对响度近似按对数感受，滑块取平方后更顺手。
    set(this.master, this.muted ? 0 : this.level.master ** 2); set(this.music, this.level.music ** 2 * TRIM.music); set(this.sfx, this.level.sfx ** 2 * TRIM.sfx);
  }
  setLevels(level) { Object.assign(this.level, level); this.apply(); }
  /** 立即生效：增益先归零，再挂起。 */
  setMuted(v) { this.muted = v; this.apply(); this.sync(); }
  setHidden(v) { this.hidden = v; this.sync(); }

  /** 两秒确定性噪声，纸声、浪声、鼓刷都从这里截取。 */
  makeNoise() {
    const { ctx } = this, n = Math.floor(ctx.sampleRate * 2), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let s = 0x5eed;
    for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; d[i] = s / 2147483648; }
    return buf;
  }

  /** 腾位置。返回 false 表示新声音不够要紧，直接不发。 */
  room(rank, at) {
    for (const v of this.voices) if (v.end < this.now - 0.05) this.free(v); // 兜底：结束事件丢失时也不会一直占着
    const busy = [...this.voices].filter(v => v.end > at && !v.dying).sort((a, b) => a.rank - b.rank || a.start - b.start);
    const over = busy.length - MAX_VOICES + 1;
    if (over <= 0) return true;
    if (busy[over - 1].rank > rank) return false;
    for (const v of busy.slice(0, over)) this.stop(v, 0.02);
    return true;
  }

  /**
   * 一路声音：音源 → 可选滤波 → 包络 → 输出。
   * src 为波形名或 'noise'；f 为频率，f2 给出时滑到该频率；band 为滤波 [类型, 频率, Q, 结束频率]。
   */
  voice({ src = 'sine', f = 440, f2 = 0, at = this.now, dur = 0.2, gain = 0.2, attack = 0.005, hold = 0, detune = 0, band = null, out = this.sfx, rank = RANK.sfx, owner = null }) {
    if (!this.on || !this.room(rank, at)) return null;
    const { ctx } = this, end = at + dur, amp = ctx.createGain(), nodes = [amp];
    let osc;
    if (src === 'noise') { osc = ctx.createBufferSource(); osc.buffer = this.noise; osc.loop = true; } else {
      osc = ctx.createOscillator(); osc.type = src; osc.detune.value = detune;
      osc.frequency.setValueAtTime(f, at);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2, end);
    }
    nodes.push(osc);
    let last = osc;
    if (band) {
      const flt = ctx.createBiquadFilter();
      flt.type = band[0]; flt.frequency.setValueAtTime(band[1], at); flt.Q.value = band[2] ?? 0.7;
      if (band[3]) flt.frequency.exponentialRampToValueAtTime(band[3], end);
      last.connect(flt); last = flt; nodes.push(flt);
    }
    last.connect(amp); amp.connect(out);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(gain, at + attack);
    if (hold) amp.gain.setValueAtTime(gain, at + attack + hold);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * 0.008), end); // 落到约 −42 分贝即收，鼓点才有实感
    const v = { osc, amp, nodes, start: at, end: end + 0.02, rank, owner, dying: false };
    if (src === 'noise') osc.start(at, (at * 7.3) % 1.6); else osc.start(at);
    osc.stop(v.end);
    osc.onended = () => this.free(v);
    this.voices.add(v);
    this.peak = Math.max(this.peak, [...this.voices].filter(k => k.end > at && k.start <= at && !k.dying).length);
    return v;
  }

  stop(v, fade = 0.02) {
    if (v.dying) return;
    v.dying = true;
    const t = Math.max(this.now, 0);
    if (v.start > t) { this.free(v); return; }
    try { v.amp.gain.cancelScheduledValues(t); v.amp.gain.setTargetAtTime(0, t, fade / 3); v.osc.stop(t + fade); } catch { this.free(v); }
    v.end = t + fade;
  }
  /** 断开并忘掉这一路的全部节点。 */
  free(v) {
    if (!this.voices.delete(v)) return;
    v.osc.onended = null;
    try { v.osc.stop(); } catch { /* 已经停了 */ }
    for (const n of v.nodes) n.disconnect();
  }
  stopOwner(owner, fade) { for (const v of [...this.voices]) if (v.owner === owner) this.stop(v, fade); }

  get stats() { return { state: this.ctx?.state ?? 'none', voices: this.voices.size, peak: this.peak, failed: this.failed, on: this.on }; }
}
