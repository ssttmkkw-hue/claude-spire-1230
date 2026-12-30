// 角色与幻兽。统一左上光源，脚底落在 y=226，按部件分组供动作使用。
import { INK } from './defs.js';
import { wrap, shadow, shine } from './sprite.js';
import { FOES } from './foes.js';
import { ling } from './ling.js';

const lan = wrap(`${shadow(108, 50)}
<g class="a-tail"><path d="M92 112C60 118 34 140 14 178c14-2 22 2 26 10 10-6 20-6 28 2 6-12 16-20 30-22z" fill="url(#cape)"/>
<path d="M88 124C64 134 46 152 34 180M94 134c-14 12-22 28-26 50" fill="none" stroke="#cdeaff" stroke-width="2.5"/>
<g class="hue c1"><path d="M13 180h8.500l-1 24-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M13 180h8.500l-1 24-3.500 5-3-5z" fill="#e8584f" stroke-width="2"/></g><g class="hue c2"><path d="M21 181h8.500l-1 30-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M21 181h8.500l-1 30-3.500 5-3-5z" fill="#f2913d" stroke-width="2"/></g><g class="hue c3"><path d="M29 184h8.500l-1 24-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M29 184h8.500l-1 24-3.500 5-3-5z" fill="#f6cf4a" stroke-width="2"/></g><g class="hue c4"><path d="M37 188h8.500l-1 30-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M37 188h8.500l-1 30-3.500 5-3-5z" fill="#7ccb6a" stroke-width="2"/></g><g class="hue c5"><path d="M45 184h8.500l-1 24-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M45 184h8.500l-1 24-3.500 5-3-5z" fill="#4fc0c0" stroke-width="2"/></g><g class="hue c6"><path d="M52 182h8.500l-1 30-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M52 182h8.500l-1 30-3.500 5-3-5z" fill="#4f94e0" stroke-width="2"/></g><g class="hue c7"><path d="M59 184h8.500l-1 24-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M59 184h8.500l-1 24-3.500 5-3-5z" fill="#7d74dc" stroke-width="2"/></g><g class="hue c8"><path d="M66 187h8.500l-1 30-3.500 5-3-5z" fill="#fff" fill-opacity=".85" stroke-width="1.800"/><path class="on" d="M66 187h8.500l-1 30-3.500 5-3-5z" fill="#c46fc8" stroke-width="2"/></g><path d="M14 178c14-2 22 2 26 10 10-6 20-6 28 2" fill="none" stroke="#f4bc58" stroke-width="5"/></g>
<path d="M98 178l-6 40h-10c-6 0-8 8-2 8h30l2-46z" fill="#2f4a7d"/><path d="M120 178l6 40h24c6 0 6 8 0 8h-36l-8-46z" fill="#3c5c97"/>
<path d="M80 212h30v14H78c-4-6-2-12 2-14zM118 212h28c10 2 12 10 6 14h-36z" fill="url(#wood)"/>
<g class="a-body"><path d="M86 112c12-10 36-10 48 0l12 68c-24 12-52 12-70 2z" fill="url(#paper)"/>
<path d="M76 182c18 10 46 10 70-2l3 10c-26 14-56 14-76 2z" fill="#f4bc58"/><path d="M110 108l-4 78" fill="none" stroke-width="2"/>
<path d="M82 146c18 8 40 8 58 0l2 10c-20 9-42 9-62 0z" fill="#d9774f"/><rect x="100" y="146" width="16" height="14" rx="3" fill="url(#gold)"/>
<path d="M82 112c14 18 40 20 56 0l4 14c-20 18-46 18-64 0z" fill="url(#cape)"/><circle cx="110" cy="126" r="6" fill="url(#gold)"/></g>
<g class="a-head"><path d="M76 74c-14 8-22 20-22 34 8-8 18-10 28-8z" fill="url(#hair)"/>
<circle cx="110" cy="78" r="34" fill="url(#skin)"/>
<path d="M74 82c-4-34 20-50 42-48 20 2 32 16 30 34-12-2-22-8-28-16-8 12-24 18-32 18 0 6-4 12-12 12z" fill="url(#hair)"/>
${shine('M86 52c8-8 18-11 28-10', 4, 0.45)}
<path d="M72 50c14-20 50-28 72-6 8 0 14 2 18 6-28 2-58 4-90 0z" fill="url(#cape)"/><path d="M118 32c4-16 16-24 30-22-4 6-4 10 0 14-10 0-18 4-22 10z" fill="url(#coral)"/>
<ellipse cx="118" cy="82" rx="3.6" ry="6" fill="${INK}" stroke="none"/><ellipse cx="135" cy="81" rx="3.2" ry="5.6" fill="${INK}" stroke="none"/><circle cx="119" cy="80" r="1.4" fill="#fff" stroke="none"/><circle cx="136" cy="79" r="1.3" fill="#fff" stroke="none"/>
<path d="M122 96c4 4 9 4 12 0" fill="none" stroke-width="2.5"/><ellipse cx="110" cy="93" rx="6" ry="3.5" fill="#f58f7c" opacity=".5" stroke="none"/></g>
<g class="a-arm"><path d="M132 118c14 2 26 8 36 18l-8 14c-12-8-22-12-34-14z" fill="url(#paper)"/>
<path d="M158 124l40-6-14 26 10 22-38-12c-6-10-6-20 2-30z" fill="url(#cape)"/><path d="M158 124l26 20M184 144l-28 10M184 144l14-26M184 144l10 22" fill="none" stroke="#dff2ff" stroke-width="2.5"/>
<circle cx="190" cy="142" r="8" fill="url(#skin)"/>
<path d="M196 142c10-16 14-40 4-62" fill="none" stroke="#94583a" stroke-width="5"/><path d="M200 80c-18 0-28 10-32 22 10-2 18 2 22 8 8-6 12-18 10-30z" fill="url(#rainbow)"/></g>`);

