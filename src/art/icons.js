import { INK } from './defs.js';

const box = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none">${body}</g></svg>`;

const RELIC = {
  weathervane: '<path d="M24 44V20" stroke-width="4"/><path d="M14 44h20"/><path d="M6 20c8-10 20-12 30-6l6-4-2 12c-8 6-20 6-26 2z" fill="url(#furpink)"/><path d="M6 20c4-1 6 0 8 4" /><circle cx="33" cy="16" r="1.500" fill="#182947"/>',
  moorclasp: '<circle cx="24" cy="24" r="16" stroke="url(#ember)" stroke-width="8"/><circle cx="24" cy="24" r="20.500"/><circle cx="24" cy="24" r="11.500"/><path d="M30 6l12 8-6 6-10-8z" fill="url(#brass)"/>',
  gullledger: '<path d="M8 8h28l4 4v30H8z" fill="url(#azure)"/><path d="M14 8v34"/><path d="M19 28c8-14 14-14 18-14-2 8-8 14-18 16z" fill="url(#paper)"/><path d="M19 34h14"/>',
  bathpaper: '<path d="M8 22h32v14c-4 6-28 6-32 0z" fill="url(#azure)"/><path d="M12 24l12 8 12-8V12H12z" fill="url(#paper)"/><path d="M17 17h14M17 22h9"/><path d="M14 8c-3-3 3-4 0-7M34 8c-3-3 3-4 0-7" stroke="#5aa5e4"/>',
  buoycup: '<path d="M8 18h26c0 14-4 22-13 22S8 32 8 18z" fill="url(#paper)"/><path d="M34 22c10-2 10 12-2 12"/><path d="M8 24h26" stroke="#d95051" stroke-width="4"/><path d="M21 18V6M21 6l10 4-10 4z" fill="url(#coral)"/><path d="M4 42c8-4 12 4 20 0s12-4 20 0" stroke="#5aa5e4"/>',
  sundial: '<circle cx="24" cy="26" r="16" fill="url(#sun)"/><path d="M24 26V10l12 16z" fill="url(#coral)"/><path d="M24 4v4M8 12l3 3M40 12l-3 3M4 28h3M41 28h3"/><path d="M12 42h24" stroke-width="4"/>',
  tidemast: '<path d="M22 44V4" stroke="#94583a" stroke-width="4"/><path d="M24 6c14 4 18 16 16 28-6-4-10-4-16-2z" fill="url(#azure)"/><path d="M20 10C10 16 8 26 8 34c4-2 8-2 12 0z" fill="url(#paper)"/><path d="M4 42c6-6 10 2 16-2s10-2 14 0 6 2 10 0" stroke="#3a78cf" stroke-width="3"/>',
  moongovernor: '<circle cx="24" cy="24" r="18" fill="url(#night)"/><path d="M28 10a14 14 0 1 0 10 20 12 12 0 0 1-10-20z" fill="url(#gold)"/><path d="M24 2v6M24 40v6M2 24h6M40 24h6" stroke-width="4"/>',
  fireflycoach: '<path d="M8 16h30l4 18H6z" fill="url(#lilac)"/><path d="M12 20h10v8H12zM26 20h9l2 8H26z" fill="#fff3b8"/><circle cx="14" cy="38" r="6" fill="url(#wood)"/><circle cx="34" cy="38" r="6" fill="url(#wood)"/><circle cx="24" cy="8" r="4" fill="url(#gold)"/><path d="M24 12v4"/>',
  dawnport: '<circle cx="24" cy="24" r="20" fill="url(#brass)"/><circle cx="24" cy="24" r="14" fill="url(#sky2)"/><path d="M10 28h28" /><path d="M16 28a8 8 0 0 1 16 0z" fill="url(#sun)"/><path d="M24 14v3M15 18l2 2M33 18l-2 2"/>',
};
const POTION = {
  honeydew: '<path d="M18 6h12v8l8 14c4 10-4 16-14 16S6 38 10 28l8-14z" fill="#fff" fill-opacity=".6"/><path d="M10 28h28c4 10-4 16-14 16S6 38 10 28z" fill="url(#gold)"/><path d="M17 4h14v5H17z" fill="url(#wood)"/><path d="M24 31v8M20 35h8" stroke="#fff" stroke-width="3"/>',
  silverfizz: '<path d="M16 6h16v10c10 6 10 28-8 28S6 22 16 16z" fill="#fff" fill-opacity=".6"/><path d="M9 26h30c0 12-6 18-15 18S9 38 9 26z" fill="url(#azure)"/><path d="M15 4h18v5H15z" fill="url(#wood)"/><circle cx="19" cy="33" r="3" fill="#fff"/><circle cx="28" cy="36" r="2.500" fill="#fff"/><circle cx="29" cy="22" r="2" fill="#fff"/>',
  emberwash: '<path d="M19 6h10v10l10 24c0 4-30 4-30 0l10-24z" fill="#fff" fill-opacity=".6"/><path d="M14 28h20l5 12c0 4-30 4-30 0z" fill="url(#ember)"/><path d="M18 4h12v5H18z" fill="url(#wood)"/><path d="M24 26c6 6 4 12 0 12s-6-6 0-12z" fill="#fff3b8"/>',
};
const NODE = {
  normal: '<path d="M8 40L32 12l8-6-4 10L14 42z" fill="url(#stone)"/><path d="M8 30l10 10M10 38l-4 6" stroke-width="4"/><path d="M30 30l10 10M24 24l4 4" stroke-width="4"/>',
  elite: '<path d="M6 20l6 18h24l6-18-10 6-8-16-8 16z" fill="url(#coral)"/><path d="M12 43h24" stroke-width="4"/><circle cx="24" cy="8" r="3" fill="url(#gold)"/>',
  boss: '<path d="M24 2l6 10 12-4-4 12 8 6-10 4 0 12-12-4-12 4V30L2 26l8-6-4-12 12 4z" fill="url(#gold)"/><path d="M16 22l6 3M32 22l-6 3M18 32c4-3 8-3 12 0" stroke-width="3"/>',
  shop: '<path d="M8 20h32l-3 22H11z" fill="url(#gold)"/><path d="M16 20c0-18 16-18 16 0" stroke-width="3"/><circle cx="24" cy="30" r="5" fill="#fff8e7"/>',
  event: '<path d="M6 12h36v26H6z" fill="url(#paper)"/><path d="M6 12l18 15 18-15"/><circle cx="36" cy="34" r="8" fill="url(#lilac)"/><path d="M36 30v5M36 38v.1" stroke-width="3"/>',
  rest: '<path d="M6 40h36" stroke-width="4"/><path d="M12 38c0-20 24-20 24 0z" fill="url(#mint)"/><path d="M24 23v15"/><path d="M34 6a8 8 0 1 0 8 12 9 9 0 0 1-8-12z" fill="url(#gold)"/>',
};
const UI = {
  hp: '<path d="M24 42C2 26 6 8 16 8c5 0 7 4 8 7 1-3 3-7 8-7 10 0 14 18-8 34z" fill="url(#coral)"/>',
  gold: '<circle cx="24" cy="24" r="18" fill="url(#gold)"/><path d="M14 20h20v14H14zM14 20l10 8 10-8"/>',
  block: '<path d="M24 4l16 6v14c0 10-8 16-16 20C16 40 8 34 8 24V10z" fill="url(#azure)"/><path d="M24 10v28" stroke="#fff"/>',
  atk: '<path d="M6 42L30 10l12-6-4 13L14 44z" fill="url(#coral)"/><path d="M8 30l12 12" stroke-width="5"/>',
  charge: '<path d="M26 4L10 26h12l-4 18 20-24H26z" fill="url(#gold)"/>',
  buff: '<path d="M24 6l14 16h-8v18H18V22h-8z" fill="url(#leaf)"/>',
  debuff: '<path d="M24 42L10 26h8V8h12v18h8z" fill="url(#lilac)"/>',
  color: '<path d="M6 34C10 14 26 6 42 8c-2 18-14 32-34 34z" fill="url(#rainbow)"/><path d="M6 42L30 18" stroke="#fff"/>',
  letter: '<path d="M4 12h40v26H4z" fill="url(#paper)"/><path d="M4 12l20 16 20-16"/><circle cx="24" cy="29" r="5" fill="url(#coral)"/>',
  deck: '<path d="M8 10l20-4 6 30-20 4z" fill="url(#azure)"/><path d="M16 10h22v32H16z" fill="url(#paper)"/><path d="M22 18h10M22 24h10M22 30h6"/>',
  menu: '<path d="M8 14h32M8 24h32M8 34h32" stroke-width="4"/>',
  map: '<path d="M4 12l13-4 14 4 13-4v28l-13 4-14-4-13 4z" fill="url(#paper)"/><path d="M17 8v28M31 12v28"/><path d="M10 28l8-8 8 8 10-10" stroke="#d95051"/>',
  help: '<circle cx="24" cy="24" r="18" fill="url(#paper)"/><path d="M18 19c0-9 13-9 13 0 0 6-7 5-7 11M24 36v.1" stroke-width="4"/>',
};
export const relicIcon = id => box(RELIC[id], 'ico relic-ico');
export const potionIcon = id => box(POTION[id], 'ico');
export const nodeIcon = type => box(NODE[type], 'ico');
export const icon = name => box(UI[name], 'ico');
