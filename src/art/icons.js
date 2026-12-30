import { INK } from './defs.js';

const box = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none">${body}</g></svg>`;

const RELIC = {
  weathervane: '<path d="M24 44V20" stroke-width="4"/><path d="M14 44h20"/><path d="M6 20c8-10 20-12 30-6l6-4-2 12c-8 6-20 6-26 2z" fill="url(#furpink)"/><path d="M6 20c4-1 6 0 8 4" /><circle cx="33" cy="16" r="1.500" fill="#182947"/>',
  earpot: '<path d="M11 24h26l-4 18c-2 3-16 3-18 0z" fill="url(#paper)"/><path d="M9 20h30v6H9z" fill="url(#mint)"/><path d="M10 28c-9-2-9 10 3 9M38 28c9-2 9 10-3 9" stroke-width="3"/><path d="M24 20v-8"/><path d="M24 14C14 14 11 8 12 3c8 0 12 4 12 11zM24 12c0-7 5-10 13-9 0 6-5 10-13 9z" fill="url(#leaf)"/><path d="M20 33l4 4 4-4" stroke="#d95051"/>',
  moorclasp: '<circle cx="24" cy="24" r="16" stroke="url(#ember)" stroke-width="8"/><circle cx="24" cy="24" r="20.500"/><circle cx="24" cy="24" r="11.500"/><path d="M30 6l12 8-6 6-10-8z" fill="url(#brass)"/>',
  gullledger: '<path d="M8 8h28l4 4v30H8z" fill="url(#azure)"/><path d="M14 8v34"/><path d="M19 28c8-14 14-14 18-14-2 8-8 14-18 16z" fill="url(#paper)"/><path d="M19 34h14"/>',
  bathpaper: '<path d="M8 22h32v14c-4 6-28 6-32 0z" fill="url(#azure)"/><path d="M12 24l12 8 12-8V12H12z" fill="url(#paper)"/><path d="M17 17h14M17 22h9"/><path d="M14 8c-3-3 3-4 0-7M34 8c-3-3 3-4 0-7" stroke="#5aa5e4"/>',
  buoycup: '<path d="M8 18h26c0 14-4 22-13 22S8 32 8 18z" fill="url(#paper)"/><path d="M34 22c10-2 10 12-2 12"/><path d="M8 24h26" stroke="#d95051" stroke-width="4"/><path d="M21 18V6M21 6l10 4-10 4z" fill="url(#coral)"/><path d="M4 42c8-4 12 4 20 0s12-4 20 0" stroke="#5aa5e4"/>',
  sundial: '<circle cx="24" cy="26" r="16" fill="url(#sun)"/><path d="M24 26V10l12 16z" fill="url(#coral)"/><path d="M24 4v4M8 12l3 3M40 12l-3 3M4 28h3M41 28h3"/><path d="M12 42h24" stroke-width="4"/>',
  dropcup: '<path d="M10 10h22v26c0 8-22 8-22 0z" fill="#fff" fill-opacity=".7"/><path d="M10 22h22v14c0 8-22 8-22 0z" fill="url(#azure)"/><path d="M10 10l-4-4M32 16c10-2 10 14 0 14M24 16h8M27 24h5M24 32h8"/><path d="M40 34c4 5 4 10 0 10s-4-5 0-10z" fill="url(#azure)"/>',
  twinflute: '<path d="M4 34L34 4l6 6L10 40z" fill="url(#woodlight)"/><path d="M14 44L44 14l0 0-5-5L9 39z" fill="url(#wood)"/><path d="M17 27l1 1M23 21l1 1M29 15l1 1M24 32l1 1M30 26l1 1M36 20l1 1" stroke-width="4"/><path d="M36 34c6 0 8 4 6 9" stroke="#3a78cf"/>',
  portcushion: '<path d="M6 16c12 4 24 4 36 0 4 6 4 14 0 22-12-4-24-4-36 0-4-8-4-16 0-22z" fill="url(#mint)"/><path d="M6 16l36 22M42 16L6 38" stroke="#23809a"/><circle cx="24" cy="27" r="5" fill="url(#coral)"/><path d="M6 16l-3-5M42 16l3-5M6 38l-3 5M42 38l3 5"/>',
  lightpin: '<path d="M6 38c10 6 26 4 34-6" stroke-width="4"/><path d="M6 38L38 14" stroke-width="3"/><path d="M34 4l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="url(#gold)"/><circle cx="6" cy="38" r="3" fill="url(#brass)"/>',
  sailfork: '<path d="M14 4v18c0 10 20 10 20 0V4" stroke-width="7"/><path d="M14 4v18c0 10 20 10 20 0V4" stroke="#eef2f7" stroke-width="3"/><path d="M24 30v14" stroke-width="7"/><path d="M24 30v14" stroke="#eef2f7" stroke-width="3"/><path d="M4 10c-3 4-3 8 0 12M44 10c3 4 3 8 0 12" stroke="#d95051"/>',
  heronseal: '<path d="M8 26h32v14c0 4-32 4-32 0z" fill="url(#coral)"/><path d="M8 20h32v8H8z" fill="url(#brass)"/><path d="M8 20l6-12h24l2 12z" fill="url(#paper)"/><path d="M25 18V11M25 18l-7-5M25 18l7-5M25 18v2" stroke="#d95051" stroke-width="3"/>',
  amberpost: '<path d="M14 42V16c0-14 20-14 20 0v26z" fill="url(#ember)"/><path d="M10 40h28v5H10zM10 14h28v5H10z" fill="url(#brass)"/><path d="M18 24h12" stroke-width="4"/><path d="M20 24l1-8h8l-1 8" fill="url(#paper)"/><circle cx="24" cy="33" r="3" fill="#fff3b8"/>',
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
Object.assign(POTION, {
  tidesoda: '<path d="M14 12h20v28c0 5-20 5-20 0z" fill="#fff" fill-opacity=".6"/><path d="M14 22h20v18c0 5-20 5-20 0z" fill="url(#teal)"/><path d="M12 8h24v5H12z" fill="url(#coral)"/><path d="M28 8l6-7" stroke="#d95051" stroke-width="3"/><path d="M26 24l-6 8h6l-3 7 7-9h-6z" fill="#fff3b8" stroke-width="1.500"/>',
  wisteria: '<path d="M20 4h8v14h-8z" fill="#fff" fill-opacity=".6"/><circle cx="24" cy="30" r="14" fill="url(#lilac)"/><path d="M18 2h12v5H18z" fill="url(#wood)"/><g fill="#8f7be0" stroke-width="1.500"><circle cx="19" cy="26" r="4"/><circle cx="29" cy="26" r="4"/><circle cx="24" cy="32" r="4"/><circle cx="24" cy="39" r="3"/></g>',
  snowplume: '<path d="M10 14h28L28 34v8h6v3H14v-3h6v-8z" fill="#fff" fill-opacity=".6"/><path d="M14 20h20l-7 13h-6z" fill="url(#glass)"/><path d="M24 2v12M19 5l10 6M29 5l-10 6" stroke="#5aa5e4"/><path d="M12 14h24" stroke-width="3"/>',
  ambermorn: '<path d="M12 16h24l4 12-8 16H16L8 28z" fill="url(#gold)"/><path d="M18 6h12v10H18z" fill="#fff" fill-opacity=".6"/><path d="M16 3h16v5H16z" fill="url(#wood)"/><path d="M8 28h32M16 44l4-16M32 44l-4-16M12 16l8 12M36 16l-8 12" stroke-width="1.800"/><path d="M24 20l-4 5h8z" fill="#fff3b8" stroke-width="1.500"/>',
  bluebell: '<path d="M20 6h8v8c12 6 14 20 10 30H10C6 34 8 20 20 14z" fill="#fff" fill-opacity=".6"/><path d="M10 30h28c1 5 1 10 0 14H10c-1-4-1-9 0-14z" fill="url(#cape)"/><path d="M19 3h10v5H19z" fill="url(#wood)"/><path d="M24 18c6 2 7 8 8 12l-4-1-4 3-4-3-4 1c1-4 2-10 8-12z" fill="url(#azure)"/><path d="M24 32v4"/>',
});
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
  buds: '<path d="M24 4v7"/><path d="M24 42C8 38 8 20 24 11 40 20 40 38 24 42z" fill="url(#sun)"/><path d="M12 20c7 2 11-3 12-9 1 6 5 11 12 9" fill="url(#leaf)"/><path d="M24 24v12" stroke="#e8952f"/>',
  letter: '<path d="M4 12h40v26H4z" fill="url(#paper)"/><path d="M4 12l20 16 20-16"/><circle cx="24" cy="29" r="5" fill="url(#coral)"/>',
  deck: '<path d="M8 10l20-4 6 30-20 4z" fill="url(#azure)"/><path d="M16 10h22v32H16z" fill="url(#paper)"/><path d="M22 18h10M22 24h10M22 30h6"/>',
  sound: '<path d="M6 19h9l11-10v30L15 29H6z" fill="url(#gold)"/><path d="M32 17c4 4 4 10 0 14M37 11c8 7 8 19 0 26" stroke-width="3.500"/>',
  mute: '<path d="M6 19h9l11-10v30L15 29H6z" fill="#dfe3ea"/><path d="M32 18l12 12M44 18L32 30" stroke="#a82f33" stroke-width="4"/>',
  gear: '<path d="M20 4h8l1 6 5 3 6-2 4 7-5 4v4l5 4-4 7-6-2-5 3-1 6h-8l-1-6-5-3-6 2-4-7 5-4v-4l-5-4 4-7 6 2 5-3z" fill="url(#brass)"/><circle cx="24" cy="24" r="6" fill="#fff8e7"/>',
  menu: '<path d="M8 14h32M8 24h32M8 34h32" stroke-width="4"/>',
  map: '<path d="M4 12l13-4 14 4 13-4v28l-13 4-14-4-13 4z" fill="url(#paper)"/><path d="M17 8v28M31 12v28"/><path d="M10 28l8-8 8 8 10-10" stroke="#d95051"/>',
  help: '<circle cx="24" cy="24" r="18" fill="url(#paper)"/><path d="M18 19c0-9 13-9 13 0 0 6-7 5-7 11M24 36v.1" stroke-width="4"/>',
};
export const relicIcon = id => box(RELIC[id], 'ico relic-ico');
export const potionIcon = id => box(POTION[id], 'ico');
export const nodeIcon = type => box(NODE[type], 'ico');
export const icon = name => box(UI[name], 'ico');
