// 每个角色与幻兽自己的动作：prep 蓄力，hit 发力，数值是部件相对静止时的变换，绕各自的旋转轴转。
// 幻兽都面朝左：身前的部件顺时针为抬起，逆时针为砸下。主角面朝右，方向相反。dash 为整身前冲的像素。
import { $, $$ } from './view.js';
import { MS } from './timeline.js';

const rot = a => `rotate(${a}deg)`;
const M = (prep, hit, dash, fx = 'smack', more = {}) => ({ prep, hit, dash, fx, ...more });

export const MOVES = {
  // 岚沐扬起风筝袖口再甩出，披风反向带起；禾铃拉开弹弓，人只微微后坐。
  lan: M({ arm: rot(-38), body: rot(-4), head: rot(-4), tail: rot(9) }, { arm: rot(30), body: rot(6), head: rot(5), tail: rot(-16) }, 40, 'ribbon'),
  ling: M({ arm: `translateX(-9px) ${rot(-12)}`, body: rot(-3), head: rot(-4), tail: rot(-3) }, { arm: `translateX(9px) ${rot(8)}`, body: rot(3), head: rot(3), tail: rot(4) }, 12, 'seed'),
  windbun: M({ body: 'scale(1.1,.86)', arm: rot(6), tail: rot(18) }, { body: `scale(.92,1.1) ${rot(-9)}`, arm: `translate(-4px,-14px) ${rot(-8)}`, tail: rot(-24) }, 54, 'puff'),
  saltconch: M({ arm: rot(34), head: rot(8), body: rot(3) }, { arm: rot(-40), head: rot(-12), body: rot(-5) }, 26),
  foldfinch: M({ head: rot(20), arm: rot(26), body: rot(8), tail: rot(-14) }, { head: rot(-30), arm: rot(-34), body: rot(-12), tail: rot(12) }, 60, 'peck', { hop: 16 }),
  bellorb: M({ fig: rot(16) }, { fig: rot(-26) }, 46, 'ring', { hop: 8 }), // 整颗滚过去，绸结不离身
  tideidol: M({ arm: rot(84), body: rot(4), head: rot(5) }, { arm: rot(-16), body: rot(-6), head: rot(-7) }, 26, 'quake'),
  mistbeak: M({ head: rot(24), body: rot(5), arm: 'translateX(8px)' }, { head: rot(-27), body: rot(-7), arm: 'translateX(-12px)' }, 40, 'peck'),
  organship: M({ arm: rot(12), head: 'translateY(9px) scaleY(.92)', tail: rot(6) }, { arm: rot(-11), head: 'translateY(-7px) scaleY(1.08)', tail: rot(-9) }, 44, 'puff'),
  parasoldeer: M({ head: rot(8), arm: `translateX(4px) ${rot(12)}`, body: rot(3) }, { head: rot(-9), arm: `translate(-14px,6px) ${rot(-20)}`, body: rot(-4) }, 46),
  jadebox: M({ head: 'scale(1.03,.9)', body: 'scale(1.03,.96)', arm: 'translateY(4px)' }, { head: `translateY(-7px) ${rot(9)}`, body: 'scale(.98,1.04)', arm: 'translateY(-9px)' }, 14, 'pip'),
  dewweaver: M({ arm: rot(26), head: rot(12), body: 'scaleX(.95)' }, { arm: rot(-34), head: rot(-16), body: 'scaleX(1.05)' }, 24, 'thread'),
  nightbloom: M({ arm: rot(28), head: rot(7), body: rot(-4) }, { arm: rot(-36), head: rot(-12), body: rot(7) }, 10, 'pip'),
  louverwarden: M({ arm: 'scaleX(.45)', tail: 'scaleX(.45)', head: 'translateY(4px)' }, { arm: 'scaleX(1.22)', tail: 'scaleX(1.22)', head: 'translateY(-5px)' }, 24, 'gust'),
  hangbloom: M({ fig: rot(9), head: rot(8) }, { fig: rot(-17), head: rot(-14) }, 0, 'smack', { top: true }),
  clockstag: M({ fig: rot(4), arm: rot(3), tail: rot(-10) }, { fig: rot(-6), arm: rot(-4), tail: rot(14) }, 54, 'petal'),
  glassotter: M({ arm: rot(52), head: rot(6), tail: rot(-14) }, { arm: rot(-22), head: rot(-8), tail: rot(16) }, 30, 'shard'),
  daysketcher: M({ head: 'translateX(-6px)', arm: rot(18) }, { head: 'translateX(12px)', arm: rot(-24) }, 0, 'beam'),
  lightfin: M({ tail: rot(24), arm: rot(16), body: rot(4) }, { tail: rot(-28), arm: rot(-22), body: rot(-6) }, 74, 'splash'),
  silkmoth: M({ arm: 'scaleX(.62)', tail: 'scale(.8)' }, { arm: 'scaleX(1.12)', tail: 'scale(1.1)' }, 30, 'dust', { hop: 12 }),
  skyferry: M({ spin: rot(16), tail: rot(16), head: rot(16), arm: rot(16) }, { spin: rot(-74), tail: rot(-74), head: rot(-74), arm: rot(-74) }, 14, 'gust'),
  bookwhale: M({ fig: rot(5), arm: rot(20), tail: rot(-12) }, { fig: rot(-6), arm: rot(-24), tail: rot(14) }, 34, 'page', { hop: 20 }),
  sunloom: M({ arm: rot(20), body: 'scale(.95)', head: 'scale(.95)' }, { arm: rot(-24), body: 'scale(1.06)', head: 'scale(1.06)' }, 0, 'beam'),
};
/** 不出手的行动：收身防守、抬手施加状态、沉身蓄势、挺身增益。 */
const STANCE = {
  block: { fig: 'translateX(var(--bk))', body: 'scale(1.05,.95)', arm: rot(16) },
  hex: { arm: rot(30), head: rot(7) },
  charge: { body: 'scale(1.07,.92)', head: 'translateY(6px)', arm: rot(-8) },
  str: { body: 'scale(1.05,1.03)', head: 'translateY(-5px)', arm: rot(22) },
  skill: { arm: rot(-26), head: rot(-4), body: rot(-2) },
};