const windbun = wrap(`${shadow(110, 62)}
<g class="a-tail"><path d="M168 150c26-4 42 6 40 22-2 12-18 14-20 4 6 0 8-6 2-8-8-2-16 4-26 6z" fill="url(#mint)"/><path d="M40 178c-22 4-30 18-22 28 8 8 18 0 14-8-4 2-8-2-4-6 4-4 14-2 22-2z" fill="url(#mint)"/></g>
<g class="a-body"><path d="M36 168c-8-50 26-96 74-98 50-2 84 40 78 92-4 40-36 62-78 62-40 0-68-20-74-56z" fill="url(#puff)"/>
<path d="M110 70c-6-20 4-38 26-40 14 0 20 12 12 20-8 6-16-2-12-8-10 4-14 14-10 28z" fill="url(#mint)"/>
<path d="M60 108c-10 12-14 26-12 40M150 200c14-8 22-20 24-34" fill="none" stroke="#fff" stroke-width="6"/>
<path d="M56 190c30 16 78 16 108 0" fill="none" stroke="#6fb8c9" stroke-width="3"/>
<path d="M66 128l24 6M118 134l24-8" fill="none" stroke-width="5"/><ellipse cx="80" cy="146" rx="6" ry="9" fill="${INK}" stroke="none"/><ellipse cx="128" cy="144" rx="6" ry="9" fill="${INK}" stroke="none"/><circle cx="82" cy="143" r="2" fill="#fff" stroke="none"/><circle cx="130" cy="141" r="2" fill="#fff" stroke="none"/>
<path d="M92 164c6-6 16-6 22 0" fill="none"/><ellipse cx="62" cy="162" rx="9" ry="5" fill="#ff9d8c" opacity=".6" stroke="none"/><ellipse cx="148" cy="158" rx="9" ry="5" fill="#ff9d8c" opacity=".6" stroke="none"/></g>
<g class="a-arm"><circle cx="104" cy="194" r="20" fill="url(#brass)"/><circle cx="104" cy="194" r="13" fill="none"/><path d="M99 189h1M109 189h1M99 199h1M109 199h1" stroke-width="5"/></g>`);

