// 版面检查。所有判断都看浏览器里的真实结果：点到哪个元素由 elementFromPoint 决定，不看外框尺寸。
import assert from 'node:assert/strict';

const PROBE = `(() => {
  const out = [], W = innerWidth, H = innerHeight, box = document.querySelector('dialog[open]') || document.querySelector('#app'), fight = !!document.querySelector('.combat') && !document.querySelector('dialog[open]');
  const name = el => (el.dataset?.do || el.className) + ' ' + (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 14);
  if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H + 1) out.push('整页溢出');
  const scroller = el => el.closest('.body, .content, .scroller, .ticket, .hand, .mapinfo');
  const seen = el => el.offsetWidth && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.gone');

  // 一、不出屏。
  for (const el of box.querySelectorAll('.btn, .mate, .diff, .tool, .slot, .mailbox, .piles button, .fan, .foe .fig, .pick, .option, .bars, .intent, .coach, .kw')) {
    if (!seen(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > W + 1) out.push('横向出屏 ' + name(el));
    if (!scroller(el) && (r.top < -1 || r.bottom > H + 1)) out.push('纵向出屏 ' + name(el));
  }

  // 二、实际命中范围。从控件中心向四周量出连续命中同一控件的宽和高，都要达到 44。
  // 同一方的立绘、意图和信息区做的是同一件事，合成一块来量。
  const own = el => { const foe = el.closest('.actor'); return hit => !!hit && (foe ? hit.closest('.actor') === foe : hit.closest('[data-do], input, label.slide') === el || (el.matches('input') && el.contains(hit))); };
  const span = (el, x, y, mine) => {
    const run = (dx, dy) => { let n = 0; while (n < 60) { const px = x + dx * (n + 1), py = y + dy * (n + 1); if (px < 0 || py < 0 || px >= W || py >= H || !mine(document.elementFromPoint(px, py))) break; n++; } return n; };
    return [run(-1, 0) + run(1, 0) + 1, run(0, -1) + run(0, 1) + 1];
  };
  const keep = [...document.querySelectorAll('.scroller, .body, .content, .hand, .mapinfo, .ticket')].map(e => [e, e.scrollTop, e.scrollLeft]);
  const did = new Set();
  for (const el of box.querySelectorAll('[data-do], input')) {
    const foe = el.closest('.actor'), key = foe || el;
    if (did.has(key) || !seen(el) || el.matches('.node:not(.can)')) continue;
    did.add(key);
    if (scroller(el)) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = (foe ? foe.querySelector('.fig') : el).getBoundingClientRect(), mine = own(el);
    if (el.disabled) { if (r.width < 43.5 || r.height < 43.5) out.push('禁用按钮过小 ' + name(el)); continue; }
    // 重叠的手牌只露出左边一条，挑几个起点，取最好的一个。
    let best = [0, 0], any = false;
    for (const fx of [.5, .25, .12, .75, .88]) for (const fy of [.5, .25, .75]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= W || y >= H || !mine(document.elementFromPoint(x, y))) continue;
      any = true; const s = span(el, x, y, mine);
      if (Math.min(...s) > Math.min(...best)) best = s;
    }
    if (!any) out.push('点不到 ' + name(el)); else if (Math.min(...best) < 44) out.push('命中范围不足 ' + name(el) + ' ' + best.join('×'));
  }
  for (const [e, t, l] of keep) { e.scrollTop = t; e.scrollLeft = l; }

  // 三、核心读数不小于 16 像素。
  for (const q of ['.hpbar > span', '.shield:not(.none) b', '.it > b', '.cost', '.energy b', '.colors b', '.piles b', '.stat b', '.guess', '.price']) for (const el of box.querySelectorAll(q)) if (seen(el) && !el.closest('.prospect') && parseFloat(getComputedStyle(el).fontSize) < 16) out.push('读数过小 ' + q + ' ' + getComputedStyle(el).fontSize);

  const v = document.querySelector('.strip .info'); if (v && v.scrollWidth > v.clientWidth + 1) out.push('说明溢出');
  for (const p of document.querySelectorAll('.strip .plan, .coach p, .diff')) if (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1) out.push('文字被裁 ' + p.textContent.slice(0, 12));
  for (const a of document.querySelectorAll('.strip .more')) for (const b of document.querySelectorAll('.strip .plan')) { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (q.width && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push('说明栏按钮重叠 ' + a.textContent); }
  if ([...box.querySelectorAll('.when')].some(x => getComputedStyle(x).display !== 'inline')) out.push('条件文字被拆行');
  const side = document.querySelector('.mapinfo'); if (side && side.firstElementChild.getBoundingClientRect().top < side.getBoundingClientRect().top - 1) out.push('航线侧栏顶部被裁');

  // 四、双方的血条、状态签和意图互不重叠，也不被侧栏裁掉；引导条不盖住能量、手牌和按钮。
  if (fight) {
    const stage = document.querySelector('.stage').getBoundingClientRect(), meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const parts = [...document.querySelectorAll('.actor:not(.gone)')].map(a => [...a.querySelectorAll('.intent, .hpbar, .shield:not(.none), .chip')].map(x => [x, x.getBoundingClientRect()]));
    parts.flat().forEach(([x, r]) => { if (r.left < stage.left - 1 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1 || r.top < stage.top - 1) out.push('舞台裁切 ' + x.className + ' ' + x.textContent.trim()); });
    parts.forEach((p, i) => parts.slice(i + 1).flat().forEach(([y, b]) => p.forEach(([x, r]) => { if (meet(r, b)) out.push('舞台重叠 ' + x.textContent.trim() + ' / ' + y.textContent.trim()); })));
    for (const f of document.querySelectorAll('.foe:not(.gone) .fig')) if (f.getBoundingClientRect().height < 44) out.push('敌人立绘被压得过矮 ' + f.getBoundingClientRect().height.toFixed());
  }
  for (const t of box.querySelectorAll('.card .ctext')) { const c = t.closest('.card'); if (!seen(c)) continue; const r = document.createRange(); r.selectNodeContents(t); if (r.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom - 5 && Math.abs(new DOMMatrix(getComputedStyle(c).transform).b) < .001) out.push('牌文溢出 ' + t.textContent); }
  return [...new Set(out)]; })()`;

/** soft 为真时只记不抛，返回问题列表，用来一次看全。 */
export const auditor = (page, { soft = null } = {}) => async name => {
  const bad = await page.eval(PROBE);
  if (soft) { if (bad.length) soft.push([name, bad]); return; }
  assert.deepEqual(bad, [], `${name} 布局问题`);
};