const partOf = (fig, key) => (key === 'fig' ? [fig] : key === 'spin' ? $$('.a-spin', fig) : $$(`.a-${key}`, fig));
const idOf = (actor, run) => (actor.dataset.who === 'p' ? run.char : actor.dataset.foe);

/** 蓄力再发力，整段 90 + 120 + 160 毫秒。命中画面由调用方在发力末尾刷新。 */
export function strike(tl, actor, run, { quick = false, jab = 0 } = {}) {
  const fig = $('.fig', actor), id = idOf(actor, run), m = MOVES[id], dir = id === run.char ? 1 : -1;
  const pre = quick ? 0 : MS.prep, all = pre + MS.strike + MS.back, at = n => n / all, k = quick ? 0.72 : 1;
  const mark = [at(pre || 1), at(pre + MS.strike)];
  const keys = new Set([...Object.keys(m.prep), ...Object.keys(m.hit)]);
  keys.add('fig');
  for (const key of keys) {
    const step = (pose, dx, dy) => (key === 'fig' ? `translate(${dx * dir}px,${dy}px) ${pose.fig || ''}` : pose[key] || 'none');
    const frames = [{ transform: 'none', offset: 0 }, { transform: step(m.prep, -11, 0), offset: mark[0], easing: 'cubic-bezier(.5,0,.8,.4)' },
      { transform: step(m.hit, m.dash * k, jab % 2 ? -6 : 0), offset: mark[1], easing: 'ease-out' }, { transform: 'none', offset: 1 }];
    if (m.hop && key === 'fig') frames.splice(2, 0, { transform: `translate(${m.dash * 0.5 * dir}px,${-m.hop}px)`, offset: (mark[0] + mark[1]) / 2 });
    if (quick) frames.splice(1, 1);
    for (const el of partOf(fig, key)) {
      if (key === 'fig') el.style.transformOrigin = m.top ? '50% 0' : '50% 100%';
      tl.animate(el, frames, { duration: all, easing: 'ease-in-out' });
    }
  }
}

export function stance(tl, actor, run, kind) {
  const fig = $('.fig', actor), pose = STANCE[kind] || STANCE.hex, hero = actor.dataset.who === 'p';
  for (const [key, t] of Object.entries(pose)) {
    const to = t.replace('var(--bk)', hero ? '-9px' : '9px');
    for (const el of partOf(fig, key)) tl.animate(el, [{ transform: 'none' }, { transform: to, offset: 0.35 }, { transform: to, offset: 0.65 }, { transform: 'none' }], { duration: 360, easing: 'ease-in-out' });
  }
}

