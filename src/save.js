// 可续存档：甲乙两槽轮流写，另有一枚指针说明哪一槽有效。偏好设置独立保存。
// 写入：先写闲着的那一槽，回读、解析、整份校验都通过，才切换指针。中途失败，上一份原样可用。
// 读取：先读指针所指的一槽，读不出来再试同一航程的另一槽。已结算、被覆盖、被清除的航程不参与恢复。
// 多标签页：写入前核对指针是否仍是本页最后见到的那一枚，不是就拒写；另由 Helm 保证同一时刻只有一页掌舵。
import { EVENT_LIST } from './data/events.js';
import { ENEMIES } from './data/enemies.js';
import { foeHp } from './data/diffs.js';
import { act, RULES_VERSION, SAVE_VERSION } from './core/run.js';
import { validateRun } from './validate.js';

const SLOTS = ['a', 'b'];
const slotKey = s => `fengji.slot.${s}`;
const PTR_KEY = 'fengji.helm';
/** 第 5 轮以前只有这一个键。读到就迁移，第一次写成功后移走。 */
const OLD_KEY = 'fengji.run';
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
    for (const e of c.enemies) e.diff = 'fair';
    const again = act(next, action);
    Object.assign(next, { combat: again.run.combat });
  },
  /** 第 4 版以前只有顺风。难度改为同时记在每只敌人身上。 */
  4(next) {
    next.diff = 'fair';
    for (const e of next.combat?.enemies || []) e.diff = 'fair';
  },
  /** 第 5 版以前敌人生命较低。打到一半的战斗按剩余比例换算，伤势不变。 */
  5(next) {
    for (const e of next.combat?.enemies || []) {
      const full = foeHp(ENEMIES[e.id].hp, e.diff);
      e.hp = Math.ceil((e.hp * full) / e.maxHp);
      e.maxHp = full;
    }
  },
};

/** 从旧版本逐级补齐到当前版本。不改传入的对象。 */
export function migrateRun(run) {
  if (!Object.hasOwn(UPGRADES, run?.v)) return run;
  const next = structuredClone(run);
  while (Object.hasOwn(UPGRADES, next.v)) { UPGRADES[next.v](next); next.v++; }
  return next;
}

export { validateRun };

const parse = text => { try { return JSON.parse(text); } catch { return null; } };
const count = n => Number.isInteger(n) && n >= 0;

/** 指针：有效槽、航程编号、递增序号、是否已结算、是谁写的。cleared 表示玩家主动清了档。 */
function readPtr(text) {
  const p = text ? parse(text) : null;
  if (!p || typeof p !== 'object' || !count(p.seq)) return null;
  if (p.cleared === true) return { cleared: true, seq: p.seq };
  return SLOTS.includes(p.slot) && typeof p.runId === 'string' ? p : null;
}

/** 解析并校验一份存档原文。返回 { run, meta, seq, migrated } 或 { error }。 */
function open(text) {
  if (!text) return { error: '存档内容缺失' };
  const data = parse(text);
  if (!data) return { error: '存档内容无法解析' };
  let run, error;
  try { run = migrateRun(data.run); error = validateRun(run); } catch { error = '旧版存档无法补齐'; }
  if (error) return { error };
  const ms = Number(data.meta?.ms), at = Number(data.at);
  return { run, meta: { ms: ms > 0 ? ms : 0 }, seq: count(data.seq) ? data.seq : 0, at: at > 0 ? at : 0, migrated: run !== data.run };
}

/** motion 为 auto 时跟随系统。旧版只有 calm 一个开关，读到时换算过来。seen 是已经看过的引导。 */
export function cleanPrefs(p) {
  const old = p && typeof p === 'object' ? p : {}, part = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
  return {
    helped: old.helped === true, muted: old.muted === true,
    seen: Array.isArray(old.seen) ? [...new Set(old.seen.filter(s => typeof s === 'string' && s.length < 20))].slice(0, 30) : [],
    motion: ['auto', 'std', 'fast', 'calm'].includes(old.motion) ? old.motion : old.calm === true ? 'calm' : 'auto',
    volume: part(old.volume, 0.8), music: part(old.music, 0.6), sfx: part(old.sfx, 0.8),
  };
}

