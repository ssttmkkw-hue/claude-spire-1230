// 可续存档：单槽、带版本号，写后回读。旧版本逐级迁移再校验。偏好设置独立保存。
// 写入前先核对原有内容，已被别的页面改过就拒写，避免旧页面盖掉新进度。
import { EVENT_LIST } from './data/events.js';
import { act, SAVE_VERSION } from './core/run.js';
import { validateRun } from './validate.js';

const RUN_KEY = 'fengji.run';
const BROKEN_KEY = 'fengji.broken';
const PREF_KEY = 'fengji.prefs';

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
  /** 第 3 版把净生命变化记成了失血，也没有按牌记收信。强制续选改存完整的选牌快照。 */
  3(next) {
    next.stats.received = {};
    for (const p of next.path) if ('lost' in p) { p.net = -p.lost; delete p.lost; }
    if (next.phase === 'over') for (const k of ['combat', 'reward', 'shop', 'event', 'rest', 'interlude']) next[k] = null;
    const c = next.combat;
    if (!c) return;
    Object.assign(c.n, { taken: Math.max(0, (next.path.at(-1).hp ?? next.hp) - next.hp), healed: 0 });
    if (!c.pending) return;
    const { action } = c.pending;
    c.pending = null;
    c.phase = 'player';
    const again = act(next, action);
    Object.assign(next, { combat: again.run.combat });
  },
};

/** 从旧版本逐级补齐到当前版本。不改传入的对象。 */
export function migrateRun(run) {
  if (!UPGRADES[run?.v]) return run;
  const next = structuredClone(run);
  while (UPGRADES[next.v]) { UPGRADES[next.v](next); next.v++; }
  return next;
}

export { validateRun };

const read = text => { try { return JSON.parse(text)?.run ?? null; } catch { return null; } };

/** motion 为 auto 时跟随系统。旧版只有 calm 一个开关，读到时换算过来。 */
export function cleanPrefs(p) {
  const old = p && typeof p === 'object' ? p : {}, part = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
  return {
    helped: old.helped === true, muted: old.muted === true,
    motion: ['auto', 'std', 'fast', 'calm'].includes(old.motion) ? old.motion : old.calm === true ? 'calm' : 'auto',
    volume: part(old.volume, 0.8), music: part(old.music, 0.6), sfx: part(old.sfx, 0.8),
  };
}

export class Store {
  constructor(storage) {
    this.storage = storage;
    this.ok = true;
    this.base = null; // 本页面最后一次读入或写成功的存档原文
  }

  raw() { try { return this.storage.getItem(RUN_KEY); } catch { this.ok = false; return this.base; } }

  /**
   * 存档是否已被别的页面改过。返回 null，或 { kind, run }：
   * cleared 已清除，other 换成了另一段航程，over 这段航程已经结算，newer 同一段航程有了别的进度。
   */
  conflict(run = read(this.base)) {
    const text = this.raw();
    if (text === this.base) return null;
    if (!text) return { kind: 'cleared', run: null };
    const now = read(text);
    return { kind: now?.runId !== run?.runId ? 'other' : now?.result ? 'over' : 'newer', run: now };
  }

  /** 以读到的内容为准继续。之后只有它未被别人改动时才允许写入。 */
  adopt(loaded) { this.base = loaded?.text ?? null; }

  /** 写入并回读。被别的页面抢先时返回 false，且 this.blocked 说明原因，原内容保持不动。 */
  save(run, meta = {}) {
    this.blocked = this.conflict(run);
    if (this.blocked) return false;
    try {
      const text = JSON.stringify({ v: SAVE_VERSION, meta, run });
      this.storage.setItem(RUN_KEY, text);
      this.ok = this.storage.getItem(RUN_KEY) === text;
      if (this.ok) this.base = text;
    } catch {
      this.ok = false;
    }
    return this.ok;
  }

  /** { run, meta, text } | { error, text } | null（没有存档）。损坏的原文留在原处，直到玩家重新出发。 */
  load() {
    let text;
    try { text = this.storage.getItem(RUN_KEY); } catch { this.ok = false; return null; }
    if (!text) return null;
    try {
      const data = JSON.parse(text);
      const run = migrateRun(data.run), error = validateRun(run), ms = Number(data.meta?.ms);
      return error ? { error, text } : { run, meta: { ms: ms > 0 ? ms : 0 }, migrated: run !== data.run, text };
    } catch {
      return { error: '存档内容无法解析', text };
    }
  }

  /** 重新出发前把读不出来的原文另存一份。 */
  keepBroken(text) { try { this.storage.setItem(BROKEN_KEY, text); } catch { /* 空间不足时只能放弃备份 */ } }

  clear() { try { this.storage.removeItem(RUN_KEY); this.base = null; } catch { this.ok = false; } }

  prefs() { try { return cleanPrefs(JSON.parse(this.storage.getItem(PREF_KEY) || '{}')); } catch { return cleanPrefs({}); } }
  savePrefs(p) { try { this.storage.setItem(PREF_KEY, JSON.stringify(p)); } catch { this.ok = false; } }
}
