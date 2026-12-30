// 卡图共用的笔触与小零件，画布 160×100。
import { INK } from './defs.js';

export const sky = c => `<rect width="160" height="100" fill="url(#${c})"/>`;
export const g = body => `<g stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;
export const puff = (x, y, s, f = 'cloud', o = 0.9) => `<path transform="translate(${x} ${y}) scale(${s})" fill="url(#${f})" opacity="${o}" d="M-30 6c-8 0-9-10-1-11 0-9 11-12 16-6 4-10 20-10 23 0 8-5 17 0 16 7 10 0 11 10 3 10z"/>`;
export const star = (x, y, r, f = '#fff3b8') => `<path fill="${f}" d="M${x} ${y - r}l${r * 0.28} ${r * 0.72} ${r * 0.72} ${r * 0.28}-${r * 0.72} ${r * 0.28}-${r * 0.28} ${r * 0.72}-${r * 0.28}-${r * 0.72}-${r * 0.72}-${r * 0.28} ${r * 0.72}-${r * 0.28}z"/>`;
export const speed = d => `<path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>`;
/** 叶片，叶柄在原点，叶尖朝右上。 */
export const leaf = (x, y, s = 1, turn = 0, f = 'leaf') => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 0C4-16 20-22 38-14 30 2 14 8 0 0z" fill="url(#${f})"/><path d="M0 0C12-4 24-8 34-12" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2"/></g>`;
/** 五瓣花，圆心为原点。 */
export const flower = (x, y, s = 1, f = 'furpink', core = 'gold') => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0-3C-9-8-8-20 0-22 8-20 9-8 0-3z" fill="url(#${f})"/>`).join('')}<circle r="5" fill="url(#${core})"/></g>`;
export const drop = (x, y, s = 1, f = 'glass') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-14C7-4 10 1 10 5a10 10 0 0 1-20 0C-10 1-7-4 0-14z" fill="url(#${f})"/><path d="M-5 5c0 3 2 5 4 6" fill="none" stroke="#fff" stroke-width="2.500"/></g>`;
/** 芽灯：花苞形的小灯，挂点在原点。 */
export const budlamp = (x, y, s = 1, f = 'sun') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v6" fill="none"/><path d="M0 30C-14 26-14 12 0 6 14 12 14 26 0 30z" fill="url(#${f})"/><path d="M-10 13C-4 14-1 10 0 6 1 10 4 14 10 13" fill="url(#leaf)"/><path d="M0 30v5" fill="none"/></g>`;