export class Store {
  constructor(storage) {
    this.storage = storage;
    this.ok = true;
    this.why = ''; // 上一次写入失败的原因
    this.mine = null;
    this.at = null; // 本页读到或写成功的那份放在哪一槽，下一次写另一槽
    this.base = null; // 本页面最后一次读入或写成功时的指针原文
    this.me = Math.random().toString(36).slice(2, 10);
  }

  get(key) { return this.storage.getItem(key); }
  /** 当前存档的凭据：有指针就是指针，只有旧键时是旧存档原文。 */
  raw() { try { return this.get(PTR_KEY) || this.get(OLD_KEY); } catch { this.ok = false; return this.base; } }

  /**
   * 存档是否已被别的页面改过。返回 null，或 { kind, run }：
   * cleared 已清除，other 换成了另一段航程，over 这段航程已经结算，newer 同一段航程有了别的进度。
   */
  conflict(run = this.mine) {
    const text = this.raw();
    if (text === this.base) return null;
    if (!text) return { kind: 'cleared', run: null };
    const ptr = readPtr(text);
    if (ptr?.cleared) return { kind: 'cleared', run: null };
    const now = this.load();
    const id = ptr?.runId ?? now?.run?.runId, over = ptr?.done ?? !!now?.run?.result;
    return { kind: id !== run?.runId ? 'other' : over ? 'over' : 'newer', run: now?.run ?? null };
  }

  /** 以读到的内容为准继续。之后只有它未被别人改动时才允许写入。 */
  adopt(loaded) { this.base = loaded ? loaded.stamp : this.raw(); this.mine = loaded?.run ?? null; this.at = loaded?.slot ?? null; }

