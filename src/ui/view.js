// 各界面共用的片段：转义、卡牌、顶栏、关键词。
import { CARDS, RARITY, TYPE, POOL } from '../data/cards.js';
import { RELICS, RELIC_RARITY } from '../data/relics.js';
import { POTIONS } from '../data/potions.js';
import { ACTS, CHARTERS, GLOSSARY } from '../data/acts.js';
import { describe, plainText } from '../core/describe.js';
import { cardCost, drawQuota } from '../core/combat.js';
import { sleepBase } from '../core/run.js';
import { val } from '../data/cards.js';
import { cardArt } from '../art/cards.js';
import { icon, relicIcon, potionIcon } from '../art/icons.js';

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];

/** 稀有度：一至三枚打孔星，基础牌盖邮局章。文字始终并列，不只靠图形区分。 */
const HOLES = { common: 1, fine: 2, rare: 3 };
const rarityMark = r => (r === 'basic' ? '<i class="office"></i>' : '<i class="hole"></i>'.repeat(HOLES[r] || 0));
export const cardName = c => `${CARDS[c.id].name}${c.up ? '（已升级）' : ''}`;

/** 界面共用的小状态，由 app 维护。unsaved 表示这一页的进度没能写进存档。 */
export const shared = { muted: false, unsaved: false };
/** 引导条：一句话，加“知道了”和“跳过引导”。 */
export const coachHtml = tip => `<div class="coach" data-tip="${tip.id}"><p>${esc(tip.text)}</p><div class="acts">${btn('知道了', 'tipNext', { cls: 'mint' })}${btn('跳过引导', 'tipSkip', { cls: 'quiet' })}</div></div>`;
export const muteBtn = () => `<button class="tool mute" data-do="mute" aria-pressed="${shared.muted}" aria-label="${shared.muted ? '声音已关，点按打开' : '声音已开，点按静音'}">${icon(shared.muted ? 'mute' : 'sound')}</button>`;

/** 能在重绘后再次找到同一个控件的选择器。 */
const KEYS = ['uid', 'index', 'node', 'pile', 'slot', 'option', 'kind', 'char', 'relic', 'term', 'motion', 'diff'];
export const focusKey = el => (el?.dataset?.do ? `[data-do="${el.dataset.do}"]${KEYS.filter(k => k in el.dataset).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('')}` : null);
/** 局部重绘前记住焦点，重绘后放回原来的控件。 */
export function holdFocus(root, fn) {
  const el = document.activeElement, key = root.contains(el) && focusKey(el), foe = el?.classList?.contains('fig');
  fn();
  if (!key || (el.isConnected && !el.disabled && document.activeElement === el)) return;
  (foe ? $(`.foe .fig${key}`, root) : $(`${key}:not(:disabled)`, root))?.focus({ preventScroll: true });
}

export const textHtml = parts => parts.map(p => {
  if (typeof p === 'string') return esc(p);
  if (p.s) return `<span class="when ${p.met ? 'met' : 'unmet'}">${esc(p.s)}</span>`;
  const cls = p.live === undefined || p.live === p.v ? '' : p.live > p.v ? ' class="up"' : ' class="down"';
  return `<b${cls}>${p.live ?? p.v}</b>`;
}).join('');

/** 牌面内部。live 为战斗修正上下文。 */
export function cardFace(card, live = null) {
  const def = CARDS[card.id];
  const base = val(def.cost, card.up);
  const cost = live ? cardCost(card) : base;
  const text = describe(card.id, card.up, live && live.for ? live.for(card) : live);
  const size = plainText(text).length; // 长牌文让出一点插画高度
  return `<span class="paper"></span><span class="cost${cost < base ? ' cut' : ''}">${cost}${cost < base ? `<s>${base}</s>` : ''}</span>
  <span class="cname">${def.name}${card.up ? '<i class="gild">已升级</i>' : ''}</span>
  <span class="cart">${cardArt(card.id)}</span>
  <span class="ctext${size > 44 ? ' mid long longer' : size > 34 ? ' mid long' : size > 24 ? ' mid' : ''}">${textHtml(text)}</span>
  <span class="cmeta"><em>${TYPE[def.type]}</em><em>${RARITY[def.rarity]}${rarityMark(def.rarity)}</em></span>
  ${card.letter ? `<span class="stamp">来信${card.discount ? '·减 1 费' : ''}</span>` : ''}`;
}
export function cardLabel(card, live) {
  const def = CARDS[card.id];
  return `${cardName(card)}，${live ? cardCost(card) : val(def.cost, card.up)} 费${TYPE[def.type]}，${plainText(describe(card.id, card.up, live && live.for ? live.for(card) : live))}${card.letter ? '来信' : ''}`;
}
export const cardClass = card => `card t-${CARDS[card.id].type} r-${CARDS[card.id].rarity}${card.up ? ' up' : ''}`;
/** attrs 为空时渲染成静态牌。 */
export function cardHtml(card, attrs = '', { disabled = null, extra = '', live = null } = {}) {
  const tag = attrs ? 'button' : 'div';
  return `<${tag} class="${cardClass(card)}${disabled ? ' off' : ''}" ${attrs} ${attrs ? `aria-label="${esc(cardLabel(card, live))}${disabled ? `，${esc(disabled)}` : ''}"` : ''} ${disabled ? 'aria-disabled="true"' : ''}>${cardFace(card, live)}${extra}</${tag}>`;
}

export const btn = (label, act, { cls = '', off = null, data = '' } = {}) =>
  `<button class="btn ${cls}" data-do="${act}" ${data} ${off ? `disabled title="${esc(off)}"` : ''}>${label}</button>`;