const tideidol = wrap(`${shadow(112, 74)}
<path d="M70 196h34v30H62c-4-14 0-24 8-30zM120 196h34c10 8 12 18 8 30h-42z" fill="url(#clay)"/>
<g class="a-tail"><path d="M158 100c26 0 40 18 38 44l-4 34h-28l-4-38z" fill="url(#clay)"/><path d="M166 150h30M164 162h31" stroke="#ffe0bf" fill="none"/></g>
<g class="a-body"><path d="M58 96c-12 40-8 84 14 106h80c24-26 26-68 12-106-20-20-86-20-106 0z" fill="url(#clay)"/>
<path d="M54 142c12-14 22-14 30 0 8 14 20 14 28 0 8-14 20-14 28 0 8 14 18 14 30 2v18c-12 12-22 12-30-2-8-14-20-14-28 0-8 14-20 14-28 0-8-14-18-14-30 0z" fill="url(#teal)"/>
<path d="M66 188h92" stroke="#ffe0bf"/><path d="M150 108l-10 14 10 8-8 12" fill="none" stroke-width="2.5"/>${shine('M70 104c-6 10-8 20-8 30', 6, 0.4)}</g>
<g class="a-head"><path d="M72 40h78l10 50c-26 14-72 14-98 0z" fill="url(#clay)"/><path d="M62 28h98v16H62z" fill="url(#woodlight)"/><path d="M80 28V14h14v14M104 28V8h14v20M128 28V14h14v14" fill="url(#clay)"/>
<path d="M78 62h20l-4 12H82zM114 62h22l-6 12h-14z" fill="#fff3b8"/><path d="M90 86h32" stroke-width="4"/><circle cx="90" cy="68" r="3" fill="#d95051" stroke="none"/><circle cx="123" cy="68" r="3" fill="#d95051" stroke="none"/></g>
<g class="a-arm"><path d="M64 98c-28 0-44 20-44 48l2 28h34l6-34z" fill="url(#clay)"/><path d="M12 168h48v34c-10 8-38 8-48 0z" fill="url(#clay)"/><path d="M24 182v18M36 184v18M48 182v18" fill="none"/><path d="M22 146h34M22 156h34" stroke="#ffe0bf" fill="none"/></g>`);

const organship = wrap(`${shadow(170, 140)}
<g class="a-tail"><path d="M236 118V18c40 8 68 34 74 78-24 2-50 8-74 22z" fill="url(#coral)"/><path d="M240 40c26 8 44 24 54 48M240 70c18 6 32 14 40 24" fill="none" stroke="#ffe0bf"/><path d="M232 12v120" stroke="#94583a" stroke-width="7"/></g>
<g class="a-head"><path d="M96 120V54h16v66M116 120V34h16v86M136 120V20h16v100M156 120V34h16v86M176 120V54h16v66" fill="url(#brass)"/><path d="M96 54l8-8 8 8M116 34l8-8 8 8M136 20l8-8 8 8M156 34l8-8 8 8M176 54l8-8 8 8" fill="#fff3b8"/><path d="M100 96h8M120 92h8M140 88h8M160 92h8M180 96h8" stroke-width="5"/></g>
<g class="a-body"><path d="M40 128h252c14 0 20 10 14 22-16 40-50 70-96 74H122C78 218 48 190 36 150c-4-12-4-22 4-22z" fill="url(#wood)"/>
<path d="M148 128v94M166 128v96M184 128v96M202 128v96M220 128v94" stroke="#6c3a2a"/><path d="M148 128l9 94 9-94 9 96 9-96 9 96 9-96 9 94 9-94" fill="#f08f7e"/>
<path d="M36 136h270" stroke="#f4bc58" stroke-width="7"/><path d="M60 158c20 26 46 44 80 50" fill="none" stroke="#e8b27c"/></g>
<g class="a-arm"><path d="M36 136c-26 6-34 26-24 44 20 12 74 24 104 4 12-14 14-32 8-48z" fill="url(#wood)"/><path d="M16 172c30-10 72-10 100 0-12 26-76 30-100 0z" fill="#5b2140"/>
<path d="M22 172l8 12 10-15 10 15 10-16 10 16 10-15 10 14 10-13" fill="#fff8e7"/><path d="M34 192c16-8 40-8 60 0" fill="#ff9d5c" stroke="none"/>
<circle cx="78" cy="150" r="11" fill="#fff3b8"/><circle cx="75" cy="151" r="5" fill="#d95051" stroke="none"/><path d="M62 136l28 6" stroke-width="5"/></g>
<path d="M210 206c18-2 32-8 46-18" fill="none" stroke="#e8b27c"/>
<g class="p1"><path d="M80 128V70c18-38 108-46 130-6v64c-10-12-22-12-32 0-10-12-22-12-33 0-10-12-22-12-33 0-10-12-20-12-32 0z" fill="url(#lilac)"/><path d="M104 52c-4 22-4 46 0 66M138 42c-2 26-2 52 2 76M172 44c4 26 4 50 0 74" fill="none" stroke="#fff" stroke-opacity=".7"/><path d="M80 74c40-16 90-18 130-8" fill="none" stroke="#f4bc58" stroke-width="6"/></g>
<g class="p2"><path d="M88 58C60 40 44 14 48-14c26 8 44 22 52 40 2-22 14-38 34-46 14 12 20 28 18 46 12-14 28-22 48-20 4 26-6 48-26 62z" fill="url(#coral)" fill-opacity=".9"/><path d="M96 52C78 34 66 14 60-4M128 46c-2-22 0-40 6-56M166 52c8-14 16-26 26-34" fill="none" stroke="#ffe0bf"/><path d="M34 118c-18-10-24-26-20-42M22 128C6 124-6 114-10 98" fill="none" stroke="#ff9d5c" stroke-width="6"/><circle cx="78" cy="150" r="17" fill="none" stroke="#ff9d5c" stroke-width="5"/></g>`, 330);

