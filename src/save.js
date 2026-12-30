// 最小可续存档：单槽、带版本号，写后回读。偏好设置独立保存。
import { CARDS } from './data/cards.js';
import { RELICS } from './data/relics.js';
import { POTIONS } from './data/potions.js';
import { ENEMIES } from './data/enemies.js';
import { EVENTS } from './data/events.js';
import { SAVE_VERSION } from './core/run.js';
import { STREAMS } from './core/rng.js';
import { nodeById } from './core/map.js';

const RUN_KEY = 'fengji.run';
const PREF_KEY = 'fengji.prefs';
const PHASES = ['map', 'combat', 'reward', 'shop', 'event', 'rest', 'interlude', 'over'];

/** 返回损坏原因，正常返回 null。 */
export function validateRun(run) {
  try {
    if (run.v !== SAVE_VERSION) return `存档版本 ${run.v} 无法读取`;
    const int = n => Number.isInteger(n) && n >= 0;
    if (!PHASES.includes(run.phase)) return '航程阶段无效';
    if (![run.hp, run.maxHp, run.gold, run.rev, run.nextUid].every(int) || run.hp > run.maxHp) return '数值越界';
    if (!(run.act >= 1 && run.act <= 3) || !STREAMS.every(s => int(run.rng[s]))) return '航线数据无效';
    if (run.at && !nodeById(run.map, run.at)) return '所在节点不存在';
    if (!run.deck.length || !run.deck.every(c => CARDS[c.id])) return '牌组含未知卡牌';
    if (!run.relics.every(r => RELICS[r.id])) return '遗物无效';
    if (!run.potions.every(p => p === null || POTIONS[p])) return '药水无效';
    if (['combat', 'reward', 'shop', 'event', 'rest', 'interlude'].includes(run.phase) && !run[run.phase]) return '节点数据缺失';
    if (run.event && !EVENTS[run.event.id]) return '事件无效';
    if (run.combat) {
      const c = run.combat;
      const cards = [...c.hand, ...c.draw, ...c.discard, ...c.exhaust, ...c.limbo, ...(c.envelope ? [c.envelope] : [])];
      if (!cards.every(k => CARDS[k.id])) return '战斗牌区含未知卡牌';
      const ids = [...cards, ...c.powers].map(k => k.uid);
      if (new Set(ids).size !== ids.length) return '同一张牌出现在两个牌区';
      if (!c.enemies.every(e => ENEMIES[e.id] && e.move < ENEMIES[e.id].moves.length)) return '敌人数据无效';
    }
    return null;
  } catch {
    return '存档结构不完整';
  }
}

export class Store {
  constructor(storage) {
    this.storage = storage;
    this.ok = true;
  }

  save(run, meta = {}) {
    try {
      const text = JSON.stringify({ v: SAVE_VERSION, meta, run });
      this.storage.setItem(RUN_KEY, text);
      this.ok = this.storage.getItem(RUN_KEY) === text;
    } catch {
      this.ok = false;
    }
    return this.ok;
  }

  /** { run, meta } | { error } | null（没有存档）。损坏的原文留在原处，直到玩家重新出发。 */
  load() {
    let text;
    try { text = this.storage.getItem(RUN_KEY); } catch { this.ok = false; return null; }
    if (!text) return null;
    try {
      const data = JSON.parse(text);
      const error = validateRun(data.run);
      return error ? { error } : { run: data.run, meta: data.meta || {} };
    } catch {
      return { error: '存档内容无法解析' };
    }
  }

  clear() { try { this.storage.removeItem(RUN_KEY); } catch { this.ok = false; } }

  prefs() {
    try { return { calm: false, helped: false, ...JSON.parse(this.storage.getItem(PREF_KEY) || '{}') }; } catch { return { calm: false, helped: false }; }
  }
  savePrefs(p) { try { this.storage.setItem(PREF_KEY, JSON.stringify(p)); } catch { this.ok = false; } }
}
