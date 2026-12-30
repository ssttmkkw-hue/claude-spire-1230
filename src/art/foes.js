// 第 2 轮加入的幻兽。画法与 actors.js 相同：左上光源，脚底落在 y=226，面朝左。
import { INK } from './defs.js';
import { wrap, shadow, shine } from './sprite.js';

const eye = (x, y, rx = 5, ry = 7) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${INK}" stroke="none"/><circle cx="${x + 1}" cy="${y - 2.5}" r="1.8" fill="#fff" stroke="none"/>`;

const saltconch = wrap(`${shadow(112, 72)}
<g class="a-tail"><path d="M150 206c18 0 30 6 34 20h-40zM120 210c14 0 22 6 24 16h-34z" fill="url(#coral)"/></g>
<g class="a-body"><path d="M70 150c0-62 40-104 86-96 40 8 58 48 48 88-8 38-40 66-80 66-34 0-54-22-54-58z" fill="url(#paper)"/>
<path d="M150 60c-34 4-58 32-58 72 0 28 16 50 40 50 26 0 44-22 42-48-2-22-16-36-34-34-16 2-24 16-20 30 4 10 14 14 22 8" fill="none" stroke="#e8a58c" stroke-width="9"/><path d="M150 60c-34 4-58 32-58 72 0 28 16 50 40 50 26 0 44-22 42-48-2-22-16-36-34-34-16 2-24 16-20 30 4 10 14 14 22 8" fill="none"/>
<path d="M148 56l10-26 12 28zM178 68l22-18 0 28zM198 98l26-6-14 24z" fill="url(#glass)"/><path d="M112 74l-4-24 20 14z" fill="url(#glass)"/>${shine('M86 128c2-22 12-40 28-50', 6, 0.8)}
<g fill="#fff" stroke="none"><circle cx="188" cy="128" r="4"/><circle cx="178" cy="160" r="3"/><circle cx="150" cy="190" r="4"/></g></g>
<g class="a-head"><path d="M34 168c0-18 18-30 40-28 18 2 28 16 26 36-2 22-14 40-36 40-20 0-32-22-30-48z" fill="url(#coral)"/><path d="M50 146l-6-34M72 142l2-30" stroke-width="5"/><circle cx="43" cy="106" r="11" fill="#fff"/><circle cx="75" cy="106" r="11" fill="#fff"/><circle cx="40" cy="107" r="5" fill="${INK}" stroke="none"/><circle cx="72" cy="107" r="5" fill="${INK}" stroke="none"/><path d="M32 96l18 2M88 96l-18 2" stroke-width="4"/><path d="M48 184c6-6 16-6 22 0" fill="none"/></g>
<g class="a-arm"><path d="M44 190c-14-4-22-14-22-28" fill="none" stroke-width="9"/><path d="M44 190c-14-4-22-14-22-28" fill="none" stroke="#e8776c" stroke-width="4"/><path d="M24 164C4 158-4 138 6 122l14 16 10-20c14 12 14 36-6 46z" fill="url(#coral)"/></g>`);

const foldfinch = wrap(`${shadow(106, 42)}
<path d="M96 184l-6 40M122 184l4 40" stroke="#c4832f" stroke-width="5"/><path d="M78 226l12-6 10 6M116 226l10-6 12 6" fill="none" stroke="#c4832f" stroke-width="5"/>
<g class="a-tail"><path d="M146 140l62-34-18 32 26 6-26 12 14 20-52-6z" fill="url(#paper)"/><path d="M156 146l44-22M158 154l36 6" fill="none" stroke="#e0b98a"/></g>
<g class="a-body"><path d="M58 140l48-34 54 26-8 44-44 22-40-20z" fill="url(#paper)"/><path d="M106 106l2 92M58 140l50 14 52-22" fill="none" stroke-width="2"/><path d="M68 164l40 34 44-22-44-22z" fill="url(#coral)"/><path d="M118 118l20 8M116 126l18 7" stroke="#d95051"/></g>
<g class="a-head"><path d="M40 108l30-34 36 10 6 34-34 24z" fill="url(#paper)"/><path d="M70 74l8 68M40 108l72 10" fill="none" stroke-width="2"/><path d="M42 100L10 116l32 10z" fill="url(#gold)"/><path d="M10 116l32 0" stroke-width="2"/><path d="M76 74l10-26 8 28 18-16-8 30z" fill="url(#azure)"/>${eye(62, 100, 5, 6)}<path d="M52 88l16 6" stroke-width="4"/></g>
<g class="a-arm"><path d="M104 138l22-74 50-18-14 26 20 2-20 18 10 10-26 10 2 14z" fill="url(#azure)"/><path d="M110 134l54-72M118 134l46-40" fill="none" stroke="#dff2ff" stroke-width="2.500"/><path d="M150 72l12 8M160 66l-6 18" stroke="#fff8e7" stroke-width="3"/></g>`);