const parasoldeer = wrap(`${shadow(116, 58)}
<g class="a-tail"><path d="M172 136c18-6 28 0 28 12-10 4-20 4-30 0z" fill="url(#furpink)"/></g>
<path d="M88 170l-6 52h12l10-50zM150 168l8 54h-12l-12-50zM104 172l2 50h12l2-50zM134 172l-2 50h-12l2-48z" fill="url(#fur)"/><path d="M80 214h16v10H78zM104 214h15v10h-15zM120 214h14v10h-14zM144 214h16v10h-14z" fill="#8a4f5c"/>
<g class="a-body"><path d="M72 138c10-20 38-24 66-20 28 2 42 14 38 32-6 26-34 32-60 30-30-2-52-18-44-42z" fill="url(#fur)"/><path d="M110 122c10 10 34 12 56 6 8 6 12 12 10 22-24 10-52 6-66-28z" fill="url(#leaf)"/><circle cx="128" cy="138" r="3" fill="#fff8e7"/><circle cx="146" cy="142" r="3" fill="#fff8e7"/></g>
<g class="a-head"><path d="M84 146c-4-20-14-34-28-44l22-14c16 10 26 28 30 44z" fill="url(#fur)"/><path d="M84 84c14-10 24-10 30-2-8 8-18 10-28 8z" fill="url(#furpink)"/>
<path d="M22 104c2-20 20-30 40-28 16 2 26 12 24 26-2 12-14 16-28 16-6 8-20 10-28 4-6-4-8-10-8-18z" fill="url(#fur)"/><ellipse cx="26" cy="108" rx="6" ry="5" fill="#8a4f5c"/><ellipse cx="52" cy="94" rx="4" ry="6" fill="${INK}" stroke="none"/><circle cx="51" cy="92" r="1.5" fill="#fff" stroke="none"/><path d="M44 84l14 4" fill="none" stroke-width="4"/>
<path d="M66 78V44" stroke="#94583a" stroke-width="6"/></g>
<g class="a-arm"><path d="M4 50C14 16 40 4 66 4s56 12 66 46c-10-6-18-6-26 0-8-8-18-8-26 0-8-8-18-8-28 0-8-6-18-6-24 0-8-6-16-6-24 0z" fill="url(#coral)"/><path d="M66 4c-12 10-16 26-14 46M66 4c12 10 16 26 14 46M66 4C44 10 30 26 28 50M66 4c22 6 36 22 40 46" fill="none" stroke="#ffe3cf" stroke-width="2.5"/><circle cx="66" cy="4" r="4" fill="url(#gold)"/>
<path d="M14 52v10M66 52v10M120 52v10" stroke-width="2"/><circle cx="14" cy="66" r="4" fill="#fff"/><circle cx="66" cy="64" r="0" /><circle cx="120" cy="66" r="4" fill="#fff"/></g>`);

