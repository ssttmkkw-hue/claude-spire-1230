// 对外只有这一个入口：解锁、换场景、放音效、调音量。界面不直接碰节点。
import { Engine } from './engine.js';
import { Music } from './music.js';
import { Sfx } from './sfx.js';

export class Audio {
  constructor(make) { this.engine = new Engine(make); this.music = new Music(this.engine); this.effects = new Sfx(this.engine); }
  /** prefs：{ muted, volume, music, sfx }，音量都是 0 到 1。 */
  apply(p) { this.engine.setLevels({ master: p.volume, music: p.music, sfx: p.sfx }); this.engine.setMuted(p.muted); this.music.sync(); }
  unlock() { if (this.engine.unlock()) this.music.sync(); }
  hide(v) { this.engine.setHidden(v); this.music.sync(); }
  scene(name, o) { this.music.scene(name, o); }
  sfx(name, o) { try { return this.effects.play(name, o); } catch { return false; } }
  get stats() { return { ...this.engine.stats, deck: this.music.deck?.key ?? null, high: !!this.music.deck?.high, decks: (this.music.deck ? 1 : 0) + (this.music.leaving ? 1 : 0), timer: !!this.music.timer, played: { ...this.effects.played } }; }
}