const bellorb = wrap(`${shadow(110, 50)}
<g class="a-tail"><path d="M132 70c28-26 50-10 44 12-6 18 12 24 30 12-4 26-38 34-50 12-6-12-14-14-22-10z" fill="url(#coral)"/><path d="M92 66C74 38 50 40 48 58c0 12-14 16-26 6 0 24 28 36 44 20 8-8 16-8 24-4z" fill="url(#coral)"/></g>
<g class="a-body"><circle cx="110" cy="150" r="70" fill="url(#brass)"/><path d="M42 140c30 16 106 16 136 0M42 158c30 18 106 18 136 0" fill="none" stroke-width="2.500"/><path d="M44 148c30 18 102 18 132 0" fill="none" stroke="#d95051" stroke-width="7"/><path d="M92 82h36v-12c0-16-36-16-36 0z" fill="url(#brass)"/><circle cx="110" cy="62" r="7" fill="url(#gold)"/>${shine('M62 124c8-18 20-28 34-32', 8, 0.75)}
<path d="M76 196h68" stroke-width="9"/><circle cx="76" cy="196" r="8" fill="${INK}"/><circle cx="144" cy="196" r="8" fill="${INK}"/></g>
<g class="a-head">${eye(80, 122, 7, 9)}${eye(124, 122, 7, 9)}<path d="M66 106c6-6 14-6 20-2M116 104c8-4 14-2 20 4" fill="none" stroke-width="4"/><path d="M96 138c4 4 10 4 14 0" fill="none"/><path d="M134 132c6 6 6 14 0 18-6-4-6-12 0-18z" fill="url(#azure)" stroke-width="2"/></g>
<g class="a-arm"><path d="M20 176l-12-8M18 196H4M202 176l12-8M204 196h14" stroke="#c4832f" stroke-width="4"/></g>`);

