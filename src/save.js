// 可续存档：单槽、带版本号，写后回读。旧版本逐级迁移再校验。偏好设置独立保存。
import { CARDS, CHARACTERS } from './data/cards.js';
import { RELICS } from './data/relics.js';
import { POTIONS } from './data/potions.js';
import { ENEMIES, movesOf } from './data/enemies.js';
import { CHARTERS } from './data/acts.js';
import { EVENTS, EVENT_LIST } from './data/events.js';
import { SAVE_VERSION } from './core/run.js';
import { STREAMS } from './core/rng.js';
import { nodeById } from './core/map.js';

const RUN_KEY = 'fengji.run';
const PREF_KEY = 'fengji.prefs';
const PHASES = ['charter', 'delivery', 'map', 'combat', 'reward', 'shop', 'event', 'rest', 'interlude', 'over'];

const UPGRADES = {
  /** 第 1 版补齐海图、委托与遭遇字段。原来的海图与战斗照旧，本幕不再补发委托。 */
  1(next) {
    next.charter = null;
    next.enc = { queue: [], last: null, elites: [] };
    next.lastLog = [];
    next.map.fixed = true;
    const met = next.path.filter(p => p.act === next.act).map(p => p.event);
    next.events = EVENT_LIST.filter(e => e.act === next.act && !met.includes(e.id)).map(e => e.id);
    for (const p of next.path) if (p.foe) { p.foes = [p.foe]; delete p.foe; }
    next.stats.charters = [];
    if (next.combat) {
      Object.assign(next.combat.n, { letters: 0 });
      Object.assign(next.combat.t, { dealt: 0, gained: 0 });
      for (const e of next.combat.enemies) Object.assign(e, { phase: 0, pending: false });
    }
  },
  /** 第 2 版只有岚沐，补上芽灯、开花计数与强制续选。 */
  2(next) {
    if (!next.combat) return;
    Object.assign(next.combat, { buds: 0, pending: null });
    next.combat.n.blooms = 0;
    Object.assign(next.combat.t, { poisons: 0, blooms: 0 });
  },
};

/** 从旧版本逐级补齐到当前版本。不改传入的对象。 */
export function migrateRun(run) {
  if (!UPGRADES[run?.v]) return run;
  const next = structuredClone(run);
  while (UPGRADES[next.v]) { UPGRADES[next.v](next); next.v++; }
  return next;
}

/** 返回损坏原因，正常返回 null。 */
export function validateRun(run) {
  try {
    if (run.v !== SAVE_VERSION) return `存档版本 ${run.v} 无法读取`;
    const int = n => Number.isInteger(n) && n >= 0;
    if (!PHASES.includes(run.phase)) return '航程阶段无效';
    if (![run.hp, run.maxHp, run.gold, run.rev, run.nextUid].every(int) || run.hp > run.maxHp) return '数值越界';
    if (!(run.act >= 1 && run.act <= 3) || !STREAMS.every(s => int(run.rng[s]))) return '航线数据无效';
    if (run.at && !nodeById(run.map, run.at)) return '所在节点不存在';
    if (!Object.hasOwn(CHARACTERS, run.char)) return '送信人无效';
    const who = CHARACTERS[run.char], mine = c => CARDS[c.id] && [run.char, 'shared'].includes(CARDS[c.id].pool);
    if (!run.deck.length || !run.deck.every(c => CARDS[c.id])) return '牌组含未知卡牌';
    if (!run.deck.every(c => mine(c) && CARDS[c.id].rarity !== 'temp')) return '牌组混入了别人的牌';
    if (!run.relics.every(r => RELICS[r.id])) return '遗物无效';
    if (!run.potions.every(p => p === null || POTIONS[p])) return '药水无效';
    if (['combat', 'reward', 'shop', 'event', 'rest', 'interlude'].includes(run.phase) && !run[run.phase]) return '节点数据缺失';
    if (!run.map.nodes.length || !Array.isArray(run.enc.queue) || !run.events.every(id => EVENTS[id])) return '航线数据无效';
    if (run.charter && !(CHARTERS[run.charter.kind] && ['open', 'ready', 'done', 'missed'].includes(run.charter.state))) return '委托无效';
    if (run.phase === 'delivery' && !run.charter) return '节点数据缺失';
    if (run.event && !EVENTS[run.event.id]) return '事件无效';
    if (run.combat) {
      const c = run.combat;
      const cards = [...c.hand, ...c.draw, ...c.discard, ...c.exhaust, ...c.limbo, ...(c.envelope ? [c.envelope] : [])];
      if (!cards.every(k => CARDS[k.id])) return '战斗牌区含未知卡牌';
      if (![...cards, ...c.powers].every(mine)) return '战斗牌区混入了别人的牌';
      if (!int(c.color) || !int(c.buds) || c.color > who.colorCap || c.buds > who.budCap || !int(c.energy)) return '数值越界';
      if ((c.phase === 'choice') !== !!c.pending) return '选牌状态无效';
      if (c.pending) {
        const at = uid => cards.some(k => k.uid === uid);
        if (!c.hand.some(k => k.uid === c.pending.action.uid) || !c.pending.hand.length || !c.pending.hand.every(k => at(k.uid) && mine(k))) return '选牌状态无效';
      }
      const ids = [...cards, ...c.powers].map(k => k.uid);
      if (new Set(ids).size !== ids.length) return '同一张牌出现在两个牌区';
      if (!c.enemies.every(e => ENEMIES[e.id] && (!e.phase || ENEMIES[e.id].phase) && movesOf(e)[e.move])) return '敌人数据无效';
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
      const run = migrateRun(data.run), error = validateRun(run);
      return error ? { error } : { run, meta: data.meta || {}, migrated: run !== data.run };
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