export function topbar(run, { map = true } = {}) {
  const a = ACTS[run.act - 1];
  const potions = run.potions.map((id, i) => (id
    ? `<button class="slot" data-do="potion" data-slot="${i}" aria-label="药水：${POTIONS[id].name}" title="${POTIONS[id].name}：${POTIONS[id].text}">${potionIcon(id)}</button>`
    : '<span class="slot empty" aria-label="空药水槽"></span>')).join('');
  return `<header class="top">
    <div class="where"><b>${a.name}</b><span>第 ${run.act} 幕 · ${run.floor || '—'}/10 层</span></div>
    <div class="stat" title="生命" aria-label="生命 ${run.hp}/${run.maxHp}">${icon('hp')}<b data-hp>${run.hp}</b><span>/${run.maxHp}</span></div>
    <div class="stat" title="金币" aria-label="金币 ${run.gold}">${icon('gold')}<b>${run.gold}</b></div>
    <div class="slots">${potions}</div>
    <div class="relics">${run.relics.map(r => `<button class="relic" data-do="relics" data-relic="${r.id}" aria-label="遗物：${RELICS[r.id].name}" title="${RELICS[r.id].name}：${RELICS[r.id].text}">${relicIcon(r.id)}</button>`).join('')}</div>
    <button class="relicbag" data-do="relics" aria-label="查看 ${run.relics.length} 件遗物">${run.relics.length ? relicIcon(run.relics[0].id) : ""}<b>${run.relics.length}</b></button>
    <nav>${map ? `<button class="tool" data-do="viewMap" aria-label="查看航线">${icon('map')}</button>` : ''}
    <button class="tool" data-do="viewDeck" aria-label="查看牌组，共 ${run.deck.length} 张">${icon('deck')}<b>${run.deck.length}</b></button>
    ${muteBtn()}<button class="tool${shared.unsaved ? ' unsaved' : ''}" data-do="menu" aria-label="菜单${shared.unsaved ? '，进度没能存档' : ''}">${icon('menu')}</button></nav>
  </header>`;
}

/** combat 为当前战斗时附上剩余次数。 */
export const relicRow = (id, combat = null, self = {}) => {
  const def = RELICS[id], state = combat && def.state?.(combat, self);
  return `<div class="row" data-row="${id}">${relicIcon(id)}<div><b>${def.name}</b><small>${RELIC_RARITY[def.rarity]}遗物</small>${state ? `<small class="state">${state}</small>` : ''}<p>${def.text}</p></div></div>`;
};
/** 航标遗物对现有构筑的影响，选取前展示。 */
export function relicImpact(run, id) {
  const count = f => run.deck.filter(c => f(CARDS[c.id], c)).length;
  const after = { ...run, relics: [...run.relics, { id }] };
  const quota = t => `${drawQuota(run, t)} → ${drawQuota(after, t)}`;
  switch (id) {
    case 'tidemast': return `第 1 回合抽牌 ${quota(1)} 张。牌组里有 ${count((d, c) => val(d.cost, c.up) >= 2)} 张 2 费以上的牌用得上多出的能量。`;
    case 'moongovernor': return `牌组里有 ${count((d, c) => !val(d.cost, c.up))} 张 0 费牌，连打时更容易碰到上限。`;
    case 'fireflycoach': return `奇数回合抽牌 ${quota(1)} 张，偶数回合 ${quota(2)} 张。`;
    case 'dawnport': return `牌组里有 ${count(d => d.type === 'attack')} 张攻击牌受益于力量。安睡基础回复 ${sleepBase(run)} → ${sleepBase(after)}。`;
    default: return '';
  }
}
/** 委托进度小签。open 为按现有路线是否还能完成。 */
export function charterTag(run, open) {
  const ch = run.charter;
  if (!ch) return '';
  const def = CHARTERS[ch.kind], n = Math.min(ch.nodes.length, def.need);
  const word = { ready: '待交付', done: '已交付', missed: '未完成' }[ch.state] || (n >= def.need ? '已达成，去第 9 层交付' : open ? `进度 ${n}/${def.need}` : '来不及了');
  return `<div class="charter ${ch.kind}${ch.state === 'open' && !open && n < def.need ? ' lost' : ''}"><b>${def.name}</b><strong>${word}</strong><p>${def.goal}</p></div>`;
}
export const potionRow = id => `<div class="row">${potionIcon(id)}<div><b>${POTIONS[id].name}</b><p>${POTIONS[id].text}</p></div></div>`;
/** 词语按钮：点开看释义，战斗中还会写明当前层数与剩余次数。 */
export const word = k => `<button class="kw" data-do="term" data-term="${k}" aria-label="查词：${k}">${k}</button>`;
/** 词语表。link 为真时每个词都能点开；悬停说明里不能点，只列文字。 */
export const glossary = (filter = null, link = false) => `<dl class="gloss${link ? ' links' : ''}">${Object.entries(GLOSSARY).filter(([k]) => !filter || filter.includes(k)).map(([k, v]) => `<dt>${link ? word(k) : k}</dt><dd>${v}</dd>`).join('')}</dl>`;
export const keywordsOf = card => {
  const t = plainText(describe(card.id, card.up)) + (card.letter ? '来信' : '');
  return Object.keys(GLOSSARY).filter(k => t.includes(k));
};
const byName = new Intl.Collator('zh-Hans-CN');
/** 按中文牌名排列，同名时已升级的在前，再按编号。 */
export const sortDeck = list => [...list].sort((a, b) => byName.compare(CARDS[a.id].name, CARDS[b.id].name) || b.up - a.up || a.uid - b.uid);
export { CARDS, RELICS, POTIONS, POOL, ACTS };