export function recoil(tl, actor, hard) {
  const dir = actor.dataset.who === 'p' ? -1 : 1, fig = $('.fig', actor);
  tl.animate(fig, [{ transform: 'none' }, { transform: `translateX(${(hard ? 13 : 5) * dir}px) rotate(${(hard ? 2.5 : 1) * dir}deg)`, offset: 0.35 }, { transform: 'none' }], { duration: MS.recoil + 60 });
}

/** 退场：按体型不同，小的飘走，大的先沉再散。 */
export function fall(tl, actor) {
  const small = actor.classList.contains('little'), fig = $('.fig', actor);
  tl.animate(fig, small
    ? [{ transform: 'none', opacity: 1 }, { transform: 'translate(20px,-34px) rotate(24deg) scale(.7)', opacity: 0 }]
    : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(8px) scale(1.04,.9)', opacity: 0.9, offset: 0.4 }, { transform: 'translate(14px,26px) scale(.86,.7)', opacity: 0 }], { duration: MS.fall, fill: 'forwards' });
}
export function droop(tl, actor) {
  const fig = $('.fig', actor);
  for (const [key, t] of [['head', 'translateY(10px) rotate(9deg)'], ['arm', 'rotate(34deg)'], ['body', 'scaleY(.94)']]) for (const el of partOf(fig, key)) tl.animate(el, [{ transform: 'none' }, { transform: t }], { duration: 420, fill: 'forwards' });
  tl.animate(fig, [{ filter: 'none' }, { filter: 'saturate(.5)' }], { duration: 420, fill: 'forwards' });
}

/**
 * 三名首领各自的变招：风琴船先瘪后鼓、把帆幕掀到半空；桂冠鹿抖落藤蔓、花钟逆着转开；
 * 织梦机两幅夜幕向两侧滑落，日盘再升起来。swap 在旧部件离场后换上第二阶段的部件。
 */
export function transform(tl, actor, swap) {
  const id = actor.dataset.foe, fig = $('.fig', actor), old = $('.p1', fig), half = MS.phase * 0.42, rest = MS.phase * 0.58;
  const go = (el, frames, o) => tl.animate(el, frames, { easing: 'ease-in-out', ...o });
  const show = {
    organship: () => {
      go(old, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.05,.6)', opacity: 1, offset: 0.45 }, { transform: 'translateY(-120px) rotate(14deg) scale(1.1,.5)', opacity: 0 }], { duration: half });
      go($('.a-body', fig), [{ transform: 'none' }, { transform: 'scale(1.03,.88)' }], { duration: half });
      return () => { go($('.p2', fig), [{ transform: 'scale(.3,.1)', opacity: 0 }, { transform: 'scale(1.12,1.16)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: rest }); go($('.a-head', fig), [{ transform: 'translateY(16px)' }, { transform: 'translateY(-14px)', offset: 0.4 }, { transform: 'none' }], { duration: rest }); };
    },
    clockstag: () => {
      go(old, [{ transform: 'none', opacity: 1 }, { transform: 'rotate(-5deg)', offset: 0.25 }, { transform: 'rotate(5deg)', offset: 0.5 }, { transform: 'translateY(70px) rotate(12deg) scale(.7)', opacity: 0 }], { duration: half });
      go(fig, [{ transform: 'none' }, { transform: 'translateY(6px) rotate(-3deg)', offset: 0.5 }, { transform: 'none' }], { duration: half });
      return () => { go($('.p2', fig), [{ transform: 'rotate(-200deg) scale(.1)', opacity: 0 }, { transform: 'rotate(18deg) scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: rest }); go(fig, [{ transform: 'none' }, { transform: 'translateY(-14px) rotate(4deg)', offset: 0.4 }, { transform: 'none' }], { duration: rest }); };
    },
    sunloom: () => {
      go(old, [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(1.15)', opacity: 0.9, offset: 0.4 }, { transform: 'scaleX(1.9) translateY(40px)', opacity: 0 }], { duration: half });
      go($('.a-body', fig), [{ transform: 'none' }, { transform: 'translateY(14px) scale(.86)' }], { duration: half });
      return () => { for (const k of ['.a-body', '.a-head']) go($(k, fig), [{ transform: 'translateY(14px) scale(.86)' }, { transform: 'translateY(-8px) scale(1.1)', offset: 0.55 }, { transform: 'none' }], { duration: rest }); go($('.p2', fig), [{ transform: 'rotate(-40deg) scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: rest }); };
    },
  };
  const then = show[id]?.();
  tl.after(half, () => { swap(); then?.(); });
}