const mistbeak = wrap(`${shadow(120, 66)}
<path d="M112 176l-4 48M144 176l8 48" stroke="#3a78cf" stroke-width="7"/><path d="M88 226l20-6 14 6M134 226l18-6 16 6" fill="none" stroke="#3a78cf" stroke-width="6"/>
<g class="a-tail"><path d="M158 88c40 6 56 44 48 92-14-10-24-8-32 4-10-12-22-12-32 0z" fill="url(#cloudviolet)"/><path d="M174 104c16 16 20 40 16 64" fill="none" stroke="#a68fe6"/></g>
<g class="a-body"><path d="M80 120c8-34 44-48 74-34 26 14 32 58 16 98-14-12-24-10-32 2-10-12-22-12-32 0-10-14-20-14-30-2-8-20-6-42 4-64z" fill="url(#cloudviolet)"/><path d="M92 128c10-20 32-28 54-22M88 152c14-14 44-18 72-8" fill="none" stroke="#a68fe6"/>
<path d="M66 122c-20 0-28 14-18 24 12 10 30 0 40-6 22 14 54 10 76-10 10-12-2-26-18-20-22 8-52 0-80 12z" fill="#fff"/><path d="M62 134c10 4 18 0 26-4" fill="none" stroke="#c8bcf0"/></g>
<g class="a-head"><path d="M96 118C72 100 74 74 92 54l24 10c-12 18-8 32 12 46z" fill="url(#lilac)"/><path d="M78 40c14-16 42-12 46 8 2 16-10 28-28 26-18 0-28-16-18-34z" fill="url(#lilac)"/><path d="M80 44C48 50 20 64-4 92c34-10 64-18 90-22z" fill="url(#gold)"/><path d="M-4 92c30-18 58-30 84-34" fill="none" stroke-width="2"/>
<path d="M112 32c16-14 36-14 50-4-14 0-20 6-24 12 12 0 20 4 24 12-18-6-32-4-44-2z" fill="url(#azure)"/><circle cx="98" cy="48" r="8" fill="#fff3b8"/><circle cx="96" cy="49" r="4" fill="${INK}" stroke="none"/><path d="M84 36l20 4" stroke-width="5"/></g>
<g class="a-arm"><path d="M60 178c-24-8-40 4-36 16 6 12 22 8 34 6 14 14 40 12 50-2 12 6 28 2 26-10-4-14-24-12-34-8-12-10-32-10-40-2z" fill="#fff" fill-opacity=".85"/></g>`);

const jadebox = wrap(`${shadow(112, 74)}
<path d="M54 206h22v20H50zM148 206h22l4 20h-26z" fill="url(#brass)"/>
<g class="a-tail"><path d="M172 120c26-12 44 0 40 22-4 18-26 16-24 2 2-8 12-6 10 2" fill="none" stroke="#2f7a58" stroke-width="8"/><path d="M186 112c4-16 16-22 28-20 0 14-12 22-28 20z" fill="url(#leaf)"/></g>
<g class="a-body"><path d="M46 132h132l-6 78H52z" fill="url(#leaf)"/><path d="M46 132h132l-1 14H47z" fill="url(#brass)"/><path d="M72 146l3 64M152 146l-3 64" stroke="#2f7a58" stroke-width="6"/><path d="M92 168h40v28H92z" fill="url(#brass)"/><circle cx="112" cy="178" r="5" fill="${INK}"/><path d="M112 180v8" stroke-width="5"/>${shine('M58 158l3 36', 6, 0.6)}</g>
<g class="a-head"><path d="M56 132c0-18 12-26 26-22 2-20 26-28 40-14 18-10 40 4 38 36z" fill="${INK}"/><circle cx="78" cy="112" r="18" fill="url(#coral)"/><circle cx="118" cy="100" r="20" fill="url(#lilac)"/><circle cx="150" cy="116" r="16" fill="url(#gold)"/><path d="M118 80c0-10 6-14 12-14M78 94c-2-8 2-12 8-14" fill="none"/>
${eye(72, 112, 4, 6)}${eye(86, 112, 4, 6)}${eye(111, 100, 5, 7)}${eye(126, 100, 5, 7)}<path d="M64 102l12 3M94 102l-10 3M102 88l12 4M136 88l-12 4" stroke-width="3.500"/><path d="M58 132l8-10 8 10 8-10 8 10 8-10 8 10 8-10 8 10 8-10 8 10 8-10 8 10" fill="#fff8e7"/></g>
<g class="a-arm"><path d="M44 128C34 78 60 36 112 34s80 40 70 92l-16-2c4-40-14-64-54-64s-60 26-54 66z" fill="url(#leaf)"/><path d="M62 90c8-24 26-36 50-36" fill="none" stroke="#e8f9c9" stroke-width="4"/><path d="M96 34l16-20 16 20z" fill="url(#brass)"/><path d="M46 150c-22-6-36 4-40 20 12 0 18 6 20 14 12-6 20-18 20-34z" fill="url(#leaf)"/></g>`);

