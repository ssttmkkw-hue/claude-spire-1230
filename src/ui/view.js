// 各界面共用的片段：转义、卡牌、顶栏、关键词。
import { CARDS, RARITY, TYPE, POOL } from '../data/cards.js';
import { RELICS, RELIC_RARITY } from '../data/relics.js';
import { POTIONS } from '../data/potions.js';
import { ACTS, GLOSSARY } from '../data/acts.js';
import { describe, plainText } from '../core/describe.js';
import { cardCost } from '../core/combat.js';
import { val } from '../data/cards.js';
import { cardArt } from '../art/cards.js';
import { icon, relicIcon, potionIcon } from '../art/icons.js';

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];

const STARS = { basic: '邮局章', common: '★', fine: '★★', rare: '★★★', temp: '临时' };
export const cardName = c => `${CARDS[c.id].name}${c.up ? '（已升级）' : ''}`;

export const textHtml = parts => parts.map(p => {
  if (typeof p === 'string') return esc(p);
  const cls = p.live === undefined || p.live === p.v ? '' : p.live > p.v ? ' class="up"' : ' class="down"';
  return `<b${cls}>${p.live ?? p.v}</b>`;
}).join('');

/** 牌面内部。live 为战斗修正上下文。 */
export function cardFace(card, live = null) {
  const def = CARDS[card.id];
  const base = val(def.cost, card.up);
  const cost = live ? cardCost(card) : base;
  return `<span class="cost${cost < base ? ' cut' : ''}">${cost}</span>
  <span class="cname">${def.name}${card.up ? '<i class="gild">已升级</i>' : ''}</span>
  <span class="cart">${cardArt(card.id)}</span>
  <span class="ctext">${textHtml(describe(card.id, card.up, live))}</span>
  <span class="cmeta"><em>${TYPE[def.type]}</em><em>${RARITY[def.rarity]}${['basic', 'temp'].includes(def.rarity) ? '' : ` ${STARS[def.rarity]}`}</em></span>
  ${card.letter ? `<span class="stamp">来信${card.discount ? '·减 1 费' : ''}</span>` : ''}`;
}
export function cardLabel(card, live) {
  const def = CARDS[card.id];
  return `${cardName(card)}，${live ? cardCost(card) : val(def.cost, card.up)} 费${TYPE[def.type]}，${plainText(describe(card.id, card.up, live))}${card.letter ? '来信' : ''}`;
}
export const cardClass = card => `card t-${CARDS[card.id].type} r-${CARDS[card.id].rarity}`;
/** attrs 为空时渲染成静态牌。 */
export function cardHtml(card, attrs = '', { disabled = null, extra = '' } = {}) {
  const tag = attrs ? 'button' : 'div';
  return `<${tag} class="${cardClass(card)}${disabled ? ' off' : ''}" ${attrs} ${attrs ? `aria-label="${esc(cardLabel(card))}${disabled ? `，${esc(disabled)}` : ''}"` : ''} ${disabled ? 'aria-disabled="true"' : ''}>${cardFace(card)}${extra}</${tag}>`;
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
    <button class="relicbag" data-do="relics" aria-label="查看 ${run.relics.length} 件遗物">${relicIcon(run.relics[0].id)}<b>${run.relics.length}</b></button>
    <nav>${map ? `<button class="tool" data-do="viewMap" aria-label="查看航线">${icon('map')}</button>` : ''}
    <button class="tool" data-do="viewDeck" aria-label="查看牌组，共 ${run.deck.length} 张">${icon('deck')}<b>${run.deck.length}</b></button>
    <button class="tool" data-do="menu" aria-label="菜单">${icon('menu')}</button></nav>
  </header>`;
}

export const relicRow = id => `<div class="row">${relicIcon(id)}<div><b>${RELICS[id].name}</b><small>${RELIC_RARITY[RELICS[id].rarity]}遗物</small><p>${RELICS[id].text}</p></div></div>`;
export const potionRow = id => `<div class="row">${potionIcon(id)}<div><b>${POTIONS[id].name}</b><p>${POTIONS[id].text}</p></div></div>`;
export const glossary = (filter = null) => `<dl class="gloss">${Object.entries(GLOSSARY).filter(([k]) => !filter || filter.includes(k)).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
export const keywordsOf = card => {
  const t = plainText(describe(card.id, card.up)) + (card.letter ? '来信' : '');
  return Object.keys(GLOSSARY).filter(k => t.includes(k));
};
export const sortDeck = list => [...list].sort((a, b) => a.id.localeCompare(b.id) || b.up - a.up || a.uid - b.uid);
export { CARDS, RELICS, POTIONS, POOL, ACTS };
