// 统一输入：鼠标、单指与键盘最后都落到同一组界面动作。这里不碰规则，只决定“这算不算一次操作”。
// 点按走浏览器的 click，触摸合成的那一次也是它，所以不会重复；拖拽与长按成立后，会吞掉随后的 click。
import { $, $$ } from './view.js';

export const HOLD = 350, SLIP = 10, DRAG = 8;
/** 重画前后是不是同一个按钮：全部 data- 属性都相同。 */
const sameKey = (a, b) => JSON.stringify({ ...a.dataset }) === JSON.stringify({ ...b.dataset });
const FOCUSABLE = 'button:not(:disabled), input, summary, [tabindex="0"]';
const seen = el => el.offsetWidth > 0 && getComputedStyle(el).visibility !== 'hidden';

export class Input {
  /**
   * act 收 { tap, lift, drop, hold, tip, untip, cancel }，combat 与 sheet 用来判断当前场景。
   */
  constructor({ root, sheet, combat, act }) {
    Object.assign(this, { root, sheet, combat, act });
    this.press = null; // 正在按住的那一次
    this.swallow = 0; // 到此刻为止的 click 不算数
    this.kind = 'mouse';
    this.lastTap = null;
    this.meant = null; // 触屏刚松开的那张手牌
    const on = (t, k, f, o) => t.addEventListener(k, f, o);
    on(document, 'pointerdown', e => this.down(e), true);
    on(document, 'pointermove', e => this.move(e), true);
    on(document, 'pointerup', e => this.up(e), true);
    on(document, 'pointercancel', () => this.drop(), true);
    on(document, 'click', e => this.click(e), true);
    on(document, 'keydown', e => this.key(e));
    on(document, 'contextmenu', e => this.menu(e));
    on(document, 'pointerover', e => this.over(e));
    on(document, 'dragstart', e => e.preventDefault());
    on(window, 'blur', () => this.drop());
    on(window, 'resize', () => this.drop());
    on(window, 'orientationchange', () => this.drop());
  }

  get fighting() { return !!this.combat.run?.combat && !this.sheet.open && !!$('.combat', this.root); }

  /* ---------- 指针 ---------- */

