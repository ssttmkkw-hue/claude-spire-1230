// 全局渐变与滤镜，整页只放一份，所有内联矢量共用。
const lin = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const lin3 = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const rad = (id, a, b, o = 1) => `<radialGradient id="${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}" stop-opacity="${o}"/></radialGradient>`;

export const DEFS = `<svg class="defs" aria-hidden="true" focusable="false"><defs>
${lin3('sky1', '#6fc4ee', '#b9ecea', '#fff3d6')}${lin3('sky2', '#8ec9ee', '#ffdcc7', '#fff1cf')}${lin3('sky3', '#5a62c4', '#a99be8', '#ffd9c2')}
${lin3('sky4', '#7fcfc4', '#cdefcb', '#fff3cf')}
${lin('sea1', '#8fe0dc', '#3fa9c4')}${lin('field2', '#f7b9a4', '#e58f8a')}${lin('mist3', '#c9bdf5', '#8f8bdc')}
${lin('cloud', '#ffffff', '#dff1f6')}${lin('cloudwarm', '#fffdf5', '#ffe3cf')}${lin('cloudviolet', '#fdf6ff', '#c8bcf0')}
${lin('ink', '#35507d', '#182947')}${lin('paper', '#fffdf6', '#f6e6c4')}${lin('gold', '#ffe19a', '#eda63a')}${lin('coral', '#ff9d8c', '#d95051')}
${lin('mint', '#d2f7ee', '#7fd3c6')}${lin('azure', '#b5e0ff', '#5aa5e4')}${lin('lilac', '#e6dcff', '#a68fe6')}${lin('leaf', '#c2ec9d', '#5cae72')}
${lin('wood', '#d79a63', '#94583a')}${lin('woodlight', '#f3c993', '#c98a55')}${lin('clay', '#f0a981', '#b9603f')}${lin('stone', '#eef2f7', '#a9b8cf')}
${lin('skin', '#ffe5cf', '#f7bd9b')}${lin('hair', '#5a78b8', '#2b3f73')}${lin('cape', '#6fc0f4', '#3a78cf')}${lin('fur', '#fff4de', '#efc794')}${lin('furpink', '#ffeef0', '#f0a9b8')}
${lin('glass', '#f4fdff', '#8fd4ec')}${lin('night', '#4a4f9e', '#262b63')}${lin('teal', '#6fd6cf', '#23809a')}${lin('brass', '#ffe9ad', '#c4832f')}
${lin('rainbow', '#ff9d8c', '#8f7be0', 1, 0)}
${rad('sun', '#fffef2', '#ffc861')}<radialGradient id="glow"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#fff3c4" stop-opacity=".6"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>${rad('puff', '#ffffff', '#a9dbe8')}${rad('ember', '#fff3b8', '#ef6b3f')}${rad('pearl', '#ffffff', '#b8c8ef')}
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
</defs></svg>`;

const PARTS = new Map([...DEFS.matchAll(/<(linearGradient|radialGradient|filter) id="([\w-]+)"[\s\S]*?<\/\1>/g)].map(m => [m[2], m[0]]));
/** 取出一段矢量实际引用到的渐变，供独立图片自带。 */
export const defsFor = body => [...new Set([...body.matchAll(/url\(#([\w-]+)\)/g)].map(m => m[1]))].map(id => PARTS.get(id)).join('');

export const INK = '#182947';
/** 小型确定性序列，只供装饰使用，与玩法随机数无关。 */
export function decor(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
