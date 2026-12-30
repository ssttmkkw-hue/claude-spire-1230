// 表现时间线。规则早已提交，这里只管“什么时候画”。每次动作一条，随时可以整条取消：
// 定时、动画、临时节点都登记在册，取消时一并回收，等待中的步骤得到 false 后自行退出。
export const MS = {
  gap: 45, deal: 180, focus: 110, fold: 180, post: 160, unfold: 240, cast: 140,
  prep: 90, strike: 120, back: 160, combo: 100, recoil: 100, rise: 350, float: 900,
  node: 280, act: 750, phase: 900, fall: 320, beat: 110,
};
/** 三种表现模式。快速只缩短时长，减少动态不做位移，改用数字和文字交代结果。 */
export const MOTIONS = { std: { name: '标准', rate: 1 }, fast: { name: '快速', rate: 0.42 }, calm: { name: '减少动态', rate: 0 } };

export class Timeline {
  constructor(rate = 1) {
    this.rate = rate;
    this.live = true;
    this.timers = new Map(); // 定时编号 → 取消时要执行的收尾
    this.moves = new Map(); // 动画 → 收尾
    this.nodes = new Set();
  }

  get size() { return this.timers.size + this.moves.size + this.nodes.size; }

  /** 等待一段时间。时间线被取消时立刻得到 false。 */
  wait(ms) {
    if (!this.live) return Promise.resolve(false);
    return new Promise(ok => {
      const id = setTimeout(() => { this.timers.delete(id); ok(this.live); }, ms * this.rate);
      this.timers.set(id, () => ok(false));
    });
  }

  after(ms, fn, onCancel = null) {
    if (!this.live) return;
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms * this.rate);
    this.timers.set(id, onCancel);
  }

  /** 播放一段动画。done 在播完或取消时各保证执行一次。 */
  animate(el, frames, { duration = 200, delay = 0, easing = 'ease-out', fill = 'none', done = null } = {}) {
    if (!this.live || !el?.animate || !this.rate) { done?.(); return null; }
    const a = el.animate(frames, { duration: duration * this.rate, delay: delay * this.rate, easing, fill });
    this.moves.set(a, done);
    const over = () => { if (this.moves.delete(a)) { done?.(); if (fill === 'none') a.cancel(); } };
    a.onfinish = over;
    a.oncancel = over;
    return a;
  }

  /** 放一个临时节点，到时自动移走。 */
  add(node, parent, life) {
    if (!this.live) return node;
    parent.append(node);
    this.nodes.add(node);
    if (life) this.after(life, () => this.drop(node));
    return node;
  }
  drop(node) { this.nodes.delete(node); node.remove(); }

  cancel() {
    if (!this.live) return;
    this.live = false;
    for (const [id, fn] of this.timers) { clearTimeout(id); fn?.(); }
    this.timers.clear();
    for (const [a, done] of [...this.moves]) { this.moves.delete(a); a.onfinish = a.oncancel = null; a.cancel(); done?.(); }
    for (const n of this.nodes) n.remove();
    this.nodes.clear();
  }
}