const louverwarden = wrap(`${shadow(112, 62)}
<path d="M88 190h16v36H78c0-8 4-12 10-12zM122 190h16v24c8 0 12 4 12 12h-28z" fill="url(#wood)"/>
<g class="a-tail"><path d="M152 96l44 14v84l-44 4z" fill="url(#leaf)"/><path d="M152 112l44 10M152 128l44 8M152 144l44 6M152 160l44 4M152 176l44 4" stroke="#2f7a58"/></g>
<g class="a-body"><rect x="70" y="84" width="84" height="112" rx="6" fill="url(#woodlight)"/><rect x="80" y="94" width="64" height="92" fill="#38506f"/>
<path d="M80 98h64v11H80zM80 114h64v11H80zM80 130h64v11H80zM80 146h64v11H80zM80 162h64v11H80z" fill="url(#mint)"/><circle cx="98" cy="111.500" r="3" fill="#ffe19a" stroke="none"/><circle cx="128" cy="143.500" r="3" fill="#ffe19a" stroke="none"/><circle cx="110" cy="175" r="3" fill="#ffe19a" stroke="none"/></g>
<g class="a-head"><path d="M112 84V70" stroke-width="7"/><path d="M84 70l6-34h44l6 34z" fill="url(#ember)"/><path d="M78 38c8-20 60-20 68 0z" fill="url(#wood)"/><path d="M112 20V8" /><circle cx="112" cy="8" r="5" fill="url(#gold)"/><path d="M80 70h64v8H80z" fill="url(#wood)"/>
<path d="M96 50l10 4M128 50l-10 4" stroke-width="4"/><path d="M99 58v6M124 58v6" stroke-width="5"/></g>
<g class="a-arm"><path d="M70 96L22 112v84l48 4z" fill="url(#leaf)"/><path d="M70 112l-48 12M70 128l-48 10M70 144l-48 8M70 160l-48 6M70 176l-48 6" stroke="#2f7a58"/><path d="M22 112l-12-8M22 150l-14 0M22 190l-12 8" stroke-width="5"/></g>`);

const clockstag = wrap(`${shadow(168, 112)}
<g class="a-tail"><path d="M262 116c22-8 38 2 38 20-14 8-28 6-40-4z" fill="url(#leaf)"/></g>
<path d="M124 158l-10 64h16l18-60zM232 154l16 68h-16l-22-62zM150 164l4 58h15l4-56zM206 162l-2 60h-16l-2-58z" fill="url(#furpink)"/><path d="M112 212h20v14h-22zM153 212h17v14h-17zM187 212h17v14h-17zM230 212h20v14h-18z" fill="#7a4a8a"/>
<g class="a-body"><path d="M108 118c14-26 60-32 100-26 42 4 64 22 58 48-8 34-50 40-88 36-46-2-80-24-70-58z" fill="url(#furpink)"/>
<path d="M180 92c26-4 60 2 78 18 10 14 10 26 6 34-40 4-72-14-84-52z" fill="url(#leaf)"/><g fill="#fff8e7" stroke-width="2"><circle cx="206" cy="108" r="6"/><circle cx="230" cy="118" r="6"/><circle cx="246" cy="134" r="6"/></g>
<circle cx="146" cy="136" r="19" fill="url(#paper)"/><circle cx="146" cy="136" r="19" fill="none" stroke="#c4832f" stroke-width="4"/><path d="M146 136v-12M146 136l8 5"/></g>
<g class="a-head"><path d="M122 132c-8-26-24-44-42-56l24-16c26 14 42 40 48 62z" fill="url(#furpink)"/><path d="M104 62c16-8 26-6 32 4-10 6-22 6-32 2z" fill="url(#furpink)"/>
<path d="M30 92c4-24 26-36 50-32 18 2 28 14 26 30-2 14-16 18-32 18-8 10-26 12-36 4-6-4-10-12-8-20z" fill="url(#furpink)"/><ellipse cx="36" cy="98" rx="7" ry="6" fill="#7a4a8a"/><path d="M58 82c4-4 10-4 14 0" fill="none" stroke-width="4"/><path d="M56 92c8 4 18 2 24-4" fill="none" stroke="#e58f8a"/></g>
<g class="a-arm"><path d="M76 60C66 36 44 30 34 10M92 58c4-26 30-34 40-54M60 38L36 38M108 34l28 2M44 24L22 26M124 18l24-2" fill="none" stroke="#94583a" stroke-width="7"/>
<g fill="url(#leaf)" stroke-width="2"><path d="M34 38c-10-8-18-6-22 2 8 6 16 4 22-2zM136 36c10-10 20-8 24 0-8 6-18 6-24 0zM24 26c-6-10-14-10-18-4 4 8 12 8 18 4zM146 16c6-10 16-10 20-4-4 8-14 8-20 4z"/></g>
<circle cx="84" cy="34" r="22" fill="url(#coral)"/><g fill="url(#paper)" stroke-width="2"><circle cx="84" cy="34" r="14"/></g><path d="M84 34V24M84 34l7 3" stroke-width="2.500"/><g fill="#ffd976" stroke-width="2"><circle cx="34" cy="10" r="6"/><circle cx="132" cy="6" r="6"/></g></g>
<g class="p1"><path d="M84 60C58 48 56 16 84 6c28 10 26 42 0 54z" fill="url(#leaf)"/><path d="M84 8v48M84 24c-8 2-12 8-14 14M84 24c8 2 12 8 14 14" fill="none" stroke="#e9f8cf" stroke-width="2.500"/><path d="M128 124l36 24M130 150l32-28" stroke="#5cae72" stroke-width="6"/></g>
<g class="p2"><g class="a-spin"><circle cx="190" cy="66" r="54" fill="none" stroke="#f4bc58" stroke-width="6" stroke-dasharray="4 14"/><circle cx="190" cy="66" r="66" fill="none" stroke="#fff8e7" stroke-width="3"/><g fill="url(#coral)" stroke-width="2"><circle cx="190" cy="0" r="10"/><circle cx="256" cy="66" r="10"/><circle cx="190" cy="132" r="10"/><circle cx="124" cy="66" r="10"/></g><g fill="url(#gold)" stroke-width="2"><circle cx="237" cy="19" r="7"/><circle cx="237" cy="113" r="7"/><circle cx="143" cy="113" r="7"/><circle cx="143" cy="19" r="7"/></g></g><path d="M190 66V24M190 66l26 14" stroke="#c4832f" stroke-width="7"/><circle cx="190" cy="66" r="7" fill="url(#gold)"/></g>`, 310);

