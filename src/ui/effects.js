// 战斗里的临时视觉：飘字、飞牌、光带、露滴与碎光。全部经时间线登记，取消时一并移走。
import { $ } from './view.js';
import { MS } from './timeline.js';

const NS = 'http://www.w3.org/2000/svg';
/** 同屏碎屑上限，连击时宁可少画。 */
const CAP = 48;

export class Effects {
  constructor(root) { this.root = root; }
  get stage() { return $('.stage', this.root); }

  /** 立绘中心，相对舞台。 */
  spot(actor, up = 0.5) {
    const s = this.stage.getBoundingClientRect(), r = ($('.fig svg', actor) || actor).getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * (1 - up), w: r.width, h: r.height };
  }

  /** still 用于减少动态：数字停在原处，不飘。 */
  float(tl, actor, text, cls, { still = false, life = MS.float } = {}) {
    if (!actor) return;
    const f = document.createElement('span'), used = actor.querySelectorAll('.float').length;
    f.className = `float ${cls}${still ? ' still' : ''}`;
    f.textContent = text;
    f.style.setProperty('--x', `${[0, -34, 34][used % 3]}px`);
    f.style.setProperty('--y', `${-Math.floor(used / 3) * 26 - (still ? used * 26 : 0)}px`);
    tl.add(f, actor, still ? 0 : life);
    if (still) return;
    const at = (y, s) => `translate(calc(-50% + var(--x)), calc(var(--y) + ${y}px)) scale(${s})`;
    tl.animate(f, [{ opacity: 0, transform: at(12, 0.7) }, { opacity: 1, transform: at(-8, 1.12), offset: 0.16 }, { opacity: 1, transform: at(-20, 1), offset: MS.rise / life }, { opacity: 1, transform: at(-28, 1), offset: 0.75 }, { opacity: 0, transform: at(-52, 1) }], { duration: life, fill: 'forwards' });
  }

  /** 小碎屑：从一点散开。kind 决定形状与颜色，写在样式里。 */
  motes(tl, { x, y }, kind, n, { spread = 60, rise = 0, fall = 0, life = MS.rise } = {}) {
    if (!tl.rate) return;
    const room = Math.min(n, CAP - this.stage.querySelectorAll('.mote').length);
    for (let i = 0; i < room; i++) {
      const m = document.createElement('i'), a = (i / room) * Math.PI * 2 + (i % 2) * 0.5, d = spread * (0.6 + ((i * 37) % 10) / 20);
      m.className = `mote ${kind}`;
      m.style.left = `${x}px`; m.style.top = `${y}px`;
      tl.add(m, this.stage, life);
      tl.animate(m, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d * (rise || fall ? 0.35 : 1) - rise + fall}px)) rotate(${a * 120}deg) scale(1)`, opacity: 0.95, offset: 0.65 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.15}px), calc(-50% + ${Math.sin(a) * d * (rise || fall ? 0.4 : 1.15) - rise * 1.25 + fall * 1.35}px)) rotate(${a * 180}deg) scale(.5)`, opacity: 0 }], { duration: life, fill: 'forwards' });
    }
  }

  ring(tl, { x, y, w }, cls) {
    const r = document.createElement('i'), size = Math.max(70, Math.min(190, w * 1.05));
    r.className = `aura ${cls}`;
    Object.assign(r.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
    tl.add(r, this.stage, 380);
    tl.animate(r, [{ transform: 'translate(-50%,-50%) scale(.55)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.9, offset: 0.35 }, { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 0 }], { duration: 380, fill: 'forwards' });
  }

  /** 从一方划到另一方的弧线，沿路画出再消失。strands 为并排的几股颜色。 */
  arc(tl, a, b, strands, { bend = -0.22, width = 5, duration = MS.strike } = {}) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'arc');
    const len = Math.hypot(b.x - a.x, b.y - a.y), my = (a.y + b.y) / 2 + len * bend, mx = (a.x + b.x) / 2;
    svg.innerHTML = strands.map((c, i) => { const o = (i - (strands.length - 1) / 2) * width; return `<path pathLength="1" d="M${a.x} ${a.y + o}Q${mx} ${my + o * 1.6} ${b.x} ${b.y + o * 0.4}" stroke="${c}" stroke-width="${width}"/>`; }).join('');
    tl.add(svg, this.stage, duration + 200);
    for (const p of svg.children) tl.animate(p, [{ strokeDasharray: '0 1', strokeDashoffset: 0, opacity: 1 }, { strokeDasharray: '1 0', strokeDashoffset: 0, opacity: 1, offset: 0.5 }, { strokeDasharray: '0 1', strokeDashoffset: -1, opacity: 0.4 }], { duration: duration + 180, fill: 'forwards' });
  }

  /** 飞出去的一枚小物件。 */
  toss(tl, a, b, cls, { lift = 40, duration = MS.strike } = {}) {
    const m = document.createElement('i');
    m.className = `pellet ${cls}`;
    m.style.left = `${a.x}px`; m.style.top = `${a.y}px`;
    tl.add(m, this.stage, duration + 20);
    const dx = b.x - a.x, dy = b.y - a.y;
    tl.animate(m, [{ transform: 'translate(-50%,-50%)' }, { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - lift}px)) rotate(180deg)`, offset: 0.5 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(360deg)` }], { duration, easing: 'linear', fill: 'forwards' });
  }

  /** 出手时的附带画面，各自呼应道具：缎带、种子、羽尖、日光…… */
  weapon(tl, kind, from, to, { color = 0 } = {}) {
    const a = this.spot(from, 0.55), b = this.spot(to, 0.5);
    switch (kind) {
      case 'ribbon': { const hues = ['#d95051', '#f2913d', '#f4bc58', '#5cae72', '#4a94d0', '#5a62c4', '#9a80dc', '#e58f8a']; this.arc(tl, a, b, hues.slice(0, 3 + Math.min(5, color)), { width: 4 }); break; }
      case 'seed': this.toss(tl, a, b, 'seed'); tl.after(MS.strike, () => this.motes(tl, b, 'leaf', 7, { spread: 54 })); break;
      case 'pip': this.toss(tl, a, b, 'pip'); break;
      case 'beam': this.arc(tl, a, b, ['#fff3b8', '#f4bc58', '#fff3b8'], { bend: 0, width: 6, duration: 100 }); break;
      case 'thread': this.arc(tl, a, b, ['#ffe19a', '#fff8e7'], { bend: 0.1, width: 3 }); break;
      case 'gust': this.arc(tl, a, b, ['#e9f8ff', '#a8e6df', '#e9f8ff'], { bend: -0.1, width: 7 }); break;
      case 'puff': this.motes(tl, a, 'cloud', 7, { spread: 50 }); break;
      case 'page': this.toss(tl, a, b, 'page', { lift: 60 }); break;
      case 'dust': case 'petal': this.motes(tl, a, kind, 10, { spread: 80 }); break;
      default: break;
    }
  }

  /** 命中：只在受击处散出一小圈，不闪全屏。 */
  impact(tl, actor, { lost, absorbed, broke, direct, source }) {
    const at = this.spot(actor, 0.5);
    if (direct) { this.motes(tl, this.spot(actor, 0.75), source === '中毒' ? 'dew' : 'spark', 7, { spread: 34, fall: 46 }); return; }
    if (broke) this.motes(tl, at, 'shard', 12, { spread: 78 });
    else if (absorbed && !lost) this.ring(tl, at, 'guard');
    if (lost) this.motes(tl, at, 'star', lost > 11 ? 9 : 6, { spread: 48 });
  }

  /** 把一张牌的替身放到页面上，独立于手牌布局。 */
  ghost(tl, card, life) {
    const r = card.getBoundingClientRect(), g = card.cloneNode(true);
    g.className = `${card.className.replace(/\b(picked|deal|dim)\b/g, '')} ghost`;
    for (const k of ['data-do', 'data-uid', 'id']) g.removeAttribute(k);
    g.setAttribute('aria-hidden', 'true'); g.tabIndex = -1;
    const w = card.offsetWidth, h = card.offsetHeight;
    Object.assign(g.style, { left: `${r.left + r.width / 2 - w / 2}px`, top: `${r.top + r.height / 2 - h / 2}px`, width: `${w}px`, height: `${h}px` });
    tl.add(g, document.body, life);
    return g;
  }
  delta(g, to, up = 0.5) { const a = g.getBoundingClientRect(), b = to.getBoundingClientRect(); return `${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height * up - a.top - a.height / 2}px`; }
}