const dewweaver = wrap(`${shadow(116, 70)}
<g class="a-tail"><circle cx="176" cy="186" r="26" fill="url(#gold)"/><path d="M196 172c14-10 24-26 18-46" fill="none" stroke="#c4832f" stroke-width="4"/><circle cx="214" cy="120" r="7" fill="url(#glass)"/></g>
<g class="a-body"><circle cx="146" cy="176" r="32" fill="url(#gold)"/><circle cx="110" cy="164" r="36" fill="url(#gold)"/><path d="M132 146c10 16 10 44 0 62M166 162c8 14 8 34 0 46" fill="none" stroke="#c4832f"/><path d="M92 206v18M112 208v18M136 206v18M156 206v18M178 210v14" stroke-width="6"/><g fill="url(#glass)" stroke-width="2"><circle cx="110" cy="122" r="9"/><circle cx="146" cy="138" r="8"/><circle cx="178" cy="156" r="7"/></g>${shine('M88 152c4-10 12-16 22-18', 6, 0.7)}</g>
<g class="a-head"><circle cx="66" cy="132" r="40" fill="url(#gold)"/><path d="M50 96C42 74 28 66 16 70M78 94c0-22 10-34 24-34" fill="none" stroke-width="4"/><circle cx="14" cy="70" r="7" fill="url(#coral)"/><circle cx="104" cy="60" r="7" fill="url(#coral)"/>${eye(48, 130, 7, 9)}${eye(80, 130, 7, 9)}<path d="M36 114l16 4M92 114l-16 4" stroke-width="4"/><path d="M58 150c4 4 10 4 14 0" fill="none"/><ellipse cx="36" cy="146" rx="7" ry="4" fill="#f58f7c" opacity=".6" stroke="none"/></g>
<g class="a-arm"><path d="M58 158C40 176 24 178 8 172M66 160c-10 24-30 36-52 34" fill="none" stroke="#fff8e7" stroke-width="3"/><path d="M4 150h20v50H4z" fill="url(#coral)"/><path d="M0 146h28v8H0zM0 196h28v8H0z" fill="url(#wood)"/><path d="M5 162h18M5 172h18M5 182h18" stroke="#fff3c9" stroke-width="2.500"/></g>`);

const nightbloom = wrap(`${shadow(110, 46)}
<g class="a-tail"><path d="M112 216c-2-30 0-50 0-74" fill="none" stroke-width="13"/><path d="M112 216c-2-30 0-50 0-74" fill="none" stroke="#5cae72" stroke-width="7"/><path d="M112 190c24-26 50-24 66-8-20 16-46 18-66 8zM110 204c-24-20-46-16-60 0 18 14 42 14 60 0z" fill="url(#leaf)"/><path d="M84 214h54l8 12H76z" fill="url(#wood)"/></g>
<g class="a-body"><path d="M112 66c-10-34 4-54 20-60 12 16 12 40 0 62zM92 74C62 54 56 28 62 12c22 6 38 26 42 52zM130 74c18-30 42-40 60-36-2 22-22 42-52 50z" fill="url(#lilac)"/><path d="M60 96c-26-4-42-20-46-36 22-6 46 4 62 24zM160 98c26 0 44-12 50-28-20-10-46-4-64 12z" fill="url(#night)"/></g>
<g class="a-head"><path d="M56 84h108c4 44-18 68-54 68s-58-24-54-68z" fill="url(#night)"/><ellipse cx="110" cy="84" rx="54" ry="16" fill="url(#ember)"/><path d="M110 82c-12-14-2-26 2-36 10 12 16 24 4 36z" fill="#fff3b8"/><path d="M76 112l16 6M144 112l-16 6" stroke="#fff3b8" stroke-width="5"/><circle cx="88" cy="124" r="5" fill="#fff3b8" stroke="none"/><circle cx="132" cy="124" r="5" fill="#fff3b8" stroke="none"/><path d="M102 136c5-4 11-4 16 0" fill="none" stroke="#fff3b8"/></g>
<g class="a-arm"><path d="M58 128c-20 4-32 16-34 34" fill="none" stroke="#5cae72" stroke-width="6"/><path d="M24 160c-14 4-20 16-16 28 14 2 26-8 26-22z" fill="url(#lilac)"/><circle cx="16" cy="198" r="4" fill="#a68fe6"/><circle cx="6" cy="208" r="3" fill="#a68fe6"/></g>`);