  down(e) {
    this.kind = e.pointerType || 'mouse';
    this.act.untip();
    this.drop(); // 第二根手指按下时，前一次作废
    if (!e.isPrimary || e.button > 0) return;
    const el = e.target.closest?.('.hand .card, .foe, .card, .hero, .relic, .slot'), p = this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, el, touch: e.pointerType !== 'mouse' };
    if (!p.touch) p.btn = e.target.closest?.('[data-do]');
    if (!el) return;
    if (p.touch) p.timer = setTimeout(() => { if (this.press !== p) return; p.held = true; this.swallow = performance.now() + 700; this.act.hold(el); }, HOLD);
    p.card = !p.touch && this.fighting && el.matches('.hand .card') ? el : null;
  }

  move(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (p.timer && far > SLIP) { clearTimeout(p.timer); p.timer = null; }
    if (p.card && !p.drag && far > DRAG && !this.combat.playing?.blocking) this.lift(p);
    if (p.drag) this.carry(p, e);
  }

  up(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    if (p.held) this.swallow = performance.now() + 350; // 长按已经打开详情，松手那一下不再算点按
    if (p.drag) {
      this.swallow = performance.now() + 80;
      const zone = this.zone(e);
      this.drop(true);
      this.act.drop(p.uid, zone);
      return;
    }
    this.drop();
    // 手牌会在回放中挪位，按下和松开可能落在不同的牌上，浏览器便不发 click。以按下的那张为准。
    if (p.card?.isConnected && this.fighting && !this.combat.playing?.blocking) {
      this.swallow = performance.now() + 80;
      setTimeout(() => { this.swallow = 0; });
      this.act.tap(p.card);
      return;
    }
    // 触屏的 click 由浏览器随后补发，落点按松手后的画面算。先记下手指按住的是哪张牌，由 click 认领。
    if (p.touch && !p.held && p.el?.matches('.hand .card') && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= SLIP) this.meant = { el: p.el, t: performance.now() };
    // 按住按钮时画面正好重画，原按钮被换掉，浏览器同样不发 click。松手处若还是同一个按钮，就补上这一下。
    if (p.btn && !p.btn.isConnected && !this.combat.playing?.blocking) {
      const now = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-do]');
      if (now && !now.disabled && sameKey(now, p.btn)) this.act.tap(now);
    }
  }

  /** 收起长按计时与拖拽替身。拖拽中途取消不会出牌。 */
  drop(landed = false) {
    const p = this.press;
    if (!p) return;
    this.press = null;
    clearTimeout(p.timer);
    if (!p.drag) return;
    p.drag.remove();
    p.card.classList.remove('lifted');
    this.root.classList.remove('dragging');
    for (const el of $$('.over', this.root)) el.classList.remove('over');
    if (!landed) this.act.cancel();
  }

  /* ---------- 拖拽（只给鼠标，触屏不需要） ---------- */

  lift(p) {
    p.uid = Number(p.card.dataset.uid);
    if (!this.act.lift(p.uid)) { p.card = null; return; }
    const r = p.card.getBoundingClientRect(), g = p.drag = p.card.cloneNode(true);
    g.className = `${p.card.className.replace('picked', '')} ghost carried`;
    for (const k of ['data-do', 'data-uid']) g.removeAttribute(k);
    g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { width: `${p.card.offsetWidth}px`, height: `${p.card.offsetHeight}px`, left: `${p.x - p.card.offsetWidth / 2}px`, top: `${Math.min(p.y - 60, r.top)}px` });
    document.body.append(g);
    p.card.classList.add('lifted');
    this.root.classList.add('dragging');
  }
  carry(p, e) {
    const w = p.drag.offsetWidth, h = p.drag.offsetHeight;
    p.drag.style.left = `${e.clientX - w / 2}px`; p.drag.style.top = `${e.clientY - h * 1.02}px`; // 牌面留在指针上方，不挡住目标
    const z = this.zone(e);
    for (const el of $$('.over', this.root)) if (el !== z?.el) el.classList.remove('over');
    z?.el.classList.add('over');
    if (z?.uid) this.combat.aim(z.uid);
  }
  /** 松手处算什么：某个敌人、施放区（舞台其余地方）、信封，或哪儿也不是。 */
  zone(e) {
    const at = document.elementFromPoint(e.clientX, e.clientY);
    const foe = at?.closest('.foe:not(.gone)'), box = at?.closest('.mailbox'), stage = at?.closest('.stage');
    return foe ? { kind: 'foe', uid: Number(foe.dataset.who), el: foe } : box ? { kind: 'mail', el: box } : stage ? { kind: 'stage', el: stage } : null;
  }

  /* ---------- 点按与右键 ---------- */

  click(e) {
    const { combat, sheet, meant } = this;
    this.meant = null;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.detail && performance.now() < this.swallow) { stop(); this.swallow = 0; return; }
    if (combat.playing?.blocking && !sheet.open) { stop(); combat.skip(); return; }
    const held = e.detail && meant?.el.isConnected && this.fighting && performance.now() - meant.t < 400 ? meant.el : null;
    const el = held || e.target.closest('[data-do]');
    if (!el) return;
    // 双击的第二下常常落在刚换出来的新按钮上。同一点、四分之一秒内、画面已换，就不算。
    const now = performance.now(), tap = this.lastTap;
    if (e.detail && tap?.changed && now - tap.t < 250 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6) { stop(); return; }
    this.lastTap = { t: now, x: e.clientX, y: e.clientY, changed: false };
    this.act.tap(el);
  }
  /** 画面整页换过之后调用。 */
  turned() { if (this.lastTap) this.lastTap.changed = true; }

  menu(e) {
    if (this.sheet.open || !this.combat.run?.combat) { if (this.kind !== 'mouse') e.preventDefault(); return; }
    if (this.kind !== 'mouse') { e.preventDefault(); return; } // 触屏长按自带的菜单
    if (this.press?.drag || this.combat.sel) { e.preventDefault(); this.drop(); this.act.cancel(); }
  }

  over(e) {
    if (e.pointerType !== 'mouse' || this.press?.drag) return;
    const el = e.target.closest?.('[data-do="card"], .chip, .relic, .slot:not(.empty), .colors, .intent');
    if (el) this.act.tip(el); else this.act.untip();
    const foe = Number(e.target.closest?.('.foe')?.dataset.who);
    if (foe && this.fighting && this.combat.sel) this.combat.aim(foe);
  }

  /* ---------- 键盘 ---------- */

  key(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const { combat, sheet } = this, typing = e.target.matches?.('input');
    this.kind = 'key';
    this.act.untip();
    if (combat.playing?.blocking && !sheet.open && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); if (!e.repeat) combat.skip(); return; }
    if (e.repeat && ['Enter', ' '].includes(e.key)) { e.preventDefault(); return; } // 按住不放只算一次
    if (e.key === 'Escape') { if (!sheet.open) { this.drop(); if (this.fighting) this.act.cancel(); } return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      if (typing) return; // 输入框和音量滑块自己处理方向键
      e.preventDefault();
      if (this.fighting) this.steer(dir); else this.wander(dir);
      return;
    }
    if (typing || !this.fighting || e.repeat) return;
    if (/^[0-9]$/.test(e.key)) { const el = $$('.hand .card', this.root)[(Number(e.key) + 9) % 10]; if (el) { el.focus({ preventScroll: true }); this.act.tap(el); } } else if (e.key === 'e' || e.key === 'E') this.press1('.end');
    else if (e.key === 'm' || e.key === 'M') this.press1('.mailbox');
  }
  press1(sel) { const el = $(sel, this.root); if (el && !el.disabled) this.act.tap(el); }

  /** 战斗里：左右在手牌或敌人之间移动，上下在敌人、说明栏、手牌、两侧按钮之间移动。 */
  steer([dx, dy]) {
    const { root } = this, at = document.activeElement, foes = $$('.foe:not(.gone) .fig', root), cards = $$('.hand .card', root);
    const go = el => el?.focus({ preventScroll: false });
    const picked = $('.hand .card.picked', root) || cards[Math.floor(cards.length / 2)];
    const aimed = foes.find(f => Number(f.dataset.uid) === this.combat.target()) || foes[0];
    const onFoe = foes.indexOf(at), onCard = cards.indexOf(at);
    if (onFoe >= 0) {
      if (dx) { const el = foes[(onFoe + dx + foes.length) % foes.length]; go(el); this.combat.aim(Number(el.dataset.uid)); } else if (dy > 0) go($('.strip [data-do="confirm"]:not(:disabled)', root) || picked || $('.end', root)); else this.wander([dx, dy]);
    } else if (onCard >= 0) {
      if (dx) { const el = cards[onCard + dx]; if (el) go(el); else go(dx > 0 ? $('.end', root) : $('.mailbox', root)); } else if (dy < 0) { if (this.combat.sel && !this.combat.selNeedsTarget()) go($('.strip [data-do="confirm"]:not(:disabled)', root) || $('.strip button:not(:disabled)', root)); else go(aimed); }
    } else if (at?.closest?.('.combat')) this.wander([dx, dy], picked);
    else go(picked || $('.end', root));
  }

  /** 其余界面：朝按下的方向找最近的控件。 */
  wander([dx, dy], fallback = null) {
    const box = this.sheet.open ? this.sheet : this.root, all = $$(FOCUSABLE, box).filter(seen), at = all.includes(document.activeElement) ? document.activeElement : null;
    if (!at) { (fallback || this.first(box))?.focus(); return; }
    const a = at.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, score = Infinity;
    for (const el of all) {
      if (el === at || el.contains(at)) continue;
      const b = el.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay;
      const along = dx ? x * dx : y * dy, side = Math.abs(dx ? y : x), overlap = dx ? b.top < a.bottom && b.bottom > a.top : b.left < a.right && b.right > a.left;
      if (along < 4) continue;
      const s = along + side * (overlap ? 0.4 : 2.2);
      if (s < score) { score = s; best = el; }
    }
    best?.focus();
  }
  /** 一页打开时最该先落在哪里：已选的、主按钮、第一个选项。 */
  first(box) {
    const pick = ['.node.can', '.content .card:not(.off)', '.pick:not(:disabled)', '.option:not(:disabled)', '.letter', '.btn.gold:not(:disabled)', '.content button:not(:disabled)', '.btn:not(:disabled)', 'button:not(:disabled)'];
    for (const q of pick) { const el = $$(q, box).find(k => k.matches('button') && seen(k)); if (el) return el; }
    return null;
  }
}
