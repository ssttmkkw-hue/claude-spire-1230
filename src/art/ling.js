// 禾铃。背着透明种匣，圆帽檐下挂六盏芽灯，亮起的盏数随战斗状态变化。
import { INK } from './defs.js';
import { wrap, shadow, shine } from './sprite.js';

const LAMPS = [[58, 60], [43, 57], [29, 52], [158, 58], [173, 54], [187, 48]];
const lamp = ([x, y], i) => `<g class="lamp l${i + 1}" transform="translate(${x} ${y})"><path d="M0-6V4" fill="none" stroke-width="2"/><path d="M0 26C-10 22-10 9 0 4 10 9 10 22 0 26z" fill="#e9efe6" stroke-width="2.2"/><g class="lit"><circle cy="15" r="19" fill="url(#glow)" stroke="none"/><path d="M0 26C-10 22-10 9 0 4 10 9 10 22 0 26z" fill="url(#sun)" stroke-width="2.2"/></g><path d="M-7 10C-3 10-1 7 0 4 1 7 3 10 7 10" fill="url(#leaf)" stroke-width="2"/></g>`;

export const ling = wrap(`${shadow(106, 52)}
<g class="a-tail"><path d="M30 108c0-10 8-16 18-16h28v96H48c-10 0-18-6-18-16z" fill="url(#glass)" fill-opacity=".75"/><path d="M28 104h52v10H28zM28 172h52v10H28z" fill="url(#wood)"/>
<path d="M52 170v-34" fill="none" stroke="#2f7a58"/><path d="M52 142c-12 0-16-8-15-15 9 0 15 5 15 15zM52 136c0-9 6-15 16-15 0 9-6 15-16 15z" fill="url(#leaf)" stroke-width="2"/><circle cx="42" cy="163" r="5" fill="url(#gold)" stroke-width="2"/><circle cx="62" cy="164" r="5" fill="url(#lilac)" stroke-width="2"/><circle cx="52" cy="121" r="5" fill="url(#furpink)" stroke-width="2"/>
${shine('M38 120v36', 4, 0.85)}<path d="M44 92c0-8 18-8 18 0" fill="none"/></g>
<path d="M92 186l-4 32h-9c-6 0-8 8-2 8h31l2-40zM118 186l4 40h31c6 0 4-8-2-8h-10l-4-32z" fill="#5a7a5c"/><path d="M78 210h31v16H76c-5-6-3-13 2-16zM119 210h28c10 2 12 11 6 16h-34z" fill="url(#clay)"/>
<g class="a-body"><path d="M84 112c12-10 40-10 52 0l22 82c-8 6-14 6-20 0-8 8-16 8-24 0-8 8-16 8-24 0-6 6-14 6-20 0z" fill="url(#paper)"/>
<path d="M84 112c-8 24-16 50-20 78 8 4 16 0 20-6 2-24 8-46 18-66zM136 112c10 22 20 50 26 78-8 4-16 0-20-6-4-24-14-48-26-66z" fill="url(#leaf)"/><path d="M80 140c-4 12-6 24-8 38M146 140c4 12 8 24 10 38" fill="none" stroke="#e9f8cf" stroke-width="2.5"/>
<path d="M88 158c14 6 32 6 46 0l3 10c-16 7-36 7-52 0z" fill="#e58f8a"/><circle cx="111" cy="166" r="7" fill="url(#gold)"/>
<path d="M82 110c14 16 44 16 58 0l6 14c-20 18-50 18-70 0z" fill="url(#mint)"/><path d="M76 124c20 18 50 18 70 0" fill="none" stroke="#fff" stroke-width="2.5"/>
<path d="M90 184h1M112 188h1M134 184h1M100 178h1M124 178h1" stroke="#a68fe6" stroke-width="5"/></g>
<g class="a-head"><path d="M80 66c-10 14-12 34-6 50 10-2 16-8 18-16zM142 66c8 12 10 26 6 40-8-2-12-6-14-12z" fill="url(#woodlight)"/>
<circle cx="110" cy="78" r="33" fill="url(#skin)"/>
<path d="M78 80c-4-26 14-36 34-36 18 0 32 10 30 32-10-2-16-8-20-14-10 10-22 16-34 16-2 2-6 4-10 2z" fill="url(#woodlight)"/>
<ellipse cx="116" cy="83" rx="3.500" ry="5.600" fill="${INK}" stroke="none"/><ellipse cx="133" cy="82" rx="3.200" ry="5.300" fill="${INK}" stroke="none"/><circle cx="117" cy="81" r="1.400" fill="#fff" stroke="none"/><circle cx="134" cy="80" r="1.300" fill="#fff" stroke="none"/>
<path d="M120 97c3 3 7 3 10 0" fill="none" stroke-width="2.500"/><ellipse cx="108" cy="93" rx="6" ry="3.500" fill="#f58f7c" opacity=".55" stroke="none"/><ellipse cx="138" cy="91" rx="4" ry="3" fill="#f58f7c" opacity=".5" stroke="none"/>
<path d="M22 52C40 34 70 28 108 28s68 6 88 18c-6 12-40 18-88 18S28 62 22 52z" fill="url(#leaf)"/><path d="M66 44c0-26 18-40 42-40s42 12 44 36c-22 10-64 12-86 4z" fill="url(#mint)"/>
<path d="M66 40c22 8 62 6 86-4l1 9c-24 10-64 12-87 4z" fill="#e58f8a"/><path d="M108 4c-2-8 2-14 10-16 2 8-2 14-10 16zM108 4c-8 0-14-4-15-11 8-1 14 3 15 11z" fill="url(#leaf)"/>
${shine('M78 28c4-9 12-14 20-16', 4, 0.6)}<path d="M36 50c20-8 46-12 72-12" fill="none" stroke="#e9f8cf" stroke-width="2.500"/></g>
${LAMPS.map(lamp).join('')}
<g class="a-arm"><path d="M134 120c14 0 26 6 36 14l-7 14c-12-6-22-8-34-8z" fill="url(#mint)"/><circle cx="170" cy="142" r="8.500" fill="url(#skin)"/>
<path d="M172 176v-46c-12-6-18-16-18-30M172 130c12-6 18-16 18-30" fill="none" stroke-width="11"/><path d="M172 176v-46c-12-6-18-16-18-30M172 130c12-6 18-16 18-30" fill="none" stroke="#c98a55" stroke-width="6"/><path d="M154 102c10 12 26 12 36 0" fill="none" stroke="#d95051"/><path d="M172 96c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13z" fill="url(#glass)" stroke-width="2.200"/><path d="M164 138c4-3 10-3 14 0" fill="none"/></g>`);