  /**
   * 写入闲置的一槽，回读校验后切换指针。被别的页面抢先时返回 false，this.blocked 说明原因，原内容不动。
   * 写不进去时返回 false，this.why 说明原因，上一份存档仍然有效。
   */
  save(run, meta = {}) {
    this.blocked = this.conflict(run);
    if (this.blocked) return false;
    this.ok = false;
    try {
      const ptr = readPtr(this.get(PTR_KEY)), slot = (this.at ?? ptr?.slot) === 'a' ? 'b' : 'a', other = slot === 'a' ? 'b' : 'a';
      const seq = Math.max(ptr?.seq ?? 0, ...SLOTS.map(s => { const n = parse(this.get(slotKey(s)))?.seq; return count(n) ? n : 0; })) + 1;
      const done = !!run.result;
      const text = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, runId: run.runId, seq, rev: run.rev, done, at: Date.now(), meta, run });
      this.storage.setItem(slotKey(slot), text);
      const back = this.get(slotKey(slot)), read = back === text ? open(back) : { error: '回读与写入不一致' };
      if (read.error) { this.why = read.error; return false; }
      const stamp = JSON.stringify({ slot, runId: run.runId, seq, done, by: this.me });
      this.storage.setItem(PTR_KEY, stamp);
      if (this.get(PTR_KEY) !== stamp) { this.why = '回读与写入不一致'; return false; }
      this.ok = true; this.why = ''; this.base = stamp; this.mine = run; this.at = slot;
      // 新航程或结局写稳之后，另一槽里那份不该再被恢复；旧键也到此为止。清不掉也不影响，读取时还会按指针排除。
      try {
        if (done || parse(this.get(slotKey(other)))?.runId !== run.runId) this.storage.removeItem(slotKey(other));
        this.storage.removeItem(OLD_KEY);
      } catch { /* 留着也读不到 */ }
    } catch {
      this.why = '浏览器不允许写入，或空间已满';
    }
    return this.ok;
  }

  /**
   * { run, meta, stamp, slot, migrated, recovered, texts } | { error, texts, stamp } | null（没有存档）。
   * recovered 为主存档读不出来的原因，此时给出的是同一航程的上一份。损坏的原文留在原处。
   */
  load() {
    let stamp, old, slots;
    try { stamp = this.get(PTR_KEY); old = this.get(OLD_KEY); slots = SLOTS.map(s => this.get(slotKey(s))); } catch { this.ok = false; return null; }
    const ptr = readPtr(stamp), kept = slots.filter(Boolean);
    if (ptr?.cleared) return null;
    if (!ptr && !kept.length) {
      if (!old) return stamp ? { error: '有效标记读不出来，存档内容缺失', texts: [stamp], stamp } : null;
      const s = open(old);
      return s.error ? { error: s.error, texts: [old], stamp: stamp || old } : { ...s, stamp: stamp || old };
    }
    const saves = slots.map(open), from = ptr?.done ? '这一程已经结算，但明信片' : '主存档';
    if (ptr) {
      const i = SLOTS.indexOf(ptr.slot), main = saves[i], spare = saves[1 - i];
      if (!main.error && main.run.runId === ptr.runId && !!main.run.result === !!ptr.done) return { ...main, stamp, slot: ptr.slot };
      const why = main.error || '存档与航程编号对不上';
      // 结算过的航程不能退回战前，备用槽只在同一段未结算的航程里顶上。
      if (!ptr.done && !spare.error && spare.run.runId === ptr.runId && !spare.run.result) return { ...spare, stamp, slot: SLOTS[1 - i], recovered: why, texts: [slots[i]].filter(Boolean) };
      return { error: ptr.done ? `${from}读不出来（${why}）` : why, texts: kept, stamp };
    }
    // 指针坏了：以序号最大的一槽为准。它也坏时改用另一槽，但明确属于另一段航程或已经结算的不用。
    const ids = slots.map(t => { const d = parse(t); return { seq: count(d?.seq) ? d.seq : -1, id: d?.runId ?? d?.run?.runId, done: !!(d?.done || d?.run?.result) }; });
    const order = [0, 1].filter(i => slots[i]).sort((a, b) => ids[b].seq - ids[a].seq), [top, next] = order;
    if (!saves[top].error) return { ...saves[top], stamp, slot: SLOTS[top], recovered: '有效标记读不出来', texts: [] };
    if (next !== undefined && !saves[next].error && ids[top].id === saves[next].run.runId && !ids[top].done && !saves[next].run.result) return { ...saves[next], stamp, slot: SLOTS[next], recovered: saves[top].error, texts: [slots[top]] };
    return { error: saves[top].error, texts: kept, stamp };
  }

  /** 重新出发前把读不出来的原文另存一份。 */
  keepBroken(texts) { try { this.storage.setItem(BROKEN_KEY, JSON.stringify([texts].flat())); return true; } catch { return false; /* 空间不足时只能放弃备份 */ } }

  /** 主动清档。留下一枚清除标记，免得别的页面或残留的一槽让旧航程复活。 */
  clear() {
    try {
      const seq = (readPtr(this.get(PTR_KEY))?.seq ?? 0) + 1, stamp = JSON.stringify({ cleared: true, seq });
      this.storage.setItem(PTR_KEY, stamp);
      for (const k of [...SLOTS.map(slotKey), OLD_KEY]) this.storage.removeItem(k);
      this.base = stamp; this.mine = null; this.at = null;
      return true;
    } catch { this.ok = false; return false; }
  }

  prefs() { try { return cleanPrefs(JSON.parse(this.get(PREF_KEY) || '{}')); } catch { return cleanPrefs({}); } }
  savePrefs(p) { try { this.storage.setItem(PREF_KEY, JSON.stringify(p)); return true; } catch { return false; } }
}

/**
 * 掌舵权：同一浏览器里只有最后接手的那一页能推进航程。用网页锁实现，后来者直接接管，先前那页立刻得知。
 * 不支持网页锁的环境退回到只靠写入前核对。
 */
export class Helm {
  constructor(locks, onLost) { Object.assign(this, { locks, onLost, lost: false, turn: 0, free: null }); }
  take() {
    this.release();
    this.lost = false;
    if (!this.locks) return;
    const turn = ++this.turn;
    this.locks.request('fengji.helm', { steal: true }, () => new Promise(ok => { if (turn === this.turn) this.free = ok; else ok(); }))
      .catch(() => { if (turn === this.turn) { this.free = null; this.lost = true; this.onLost(); } });
  }
  release() { this.turn++; this.free?.(); this.free = null; this.lost = false; }
}
