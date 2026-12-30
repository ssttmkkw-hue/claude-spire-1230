// 场景矢量。逻辑画布 1600×900，地平线约 42%，远天、岛屿、主舞台、近景分层。
import { INK, decor } from './defs.js';

const cloud = (x, y, s, fill = 'cloud', o = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" opacity="${o}" fill="url(#${fill})" d="M-150 30c-30 0-40-34-8-42 0-34 44-46 64-22 14-44 82-46 96-4 28-22 70-4 66 28 40-4 48 40 14 40z"/>`;
const stripes = (y, n, r, color, o) => Array.from({ length: n }, (_, i) => {
  const x = r() * 1600, w = 60 + r() * 220;
  return `<path d="M${x.toFixed(0)} ${(y + i * 17).toFixed(0)}q${(w / 2).toFixed(0)}-7 ${w.toFixed(0)} 0" stroke="${color}" stroke-width="${(2 + r() * 3).toFixed(1)}" opacity="${o}" fill="none" stroke-linecap="round"/>`;
}).join('');
const birds = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" opacity=".55"><path d="M0 0q12-14 22 0q12-14 22 0M60 24q9-11 17 0q9-11 17 0M-40 36q8-10 15 0q8-10 15 0"/></g>`;

/** 浮岛：岩底、草皮、屋顶与风站。lit 决定窗灯是否亮起。 */
function island(x, y, s, { top = 'leaf', lit = false, mill = true } = {}) {
  const win = lit ? '#fff0a8' : '#5d7399';
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-opacity=".6">
  <path d="M-150 0c10 34 40 40 56 70 14 24 30 22 44 56 12-24 30-22 44-50 20-10 50-30 66-46 40-4 70-10 90-30z" fill="url(#stone)"/><path d="M-90 20l24 40M-20 24l10 60M60 20l-20 34" fill="none" stroke-width="2"/>
  <path d="M-164 4c20-26 60-30 96-26 50-16 150-10 218 22-60 16-250 20-314 4z" fill="url(#${top})"/>
  <path d="M-110-16v-34h44v34z" fill="url(#paper)"/><path d="M-118-48l30-26 30 26z" fill="url(#coral)"/><rect x="-96" y="-40" width="14" height="14" fill="${win}"/>
  <path d="M-52-20v-24h32v24z" fill="url(#paper)"/><path d="M-58-42l22-20 22 20z" fill="url(#azure)"/><rect x="-42" y="-37" width="11" height="10" fill="${win}"/>
  ${mill ? `<path d="M44-14l10-92h26l10 92z" fill="url(#paper)"/><path d="M50-106h34l-17-24z" fill="url(#gold)"/><rect x="60" y="-62" width="14" height="18" rx="7" fill="${win}"/>
  <g class="${lit ? 'mill' : ''}"><g fill="#fff" fill-opacity=".85"><path d="M67-98l-8-58h18zM67-98l58-8v18zM67-98l8 58H57zM67-98l-58 8v-18z"/></g><circle cx="67" cy="-98" r="6" fill="url(#gold)"/></g>` : ''}</g>`;
}

const svg = (body, cls = 'scene-art') => `<svg class="${cls}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

const sailboat = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3" stroke-opacity=".6" stroke-linejoin="round"><path d="M-40 0h84l-14 20h-56z" fill="url(#wood)"/><path d="M0-4v-84c30 16 40 46 42 78z" fill="url(#${c})"/><path d="M-6-8v-60c-22 14-28 34-30 56z" fill="url(#paper)"/><path d="M-30 30q30 8 66 0" stroke="#fff" fill="none"/></g>`;

function act1() {
  const r = decor(11);
  return svg(`<rect width="1600" height="900" fill="url(#sky1)"/><circle cx="330" cy="150" r="230" fill="url(#glow)"/><circle cx="330" cy="150" r="58" fill="url(#sun)"/>
  ${cloud(820, 110, 1.3, 'cloud', 0.8)}${cloud(1350, 170, 1.7, 'cloud', 0.85)}${cloud(80, 250, 1.4, 'cloud', 0.75)}${birds(560, 170, 1)}
  <g opacity=".62">${island(880, 316, 0.6)}${island(1180, 300, 0.42, { mill: false })}</g>
  <rect y="378" width="1600" height="522" fill="url(#sea1)"/>${stripes(392, 26, r, '#fff', 0.5)}
  <path d="M250 384l-70 260h170z" fill="#fff6cf" opacity=".28"/>
  ${island(260, 400, 0.95)}${island(1370, 392, 1.05)}${sailboat(700, 420, 0.8, 'coral')}${sailboat(1010, 456, 1.15, 'gold')}${sailboat(520, 486, 1, 'lilac')}
  ${cloud(160, 640, 2, 'cloud', 0.95)}${cloud(780, 690, 2.4, 'cloud', 0.9)}${cloud(1420, 640, 2.2, 'cloud', 0.95)}`);
}

const glassmill = (x, y, s, a) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3" stroke-opacity=".5"><path d="M-10 0l6-150h8l6 150z" fill="url(#paper)"/><g transform="rotate(${a} 0 -150)" fill="url(#glass)" fill-opacity=".8"><path d="M0-150c-30-20-34-60-14-84 20 20 26 56 14 84zM0-150c20-30 60-34 84-14-20 20-56 26-84 14zM0-150c30 20 34 60 14 84-20-20-26-56-14-84zM0-150c-20 30-60 34-84 14 20-20 56-26 84-14z"/></g><circle cy="-150" r="8" fill="url(#gold)"/></g>`;
const greenhouse = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3" stroke-opacity=".55"><path d="M0-190V-60" fill="none"/><path d="M-80 30c-4-60 30-90 80-90s84 30 80 90z" fill="url(#glass)" fill-opacity=".75"/><path d="M-50 28c4-30 20-44 30-20 8-34 34-30 34 0 14-20 34-8 36 20z" fill="url(#leaf)"/><path d="M0-60v90M-46-44c-10 20-14 44-14 74M46-44c10 20 14 44 14 74" fill="none"/><path d="M-90 30H90l-16 22H-74z" fill="url(#woodlight)"/></g>`;
const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="3" stroke-opacity=".5"><path d="M-8 0c4-40 0-60-4-80h24c-4 20-6 40 0 80z" fill="url(#wood)"/><path d="M-80-90c-14-40 24-70 50-54 10-40 74-40 80 2 34-8 54 32 30 56-20 22-140 24-160-4z" fill="url(#furpink)"/></g>`;

function act2() {
  const r = decor(29);
  const flowers = Array.from({ length: 90 }, () => { const y = 470 + r() * 400, s = 2 + (y - 440) / 60; return `<circle cx="${(r() * 1600).toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(1)}" fill="${['#fff8e7', '#ffd976', '#ff9d8c', '#e6dcff'][Math.floor(r() * 4)]}"/>`; }).join('');
  return svg(`<rect width="1600" height="900" fill="url(#sky2)"/><circle cx="380" cy="170" r="250" fill="url(#glow)"/>
  ${cloud(1100, 120, 1.7, 'cloudwarm', 0.9)}${cloud(150, 130, 1.3, 'cloudwarm', 0.9)}${cloud(640, 220, 1, 'cloudwarm', 0.8)}
  <path d="M0 400c160-80 320-60 480-20 200-70 420-60 600 0 180-50 360-50 520 0v500H0z" fill="#c9a3d4" opacity=".55"/>
  <g opacity=".7">${island(790, 300, 0.55, { top: 'furpink' })}</g>
  <path d="M0 440c220-60 460-50 700-10 260-50 600-50 900 0v470H0z" fill="url(#leaf)" opacity=".8"/>
  <path d="M0 520c300-80 560-50 800-10 300-50 560-40 800 10v390H0z" fill="url(#field2)"/>${flowers}
  ${glassmill(250, 520, 1.35, 12)}${glassmill(1420, 510, 1.5, 40)}${glassmill(980, 460, 0.8, 25)}${glassmill(560, 455, 0.7, 60)}${greenhouse(1180, 250, 0.95)}${greenhouse(480, 200, 0.7)}
  ${tree(80, 620, 1.6)}${tree(1550, 640, 1.7)}`);
}

const armillary = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none"><circle r="120" stroke="#ffe19a" stroke-width="7"/><ellipse rx="120" ry="38" stroke="#fff" stroke-width="5" transform="rotate(-24)"/><ellipse rx="120" ry="46" stroke="#e6dcff" stroke-width="6" transform="rotate(58)"/><ellipse rx="150" ry="30" stroke="#f4bc58" stroke-width="4" transform="rotate(12)"/><circle r="26" fill="url(#sun)"/><circle cx="110" cy="-46" r="9" fill="#fff"/><circle cx="-140" cy="-36" r="7" fill="#a8e6df"/></g>`;

function act3() {
  const r = decor(47);
  const stars = Array.from({ length: 70 }, () => { const x = r() * 1600, y = r() * 380, s = 2 + r() * 5; return `<path d="M${x.toFixed(0)} ${(y - s * 2).toFixed(0)}l${(s / 2).toFixed(1)} ${(s * 1.5).toFixed(1)} ${(s * 1.5).toFixed(1)} ${(s / 2).toFixed(1)}-${(s * 1.5).toFixed(1)} ${(s / 2).toFixed(1)}-${(s / 2).toFixed(1)} ${(s * 1.5).toFixed(1)}-${(s / 2).toFixed(1)}-${(s * 1.5).toFixed(1)}-${(s * 1.5).toFixed(1)}-${(s / 2).toFixed(1)} ${(s * 1.5).toFixed(1)}-${(s / 2).toFixed(1)}z" fill="#fff8d8" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`; }).join('');
  const pillar = (x, w) => `<path d="M${x} 0h${w}l60 900h-${w + 120}z" fill="#fff3c9" opacity=".2"/>`;
  return svg(`<rect width="1600" height="900" fill="url(#sky3)"/>${stars}${pillar(300, 90)}${pillar(860, 130)}${pillar(1260, 70)}
  ${armillary(1240, 200, 1.1)}${armillary(330, 160, 0.7)}${cloud(760, 200, 1.1, 'cloudviolet', 0.7)}
  <g opacity=".8">${island(780, 330, 0.62, { top: 'lilac' })}</g>
  ${cloud(200, 420, 2, 'cloudviolet', 0.8)}${cloud(1000, 430, 2.4, 'cloudviolet', 0.75)}${cloud(1500, 400, 1.8, 'cloudviolet', 0.8)}
  <path d="M0 470c200-40 400-20 560 0 260-40 560-30 1040 0v430H0z" fill="url(#mist3)"/>
  <g fill="url(#paper)" stroke="${INK}" stroke-opacity=".45" stroke-width="3"><path d="M60 620V360h34v260zM170 620V390h34v230zM40 340h184v24H40zM40 340c20-40 164-40 184 0z"/><path d="M1400 620V350h36v270zM1520 620V380h36v240zM1380 330h196v24h-196zM1380 330c22-42 174-42 196 0z"/></g>
  ${cloud(100, 650, 2.2, 'cloudviolet', 0.95)}${cloud(800, 700, 2.6, 'cloudviolet', 0.9)}${cloud(1480, 660, 2.2, 'cloudviolet', 0.95)}`);
}

export const SCENES = { 1: act1(), 2: act2(), 3: act3() };

/** 主舞台甲板，独立于远景定位，保证人物始终踩在船板上。 */
export const DECK = `<svg class="deck-art" viewBox="0 0 1600 240" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
<g stroke="${INK}" stroke-width="3"><path d="M0 34c400-30 1200-30 1600 0v220H0z" fill="url(#woodlight)"/><path d="M0 62c400-28 1200-28 1600 0M0 100c400-26 1200-26 1600 0M0 150c400-24 1200-24 1600 0M0 210c400-20 1200-20 1600 0" fill="none" stroke="#a8683f"/>
<path d="M220 26l-20 32M560 14l-10 34M900 12l4 34M1260 18l16 34M380 54l-12 36M760 46l-2 34M1120 48l12 36M1430 62l20 36" stroke="#a8683f"/></g>
<path d="M0 34c400-30 1200-30 1600 0" fill="none" stroke="#fff0cf" stroke-width="6" opacity=".8"/></svg>`;

const ROUTE = 'M-20 860C240 820 420 700 620 640S900 560 980 470 1180 330 1330 300';
/** 标题与结局共用同一机位；lit 为已亮起的风站数量。 */
export function harbor(lit = 0) {
  return svg(`<rect width="1600" height="900" fill="url(#sky1)"/><circle cx="1180" cy="180" r="330" fill="url(#glow)"/><circle cx="1180" cy="170" r="62" fill="url(#sun)"/>
  ${cloud(240, 130, 1.6, 'cloud', 0.9)}${cloud(760, 200, 1.1, 'cloud', 0.75)}${cloud(1480, 260, 1.4, 'cloud', 0.85)}${birds(900, 130, 1.1)}
  ${cloud(500, 420, 2, 'cloud', 0.7)}${cloud(1200, 470, 2.4, 'cloud', 0.8)}
  <g>${island(1370, 300, 0.62, { lit: lit > 2, top: 'lilac' })}${island(1010, 410, 0.82, { lit: lit > 1, top: 'furpink' })}${island(1330, 590, 1.15, { lit: lit > 0 })}</g>
  <path d="${ROUTE}" fill="none" stroke="#fff6cf" stroke-width="26" opacity=".45" stroke-linecap="round"/><path class="route" d="${ROUTE}" fill="none" stroke="#f4bc58" stroke-width="7" stroke-dasharray="26 18" stroke-linecap="round"/>
  <g class="ship" transform="translate(700 560)"><g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M-120 40h250c-14 44-50 66-90 70h-90c-36-6-60-30-70-70z" fill="url(#wood)"/><path d="M-124 34h260v12h-260z" fill="url(#gold)"/><path d="M8 34v-190" stroke="#94583a" stroke-width="8"/><path d="M16-150c70 16 110 80 112 168C90 6 50 6 16 18z" fill="url(#paper)"/><path d="M40-100l54 36M34-60l84 40" stroke="#e8c98f" fill="none"/><path d="M0-140C-60-110-96-60-104 14c36-12 70-12 104 0z" fill="url(#cape)"/><circle cx="66" cy="-40" r="20" fill="none" stroke="#d95051"/><path d="M54-40h24M58-48h16M58-32h16" stroke="#d95051"/>
  <path d="M8-156c20-14 40-10 52 0-16 4-34 10-52 12z" fill="url(#coral)"/><circle cx="-60" cy="70" r="10" fill="${lit ? '#fff0a8' : '#cfe9ff'}"/><circle cx="-10" cy="74" r="10" fill="${lit ? '#fff0a8' : '#cfe9ff'}"/><circle cx="40" cy="70" r="10" fill="${lit ? '#fff0a8' : '#cfe9ff'}"/></g></g>
  <path d="M0 820h1600v80H0z" fill="#e3f3f7"/>${cloud(200, 780, 3, 'cloud')}${cloud(820, 850, 3, 'cloud')}${cloud(1450, 850, 3, 'cloud')}`);
}

const small = body => `<svg class="vignette" viewBox="0 0 480 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
const st = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const kid = (x, c, flip) => `<g transform="translate(${x} 150) scale(${flip ? -1 : 1} 1)" ${st}><path d="M-26 74c-2-40 6-56 26-56s28 16 26 56z" fill="url(#${c})"/><path d="M18 34c16 0 28 6 36 16" fill="none" stroke-width="9"/><path d="M50 48c8-10 18-8 20 0-6 6-14 6-20 0z" fill="url(#leaf)"/><circle cy="-6" r="26" fill="url(#skin)"/><path d="M-27-8c0-30 54-32 54 0-14-4-24-10-30-16-4 8-14 14-24 16z" fill="#8a4f3c"/><path d="M4-4v5M15-4v5" stroke-width="4"/><path d="M4 9c4 3 8 3 11 0" fill="none"/><path d="M-20 74v12M16 74v12" stroke-width="8"/></g>`;
export const VIGNETTES = {
  twins: small(`<rect width="480" height="260" fill="url(#sky1)"/>${cloud(110, 70, 0.6)}${cloud(390, 90, 0.7)}<path d="M0 214h480v46H0z" fill="url(#woodlight)" ${st}/><path d="M80 214v46M190 214v46M300 214v46M410 214v46" stroke="#a8683f"/>
  ${kid(160, 'mint')}${kid(322, 'coral', true)}<g ${st}><path d="M204 226c-6-34 6-52 18-54h34c14 4 24 24 16 54z" fill="url(#paper)"/><path d="M216 176h46" stroke="#d95051" stroke-width="6"/><path d="M238 170c-10-30 6-52 30-46 14 6 8 24-4 20M226 166c-20-14-20-40 0-50" fill="none" stroke="#7fd3c6" stroke-width="5"/></g>`),
  rainbath: small(`<rect width="480" height="260" fill="url(#sky2)"/><path d="M20 60c140 20 300 20 440 0" fill="none" ${st}/><g ${st} fill="url(#azure)" fill-opacity=".85"><path d="M70 66h70v96c-12 10-22-8-35 0s-24 8-35-2zM170 72h76v110c-14 8-24-8-38 0s-26 8-38 0zM280 72h68v90c-12 8-22-8-34 0s-24 8-34 0z"/></g><g fill="#fff"><circle cx="90" cy="100" r="4"/><circle cx="118" cy="130" r="5"/><circle cx="196" cy="110" r="5"/><circle cx="226" cy="150" r="4"/><circle cx="308" cy="104" r="5"/><circle cx="330" cy="140" r="4"/></g>
  ${cloud(110, 236, 1, 'cloudwarm')}${cloud(330, 240, 1.2, 'cloudwarm')}<g ${st} transform="translate(404 150)"><path d="M-30 80c-4-46 6-64 28-64s34 20 32 64z" fill="url(#lilac)"/><circle cy="-6" r="25" fill="url(#skin)"/><path d="M-26-10c4-26 48-26 52 0-16-6-34-6-52 0z" fill="#fff"/><path d="M-18 8c4 26 30 26 34 0-10 6-24 6-34 0z" fill="#fff"/><path d="M-12-4v5M4-4v5" stroke-width="4"/><path d="M-26 40l-46-34" stroke="#94583a" stroke-width="5"/><circle cx="-84" cy="-4" r="17" fill="#fff" fill-opacity=".6"/></g>`),
  observatory: small(`<rect width="480" height="260" fill="url(#sky3)"/><g transform="translate(240 86) scale(.62)">${armillary(0, 0, 1)}</g><g fill="#fff8d8"><circle cx="60" cy="50" r="4"/><circle cx="110" cy="30" r="3"/><circle cx="150" cy="80" r="4"/><circle cx="340" cy="36" r="4"/><circle cx="400" cy="70" r="5"/><circle cx="440" cy="30" r="3"/></g>
  <g ${st} fill="url(#paper)"><path d="M0 200c140 40 340 40 480 0v60H0z"/><path d="M0 226c140 34 340 34 480 0" fill="none"/></g><g ${st} fill="url(#coral)"><path d="M70 176h34v36H70zM140 190h34v36h-34zM306 190h34v36h-34zM376 176h34v36h-34z"/></g><g ${st}><path d="M222 196h36v34h-36zM222 196v-34h36v34z" fill="url(#gold)"/></g>`),
  shop: small(`<rect width="480" height="260" fill="url(#sky2)"/>${cloud(90, 60, 0.7, 'cloudwarm')}${cloud(400, 50, 0.6, 'cloudwarm')}<g ${st}><path d="M80 110h320v130H80z" fill="url(#woodlight)"/><path d="M60 60h360l20 54H40z" fill="url(#paper)"/><path d="M60 60h52l-10 54H40zM164 60h50l-6 54h-54zM266 60h50l10 54h-54zM368 60h52l20 54h-60z" fill="url(#coral)"/><path d="M96 180h288v60H96z" fill="url(#wood)"/><path d="M86 170h308v14H86z" fill="url(#gold)"/>
  <circle cx="240" cy="134" r="24" fill="url(#skin)"/><path d="M214 130c2-30 50-30 52 0-16-4-36-4-52 0z" fill="url(#leaf)"/><path d="M232 136v5M248 136v5" stroke-width="4"/><path d="M234 149c4 3 8 3 12 0" fill="none"/><path d="M130 170c-10-20 0-34 14-34s24 14 14 34z" fill="url(#lilac)"/><path d="M138 136v-10h12v10" fill="url(#wood)"/><rect x="310" y="138" width="24" height="32" rx="3" fill="url(#paper)"/><rect x="340" y="134" width="24" height="36" rx="3" fill="url(#azure)"/></g>`),
  rest: small(`<rect width="480" height="260" fill="url(#sky3)"/><circle cx="370" cy="70" r="90" fill="url(#glow)"/><circle cx="370" cy="70" r="28" fill="url(#sun)"/>${cloud(110, 80, 0.8, 'cloudviolet')}${cloud(240, 250, 2, 'cloudviolet')}<g ${st}><path d="M90 60v90M390 110v50" stroke="#94583a" stroke-width="8"/><path d="M92 120c60 90 230 96 296 14-20 80-90 104-160 98-70-4-120-40-136-112z" fill="url(#mint)"/><path d="M110 150c60 60 190 66 260 14" fill="none" stroke="#fff"/><circle cx="168" cy="144" r="24" fill="url(#skin)"/><path d="M142 146c-2-32 48-36 52-6-14-2-22-6-28-12-4 10-14 16-24 18z" fill="url(#hair)"/><path d="M164 148c3 3 7 3 10 0M180 145c3 3 6 3 8 0" fill="none"/><path d="M190 162c40 22 100 26 140 6-20 40-60 52-100 46-30-6-46-26-40-52z" fill="url(#cape)"/></g>`),
  treasure: small(`<rect width="480" height="260" fill="url(#sky1)"/><circle cx="240" cy="120" r="170" fill="url(#glow)"/>${cloud(100, 90, 0.7)}${cloud(390, 80, 0.7)}<g ${st}><path d="M130 130h220v96H130z" fill="url(#paper)"/><path d="M130 130l110 66 110-66" fill="none"/><path d="M130 130l110-70 110 70-110 62z" fill="url(#gold)" fill-opacity=".85"/><circle cx="240" cy="178" r="20" fill="url(#coral)"/><path d="M232 178l6 6 11-12" fill="none" stroke="#fff"/></g>${cloud(240, 252, 1.8)}`),
};
