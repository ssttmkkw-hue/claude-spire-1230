// 角色与幻兽共用的画框、投影与高光。
import { INK } from './defs.js';

export const wrap = (body, w = 220) => `<svg viewBox="0 0 ${w} 240" class="sprite" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
export const shadow = (cx, rx) => `<ellipse cx="${cx}" cy="227" rx="${rx}" ry="8" fill="${INK}" opacity=".22" stroke="none"/>`;
export const shine = (d, w = 5, o = 0.7) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" opacity="${o}"/>`;