const hangbloom = wrap(`${shadow(116, 64)}
<g class="a-tail"><path d="M80 10c0 20-14 26-14 46M152 10c0 20 14 26 14 46M116 0v50" fill="none" stroke="#c4832f" stroke-width="5"/><path d="M52-4c20-10 108-10 128 0-14 14-114 14-128 0z" fill="url(#cloudwarm)"/></g>
<g class="a-body"><path d="M66 48h100l22 74H44z" fill="url(#clay)"/><path d="M36 118h160v20H36z" fill="url(#clay)"/><path d="M58 76h116M52 98h128" stroke="#ffe0bf" fill="none"/><path d="M70 82l8 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 8-10" fill="none" stroke="#5b8fd6" stroke-width="4"/>${shine('M74 58l-12 40', 7, 0.5)}</g>
<g class="a-head"><path d="M50 138c-18 14-24 34-14 48 12-2 20-12 22-26 2 20 12 34 28 36 6-12 4-26-6-40 12 18 28 26 38 24 6-10 2-22-8-32 16 12 36 14 48 6-2-10-10-16-24-18z" fill="url(#leaf)"/>
<g transform="translate(-24 0)"><g fill="url(#coral)"><path d="M108 144c30-6 54 8 60 34-8 24-34 34-56 26-22-10-28-44-4-60z"/></g><path d="M118 152c18-2 32 6 36 20-6 14-20 20-34 16-14-6-18-26-2-36z" fill="url(#furpink)"/><path d="M118 164l12 4M150 164l-10 4" stroke-width="4"/><path d="M124 172v4M144 172v4" stroke-width="6"/><path d="M126 184c5-4 11-4 16 0" fill="none"/></g></g>
<g class="a-arm"><path d="M48 140C30 158 20 176 22 200M184 138c16 14 24 32 22 54" fill="none" stroke="#2f7a58" stroke-width="6"/><g fill="url(#gold)"><path d="M22 194c-14 4-18 18-10 30 14 0 24-10 22-26zM206 188c14 4 18 16 12 28-14 0-24-8-22-24z"/></g><path d="M36 160l-14-4M200 156l12-6" stroke="#2f7a58" stroke-width="4"/></g>`);

const daysketcher = wrap(`${shadow(116, 76)}
<path d="M110 128L52 224M118 128l58 96M114 128v96" stroke-width="13"/><path d="M110 128L52 224M118 128l58 96M114 128v96" stroke="#d79a63" stroke-width="7"/><path d="M42 226h20M166 226h20M104 226h20" stroke-width="6"/>
<g class="a-tail"><path d="M150 96l58 8v70l-58-10z" fill="url(#paper)"/><path d="M160 112l36 6M160 124l28 4M162 154c8-20 18-20 26-4" fill="none" stroke="#3a78cf"/><circle cx="194" cy="134" r="6" fill="url(#gold)" stroke-width="2"/></g>
<g class="a-body"><path d="M84 116h60l8 20H76z" fill="url(#brass)"/><path d="M58 128a58 44 0 0 0 112 0" fill="none" stroke="#c4832f" stroke-width="6"/><path d="M66 150l8-6M88 164l5-8M114 170v-9M140 164l-5-8M162 150l-8-6" stroke-width="3"/></g>
<g class="a-head"><path d="M68 54h92v62H68z" fill="url(#night)"/><path d="M60 46h108v12H60zM62 110h104v10H62z" fill="url(#brass)"/><path d="M68 64H30l-14-10v56l14-10h38z" fill="url(#brass)"/><ellipse cx="18" cy="82" rx="11" ry="28" fill="url(#sun)"/><ellipse cx="16" cy="82" rx="5" ry="13" fill="${INK}"/><circle cx="118" cy="84" r="17" fill="url(#glass)"/><circle cx="114" cy="84" r="7" fill="${INK}"/><path d="M98 66l30 6" stroke-width="5"/><path d="M96 46l18-30 18 30z" fill="url(#coral)"/><circle cx="114" cy="14" r="7" fill="url(#gold)"/></g>
<g class="a-arm"><path d="M84 128L44 150l10 34" fill="none" stroke-width="10"/><path d="M84 128L44 150l10 34" fill="none" stroke="#a9b8cf" stroke-width="5"/><circle cx="44" cy="150" r="7" fill="url(#gold)"/><path d="M46 180l16-4 4 22-12 18-12-14z" fill="url(#paper)"/><path d="M50 206l4 10 5-9z" fill="${INK}"/></g>`);