const glassotter = wrap(`${shadow(112, 66)}
<g class="a-tail"><path d="M158 190c30 6 46-10 44-34-2-10-14-10-14 0 0 10-10 16-26 12z" fill="url(#glass)"/></g>
<g class="a-body"><path d="M66 128c10-22 76-24 92 2 14 28 18 62 4 84-6 10-92 12-102 2-14-20-8-60 6-88z" fill="url(#glass)"/><path d="M84 146c10-10 40-10 52 2 10 20 8 44-2 56-14 6-38 6-50 0-10-16-10-40 0-58z" fill="#fff" opacity=".45" stroke="none"/>
<g><path d="M110 148l8 16 18 3-13 12 3 18-16-9-16 9 3-18-13-12 18-3z" fill="url(#gold)"/></g><path d="M72 140c-6 14-8 30-6 46" fill="none" stroke="#fff" stroke-width="6"/>
<path d="M64 214c-10 0-16 4-18 12h40v-10zM130 214h26c12 0 18 6 18 12h-44z" fill="url(#glass)"/></g>
<g class="a-head"><circle cx="66" cy="54" r="12" fill="url(#glass)"/><circle cx="142" cy="54" r="12" fill="url(#glass)"/><path d="M54 90c0-32 24-48 50-48 28 0 52 18 50 50-2 26-26 38-52 38-28 0-48-14-48-40z" fill="url(#glass)"/>${shine('M66 74c4-10 12-17 22-20', 6, 0.9)}
<ellipse cx="80" cy="86" rx="5" ry="8" fill="${INK}" stroke="none"/><ellipse cx="122" cy="86" rx="5" ry="8" fill="${INK}" stroke="none"/><circle cx="82" cy="83" r="2" fill="#fff" stroke="none"/><circle cx="124" cy="83" r="2" fill="#fff" stroke="none"/><path d="M68 72l18 4M134 72l-18 4" stroke-width="4"/>
<path d="M92 100c6-6 14-6 20 0-4 6-6 8-10 8s-8-2-10-8z" fill="#5a62c4"/><path d="M102 108v6M88 114c8 6 20 6 28 0M62 104l-22-4M64 112l-20 4M142 104l22-4M140 112l20 4" fill="none" stroke-width="2.500"/></g>
<g class="a-arm"><path d="M74 140c-22-2-40 8-52 26 8 10 18 10 26 4 6 4 14 2 22-6z" fill="url(#glass)"/><path d="M22 166l-10 2M26 173l-8 7M34 176l-3 9" stroke-width="4"/></g>
<path d="M146 146c14 6 20 20 14 34-10 0-18-6-20-16z" fill="url(#glass)"/>`);