const lightfin = wrap(`${shadow(112, 48)}
<g class="a-tail"><path d="M168 132l44-40-8 40 14 34-48-16z" fill="url(#azure)"/><path d="M176 134l24-20M178 142l24 10" fill="none" stroke="#fff"/></g>
<g class="a-body"><path d="M20 138c22-42 76-54 118-32 20 10 34 22 40 34-14 22-44 42-82 42-36 0-62-18-76-44z" fill="url(#glass)"/><path d="M26 146c30 16 100 20 144 0-16 18-42 36-74 36-32 0-56-14-70-36z" fill="url(#gold)"/><path d="M80 112c10 12 12 34 6 54M106 106c10 14 12 38 6 60M132 110c8 12 10 32 4 50" fill="none" stroke="#5aa5e4"/>${shine('M52 120c14-12 30-18 48-18', 6, 0.9)}</g>
<g class="a-head"><path d="M20 138c-8-2-12 4-8 10 4 4 12 2 16-2z" fill="url(#coral)"/>${eye(48, 132, 6, 8)}<path d="M36 118l18 4" stroke-width="4"/><path d="M66 118c8 12 8 30 0 42" fill="none"/></g>
<g class="a-arm"><path d="M84 124C82 82 108 44 160 30c-4 16-2 26 6 34-14 2-20 10-18 22-14 0-20 8-18 20-12-2-22 4-26 18z" fill="url(#azure)"/><path d="M94 116c6-34 26-58 54-76M106 116c8-22 22-36 42-46" fill="none" stroke="#fff" stroke-width="2.500"/><path d="M88 158c4 22 18 36 40 40-2-12 2-22 12-26-14-10-32-16-52-14z" fill="url(#azure)"/></g>
<g stroke="#ffd976" stroke-width="4"><path d="M60 208v10M96 204v14M140 210v8"/></g>`);

const silkmoth = wrap(`${shadow(112, 44)}
<g class="a-tail"><path d="M124 104c18-52 64-76 90-60 12 40-14 84-74 96z" fill="url(#pearl)"/><path d="M124 140c36-6 66 10 72 40-26 18-60 4-76-22z" fill="url(#lilac)"/><circle cx="178" cy="80" r="17" fill="url(#sun)"/><path d="M182 65a16 16 0 1 0 8 26 14 14 0 0 1-8-26z" fill="url(#night)" stroke-width="2"/><circle cx="168" cy="168" r="7" fill="url(#gold)" stroke-width="2"/></g>
<g class="a-arm"><path d="M96 104C78 52 32 28 6 44c-12 40 14 84 74 96z" fill="url(#pearl)"/><path d="M96 140c-36-6-66 10-72 40 26 18 60 4 76-22z" fill="url(#lilac)"/><circle cx="42" cy="80" r="17" fill="url(#sun)"/><path d="M46 65a16 16 0 1 0 8 26 14 14 0 0 1-8-26z" fill="url(#night)" stroke-width="2"/><circle cx="52" cy="168" r="7" fill="url(#gold)" stroke-width="2"/></g>
<g class="a-body"><path d="M92 118c4-10 32-10 36 0 6 30 4 62-18 86-22-24-24-56-18-86z" fill="url(#fur)"/><path d="M92 142c12 6 24 6 36 0M94 160c10 6 22 6 32 0M98 178c8 5 16 5 24 0" fill="none" stroke="#c98a55"/><path d="M84 116c10-14 42-14 52 0-6 14-14 10-18 6-6 8-12 8-16 0-6 6-14 6-18-6z" fill="#fff"/></g>
<g class="a-head"><circle cx="110" cy="88" r="25" fill="url(#fur)"/><path d="M98 68C90 42 74 36 62 44M122 68c8-26 24-32 36-24" fill="none" stroke-width="4"/><path d="M92 50l-10 4M86 44l-6 8M128 50l10 4M134 44l6 8" stroke-width="3"/>${eye(100, 90, 6, 8)}${eye(121, 90, 6, 8)}<path d="M90 78l12 3M132 78l-12 3" stroke-width="3.500"/></g>
<g fill="#fff3b8" stroke="none"><circle cx="60" cy="206" r="3"/><circle cx="84" cy="214" r="2.500"/><circle cx="146" cy="210" r="3"/></g>`);