const seat = (a, c) => { const r = (a * Math.PI) / 180, x = 125 + 86 * Math.cos(r), y = 112 + 86 * Math.sin(r); return `<g><path d="M${x - 14} ${y + 2}h28l-4 16h-20z" fill="url(#${c})"/><path d="M${x - 15} ${y + 2}c2-14 28-14 30 0z" fill="url(#paper)"/></g>`; };
const skyferry = wrap(`${shadow(125, 88)}
<path d="M125 112L74 222M125 112l51 110" stroke="#5a4a8a" stroke-width="12"/><path d="M60 214h130v12H60z" fill="url(#night)"/>
<g class="a-spin"><circle cx="125" cy="112" r="86" fill="#fff" fill-opacity=".18" stroke="url(#brass)" stroke-width="11"/><circle cx="125" cy="112" r="92" fill="none" stroke-width="2"/><circle cx="125" cy="112" r="80" fill="none" stroke-width="2"/><circle cx="125" cy="112" r="54" fill="none" stroke="#a68fe6" stroke-width="6"/>
<path d="M39 112h172M125 26v172M64 51l122 122M186 51L64 173" stroke="#c4832f" stroke-width="4"/></g>
<g class="a-tail">${seat(0, 'azure') + seat(45, 'mint') + seat(90, 'coral') + seat(135, 'lilac')}</g><g class="a-head">${seat(225, 'coral') + seat(270, 'gold') + seat(315, 'lilac')}</g>
<g class="a-arm">${seat(180, 'gold')}<path d="M24 118L4 124l18 8" fill="url(#coral)"/></g>
<g class="a-body"><circle cx="125" cy="112" r="32" fill="url(#night)"/><circle cx="125" cy="112" r="32" fill="none" stroke="#f4bc58" stroke-width="4"/><circle cx="115" cy="110" r="13" fill="#fffbe0"/><circle cx="111" cy="111" r="6" fill="#d95051" stroke="none"/><path d="M98 96l28 4" stroke-width="6"/><path d="M108 132c8-4 16-4 22 0" fill="none" stroke="#ffe19a"/></g>`, 250);

const sunloom = wrap(`${shadow(170, 136)}
<g class="a-tail"><path d="M286 40h22v176h-22zM30 40h22v176H30z" fill="url(#night)"/><path d="M20 210h42v16H20zM276 210h42v16h-42z" fill="url(#brass)"/><circle cx="41" cy="36" r="13" fill="url(#brass)"/><circle cx="297" cy="36" r="13" fill="url(#brass)"/></g>
<path d="M30 60h278v14H30z" fill="url(#brass)"/><path d="M30 176h278v14H30z" fill="url(#brass)"/>
<g stroke="#fff3c9" stroke-width="2.500">${Array.from({ length: 21 }, (_, i) => `<path d="M${62 + i * 11} 74V176"/>`).join('')}</g>
<path d="M62 190h220l-14 32c-10-8-18-8-26 0-10-8-20-8-30 0-10-8-20-8-30 0-10-8-20-8-30 0-10-8-18-8-28 0-8-8-18-8-28 0-8-8-16-8-22 0z" fill="url(#lilac)"/><path d="M66 200h210M72 210h198" stroke="#f4bc58" fill="none"/>
<g class="a-spin"><g fill="url(#gold)">${Array.from({ length: 12 }, (_, i) => `<path d="M160 60l10-24 10 24z" transform="rotate(${i * 30} 170 122)"/>`).join('')}</g></g>
<g class="a-body"><circle cx="170" cy="122" r="54" fill="url(#sun)"/><circle cx="170" cy="122" r="44" fill="none" stroke="#e8952f" stroke-width="2"/></g>
<g class="a-head"><path d="M136 116c8-12 20-12 28 0-8 10-20 10-28 0zM178 116c8-12 20-12 28 0-8 10-20 10-28 0z" fill="#fff"/><circle cx="149" cy="115" r="5.500" fill="#5b2140" stroke="none"/><circle cx="191" cy="115" r="5.500" fill="#5b2140" stroke="none"/><path d="M132 98l30 6M208 98l-30 6" stroke-width="5"/><path d="M150 146c12 8 28 8 40 0" fill="none" stroke-width="4"/></g>
<g class="p1"><path d="M54 70h84c-8 40-26 84-46 124-14-10-24-8-38 0z" fill="url(#night)"/><path d="M286 70h-84c8 40 26 84 46 124 14-10 24-8 38 0z" fill="url(#night)"/><path d="M76 74c-2 40-6 78-12 110M106 74c-6 40-16 76-28 108M264 74c2 40 6 78 12 110M234 74c6 40 16 76 28 108" fill="none" stroke="#8f8bdc" stroke-width="2.500"/><g fill="#fff3b8" stroke="none"><path d="M84 104l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM70 150l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM256 100l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM270 152l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g></g>
<g class="p2" fill="none"><g class="a-spin"><g stroke="#ffe08a" stroke-width="7">${Array.from({ length: 16 }, (_, i) => `<path d="M170 ${i % 2 ? 26 : 12}V40" transform="rotate(${i * 22.5} 170 122)"/>`).join('')}</g><circle cx="170" cy="122" r="80" stroke="#fff8d8" stroke-width="4" stroke-dasharray="20 12"/></g><path d="M128 100l34 8M212 100l-34 8" stroke="#d95051" stroke-width="7"/></g>
<g class="a-arm"><path d="M62 128C40 118 18 124 6 142" fill="none" stroke="#5a4a8a" stroke-width="9"/><path d="M-2 138l24-12 8 26-26 8z" fill="url(#coral)"/><path d="M18 142c30 18 70 10 100-14" fill="none" stroke="#d95051" stroke-width="2.500"/></g>`, 340);