const shelf = (x, y, w, cs) => cs.map((c, i) => `<path d="M${x + i * w} ${y - (i * 7) % 9}h${w - 2}v${26 + (i * 7) % 9}h-${w - 2}z" fill="url(#${c})" stroke-width="2"/>`).join('');
const bookwhale = wrap(`${shadow(160, 128)}
<g class="a-tail"><path d="M250 140c22-10 34-34 32-60-22-2-36-12-40-30 26-6 46 2 54 18 12-16 30-22 46-14-6 20-20 30-38 30 2 40-16 74-46 90z" fill="url(#cape)"/></g>
<g class="a-body"><path d="M14 142C14 86 66 52 134 54c70 2 126 40 128 92 0 46-46 76-116 76C70 222 14 192 14 142z" fill="url(#cape)"/><path d="M20 164c40 26 176 30 236 6-14 32-56 52-110 52-66 0-112-22-126-58z" fill="url(#paper)"/><path d="M60 182v26M90 190v26M206 190v22" fill="none" stroke="#e0b98a"/>
<path d="M104 84h110c10 0 16 6 16 16v66c0 8-6 12-14 12H104c-8 0-12-4-12-12V98c0-8 4-14 12-14z" fill="url(#wood)"/><path d="M100 96h122v32H100zM100 138h122v32H100z" fill="#5a3322"/>${shelf(103, 102, 13, ['coral', 'gold', 'azure', 'paper', 'leaf', 'lilac', 'coral', 'mint', 'gold'])}${shelf(103, 144, 13, ['paper', 'leaf', 'lilac', 'coral', 'gold', 'azure', 'mint', 'paper', 'coral'])}<path d="M96 128h130v7H96z" fill="url(#woodlight)"/></g>
<g class="a-head">${eye(56, 128, 7, 9)}<circle cx="57" cy="128" r="17" fill="none" stroke="#f4bc58" stroke-width="5"/><path d="M74 128h16" stroke="#f4bc58" stroke-width="4"/><path d="M38 106l26 4" stroke-width="5"/><path d="M16 158c20 8 40 8 58 0" fill="none"/><path d="M92 54c-4-20-20-24-30-18M100 54c2-22 20-28 32-20" fill="none" stroke="#5aa5e4" stroke-width="5"/><path d="M52 24h22v16H52zM122 18h22v16h-22z" fill="url(#paper)" transform="rotate(-8 90 30)"/></g>
<g class="a-arm"><path d="M84 186c-6 24-26 36-52 34 0-18 14-36 36-40z" fill="url(#cape)"/><path d="M76 192c-6 12-16 20-28 22" fill="none" stroke="#cdeaff"/></g>`, 330);

export const FOES = { saltconch, foldfinch, bellorb, mistbeak, jadebox, dewweaver, nightbloom, hangbloom, daysketcher, lightfin, silkmoth, bookwhale };