/** 各部件的旋转轴，写在各自画布坐标里：颈、肩、尾根与着地点。动作只绕这些点转，脚底不会离地。 */
export const PIVOTS = {
  lan: { head: [110, 110], arm: [138, 126], tail: [92, 116], body: [110, 186] }, ling: { head: [110, 108], arm: [140, 126], tail: [76, 110], body: [110, 192] },
  windbun: { tail: [168, 160], body: [110, 226], arm: [104, 194] }, saltconch: { tail: [150, 210], head: [66, 200], arm: [46, 190], body: [140, 206] },
  foldfinch: { tail: [150, 150], head: [84, 134], arm: [112, 136], body: [108, 198] }, bellorb: { tail: [110, 76], body: [110, 220], head: [110, 150], arm: [110, 180] },
  tideidol: { head: [111, 92], arm: [60, 108], tail: [160, 108], body: [112, 202] }, mistbeak: { tail: [160, 100], head: [100, 114], arm: [120, 180], body: [120, 180] },
  organship: { head: [144, 122], arm: [108, 150], tail: [236, 118], body: [170, 222] }, parasoldeer: { head: [90, 146], arm: [66, 78], tail: [172, 142], body: [116, 178] },
  jadebox: { tail: [172, 140], head: [112, 132], arm: [112, 132], body: [112, 210] }, dewweaver: { tail: [150, 190], head: [90, 150], arm: [60, 158], body: [130, 206] },
  nightbloom: { tail: [112, 216], body: [112, 84], head: [110, 150], arm: [58, 128] }, louverwarden: { tail: [152, 140], arm: [70, 140], head: [112, 84], body: [112, 196] },
  hangbloom: { tail: [116, 0], body: [116, 46], head: [116, 130], arm: [116, 138] }, clockstag: { tail: [262, 124], head: [112, 130], arm: [84, 60], body: [170, 180] },
  glassotter: { tail: [158, 196], head: [104, 124], arm: [76, 150], body: [112, 214] }, daysketcher: { tail: [150, 110], head: [114, 118], arm: [84, 128], body: [114, 128] },
  lightfin: { tail: [168, 140], head: [80, 140], arm: [90, 130], body: [100, 140] }, silkmoth: { tail: [124, 130], arm: [96, 130], body: [110, 160], head: [110, 110] },
  skyferry: { tail: [125, 112], head: [125, 112], arm: [125, 112], body: [125, 112] }, bookwhale: { tail: [252, 150], head: [140, 150], arm: [84, 190], body: [140, 222] },
  sunloom: { tail: [170, 216], head: [170, 122], arm: [62, 128], body: [170, 122] },
};
const jointed = all => Object.fromEntries(Object.entries(all).map(([id, svg]) => [id, svg.replace(/<g class="a-(head|arm|tail|body)">/g, (m, k) => `<g class="a-${k}" style="transform-origin:${PIVOTS[id][k][0]}px ${PIVOTS[id][k][1]}px">`)]));

export const ACTORS = jointed({ lan, ling, windbun, tideidol, organship, parasoldeer, louverwarden, clockstag, glassotter, skyferry, sunloom, ...FOES });
