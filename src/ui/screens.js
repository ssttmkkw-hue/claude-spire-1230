// 非战斗界面，全部由状态直接生成。
import { CHARACTERS } from '../data/cards.js';
import { ENEMIES, ENEMY_LIST } from '../data/enemies.js';
import { EVENTS } from '../data/events.js';
import { CHARTERS, NODE } from '../data/acts.js';
import { nodeById, reachable } from '../core/map.js';
import { MIN_DECK, optionBlocked, removePrice, sleepAmount, canUpgrade, charterOpen, charterMet, charterTargets } from '../core/run.js';
import { ACTORS } from '../art/actors.js';
import { harbor, SCENES, VIGNETTES } from '../art/scenes.js';
import { icon, nodeIcon, potionIcon, relicIcon } from '../art/icons.js';
import { ACTS, CARDS, POTIONS, RELICS, btn, cardHtml, charterTag, esc, relicImpact, sortDeck, topbar } from './view.js';

const frame = (run, cls, body, opts) => `<main class="screen page ${cls} act${run.act}"><div class="backdrop">${SCENES[run.act]}</div>${topbar(run, opts)}<div class="body">${body}</div></main>`;

export function title(app) {
  const saved = app.saved;
  const go = saved?.run && !saved.run.result;
  return `<main class="screen title"><div class="backdrop">${harbor(0)}</div>
    <h1><span>风寄晴屿</span><small>把今天用不上的，寄给明天</small></h1>
    <div class="ticket"><p class="no">晴邮局 · 末班夜航</p>
      ${saved?.error ? `<p class="warn">上次的航程读不出来：${esc(saved.error)}。原存档会保留到你重新出发为止。</p>` : ''}
      ${go ? `${btn('继续航程', 'continue', { cls: 'gold big' })}<p class="sub">${CHARACTERS[saved.run.char].name}，${ACTS[saved.run.act - 1].name}${saved.run.floor ? `第 ${saved.run.floor} 层` : '起点'}，生命 ${saved.run.hp}/${saved.run.maxHp}${saved.migrated ? '。旧版航程已补齐，可以接着走' : ''}</p>` : ''}
      ${btn('新的航程', 'select', { cls: go ? 'big' : 'gold big' })}
      ${saved?.run?.result ? btn('看看上次的明信片', 'continue', { cls: 'quiet' }) : ''}
      ${btn('航海小抄', 'help', { cls: 'quiet' })}
    </div></main>`;
}

export function select(app) {
  const c = CHARACTERS[app.char], r = RELICS[c.relic];
  return `<main class="screen select"><div class="backdrop">${SCENES[1]}</div>
    <div class="body"><header class="head">${btn('返回', 'title', { cls: 'quiet' })}<h1>谁来送这趟信</h1></header>
    <div class="crew" role="group" aria-label="选择送信人">${Object.values(CHARACTERS).map(k => `<button class="mate" data-do="pickChar" data-char="${k.id}" aria-pressed="${k.id === c.id}"><span class="face">${ACTORS[k.id]}</span><b>${k.name}</b><small>${k.title}</small></button>`).join('')}</div>
    <div class="dossier"><div class="portrait">${ACTORS[c.id]}</div><div class="bio">
      <h2>${c.name}<small>${c.title}</small></h2><p>${c.intro}</p>
      <ul class="facts"><li>${icon('hp')}生命 <b>${c.hp}</b></li><li>${icon('gold')}金币 <b>88</b></li><li>${icon('deck')}起始牌 <b>${c.deck.length}</b></li></ul>
      <div class="row">${relicIcon(c.relic)}<div><b>${r.name}</b><p>${r.text}</p></div></div>
      <div class="row">${icon(c.res.key)}<div><b>${c.res.name}</b><p>${c.res.text}</p></div></div>
      ${btn('查看起始牌组', 'viewStarter', { cls: 'quiet' })}
      <p class="mode"><b>顺风</b>标准难度，敌人与奖励按原定数值。</p>
      <label class="seed">航线种子<input id="seed" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(app.seedDraft)}"><small>相同种子遇到相同的随机结果。清空则随机生成。</small></label>
      ${btn('启航', 'begin', { cls: 'gold big' })}
    </div></div></div></main>`;
}

const LANE = { l: 25, m: 50, r: 75 };
export function mapPanel(run, picked, readonly) {
  const { nodes } = run.map, H = 92, open = readonly ? [] : reachable(run);
  const y = f => (10 - f) * H + 54;
  const been = new Set(run.path.filter(p => p.act === run.act).map(p => p.id));
  const next = picked ? nodeById(run.map, picked).next : [];
  const bossName = ENEMY_LIST.find(e => e.act === run.act && e.tier === 'boss').name;
  // 列位略作错落，看起来像风吹出来的航线。只影响画面。
  const x = n => LANE[n.lane] + (n.lane === 'm' ? 0 : ((n.floor * 7 + run.act * 5 + n.lane.charCodeAt(0)) % 7) - 3);
  const edges = nodes.flatMap(n => n.next.map(id => {
    const m = nodeById(run.map, id);
    const cls = been.has(n.id) && been.has(id) ? 'done' : run.at === n.id || (picked === n.id) ? 'hot' : '';
    return `<path class="${cls}" d="M${x(n)} ${y(n.floor)}C${x(n)} ${y(n.floor) - 40} ${x(m)} ${y(m.floor) + 40} ${x(m)} ${y(m.floor)}" vector-effect="non-scaling-stroke"/>`;
  })).join('');
  return `<div class="chart" style="height:${10 * H + 20}px"><svg class="winds" viewBox="0 0 100 ${10 * H + 20}" preserveAspectRatio="none" aria-hidden="true">${edges}</svg>
    ${nodes.map(n => {
    const can = open.includes(n.id), boss = n.type === 'boss' ? bossName : '';
    return `<button class="node ${n.type}${can ? ' can' : ''}${been.has(n.id) ? ' been' : ''}${run.at === n.id ? ' here' : ''}${picked === n.id ? ' picked' : ''}${next.includes(n.id) ? ' ahead' : ''}" style="left:${x(n)}%;top:${y(n.floor)}px" data-do="node" data-node="${n.id}" aria-label="第 ${n.floor} 层，${NODE[n.type].name}${boss}${can ? '，可以前往' : ''}${run.at === n.id ? '，当前位置' : ''}${run.charter?.nodes.includes(n.id) ? '，已计入委托' : ''}">${nodeIcon(n.type)}<span>${boss || NODE[n.type].name}</span>${run.charter?.nodes.includes(n.id) ? `<i class="sealed">${icon('letter')}</i>` : ''}</button>`;
  }).join('')}
    ${Array.from({ length: 10 }, (_, i) => `<i class="floor" style="top:${y(i + 1)}px">${i + 1}</i>`).join('')}</div>`;
}

export function map(run, app) {
  const id = app.pickedNode, node = id && nodeById(run.map, id), can = id && reachable(run).includes(id), a = ACTS[run.act - 1];
  const ch = run.charter, open = charterOpen(run), pending = ch?.state === 'open' && open && !charterMet(ch);
  const info = node
    ? `<h2>${nodeIcon(node.type)}第 ${node.floor} 层 · ${NODE[node.type].name}</h2><p>${NODE[node.type].hint}</p>
      <p class="after">${node.next.length ? `之后可到：${node.next.map(n => NODE[nodeById(run.map, n).type].name).join('、')}` : '这是本幕的终点'}</p>
      ${can && pending ? `<p class="outlook ${charterOpen(run, [id]) ? 'yes' : 'no'}">${charterOpen(run, [id]) ? `走这里，${CHARTERS[ch.kind].name}委托仍能完成` : `走这里就赶不上${CHARTERS[ch.kind].name}委托了`}</p>` : ''}
      ${can ? btn('驶向这里', 'travel', { cls: 'gold big' }) : `<p class="dimtext">${run.path.some(p => p.id === id) ? '已经走过。' : '从现在的位置还到不了。'}</p>`}`
    : `<h2>${a.name}</h2><p>${a.line}</p><p class="after">选一个亮起的落脚点，看清后续再出发。启航后不能回头。</p>`;
  return frame(run, 'mapscreen', `<div class="maplayout"><div class="scroller" tabindex="-1">${mapPanel(run, id)}</div><aside class="panel mapinfo" aria-live="polite">${info}${charterTag(run, open)}</aside></div>`, { map: false });
}

/** 每幕开始先看海图，再从两封委托里选一封。 */
export function charter(run) {
  const a = ACTS[run.act - 1], elites = run.map.nodes.filter(n => n.type === 'elite').length;
  return frame(run, 'mapscreen choosing', `<div class="maplayout"><div class="scroller" tabindex="-1">${mapPanel(run, null, true)}</div><aside class="panel mapinfo letters"><h2>${a.name}的两封委托</h2><p>${a.line}先看看海图，再选一封带上。没完成也不会受罚。</p>
    ${Object.values(CHARTERS).map(c => `<button class="letter ${c.id}" data-do="charter" data-kind="${c.id}"><b>${c.name}<small>${c.from}</small></b><q>${c.text}</q><span>${c.goal}${c.id === 'gold' ? `本幕有 ${elites} 处精英。` : ''}</span><em>${c.reward}</em></button>`).join('')}</aside></div>`, { map: false });
}

/** 第 9 层先交付委托，再决定怎么休息。 */
export function delivery(run) {
  const ch = run.charter, def = CHARTERS[ch.kind], ready = ch.state === 'ready';
  const text = ch.state === 'missed' ? `收信的窗口亮着灯，可是${def.name}上的事还没有做完（${ch.nodes.length}/${def.need}）。窗里的人摆摆手：“平安就好。”没有报酬，也没有损失。`
    : ready ? `守灯人拆开${def.name}，点了点头，从抽屉里取出一小罐金粉：“挑一张你最顺手的，我替你描。”`
      : ch.card ? `金粉沿着纸纹化开，“${CARDS[ch.card].name}”升级了。`
        : ch.kind === 'gold' ? `守灯人翻了翻你的牌，没有可以再描金的，便数出 ${ch.gold} 金递给你。` : `窗里的人把两枚邮戳对着灯看了又看，数出 ${ch.gold} 金：“都准时到了。”`;
  return frame(run, 'delivery', `<div class="panel"><div class="hero-art">${VIGNETTES.delivery}</div><header class="head"><h1>${ch.state === 'missed' ? '委托没赶上' : '委托送达'}</h1></header><p class="echo">${text}</p>
    <footer>${ready ? btn(`选一张牌升级（可选 ${charterTargets(run).length} 张）`, 'deliver', { cls: 'gold big' }) : btn('去吊床那边', 'leaveDelivery', { cls: 'gold big' })}</footer></div>`);
}

export function reward(run) {
  const r = run.reward;
  const rows = [`<div class="gain">${icon('gold')}<b>得到 ${r.gold} 金</b>${r.relicGold ? `<small>遗物已集齐，其中 ${r.relicGold} 金为补偿</small>` : ''}</div>`];
  if (r.relics.length) {
    rows.push(`<section><h2>${r.kind === 'boss' ? '选一件航标遗物' : '精英留下的遗物'}</h2><div class="choices">${r.relics.map((id, i) => `<button class="pick" data-do="takeRelic" data-index="${i}">${relicIcon(id)}<b>${RELICS[id].name}</b><span>${RELICS[id].text}</span>${relicImpact(run, id) ? `<span class="impact">${relicImpact(run, id)}</span>` : ''}</button>`).join('')}</div></section>`);
  } else if (r.relicDone) rows.push(`<p class="tick">已收下“${RELICS[r.relicDone].name}”</p>`);
  if (r.potion) {
    const full = !run.potions.includes(null);
    rows.push(`<section><h2>一瓶药水</h2><div class="choices"><button class="pick" data-do="takePotion">${potionIcon(r.potion)}<b>${POTIONS[r.potion].name}</b><span>${POTIONS[r.potion].text}${full ? '<br>药水槽已满，需要换掉一瓶。' : ''}</span></button></div></section>`);
  } else if (r.potionDone) rows.push(`<p class="tick">已收下“${POTIONS[r.potionDone].name}”</p>`);
  if (r.cards) {
    rows.push(`<section><h2>${r.kind === 'boss' ? '选一张稀有牌' : '选一张牌加入牌组'}</h2><div class="cards">${r.cards.map((c, i) => cardHtml(c, `data-do="takeCard" data-index="${i}"`)).join('')}</div>${btn('一张也不拿', 'skipCard', { cls: 'quiet' })}</section>`);
  } else rows.push(`<p class="tick">${r.cardDone === 'skip' ? '没有拿牌，牌组保持精简' : `“${CARDS[r.cardDone].name}”已加入牌组`}</p>`);
  const left = !!(r.cards || r.relics.length || r.potion);
  return frame(run, 'reward', `<div class="panel wide"><header class="head"><h1>${r.kind === 'boss' ? `${ACTS[run.act - 1].station}重新转动` : '拦路的幻兽退开了'}</h1></header>${rows.join('')}<footer>${btn('本场战斗记录', 'log', { cls: 'quiet' })}${btn(left ? '离开，剩下的不要了' : '继续航行', 'leaveReward', { cls: left ? '' : 'gold big' })}</footer></div>`);
}

const price = (run, item) => `<span class="price${run.gold < item.price ? ' poor' : ''}">${icon('gold')}${item.price}${item.sale ? '<i>七折</i>' : ''}</span>`;
const shopWhy = (run, item) => (item.sold ? '已售出' : run.gold < item.price ? `还差 ${item.price - run.gold} 金` : null);

export function shop(run) {
  const s = run.shop;
  const removeWhy = s.removed ? '本店已删过一张' : run.deck.length <= MIN_DECK ? `牌组至少保留 ${MIN_DECK} 张` : run.gold < removePrice(run) ? `还差 ${removePrice(run) - run.gold} 金` : null;
  const good = (item, act, i, ico, def) => {
    const why = item.id ? shopWhy(run, item) : '售罄';
    return `<button class="pick" data-do="${act}" data-index="${i}" ${why ? 'disabled' : ''}>${item.id ? `${ico(item.id)}<b>${def[item.id].name}</b><span>${def[item.id].text}</span>` : `${icon('letter')}<b>空货架</b><span>这类遗物已经售罄</span>`}${item.id ? price(run, item) : ''}${why ? `<em>${why}</em>` : ''}</button>`;
  };
  return frame(run, 'shop', `<div class="panel wide"><div class="hero-art">${VIGNETTES.shop}</div><header class="head"><h1>云缝杂货铺</h1><p>“信不收钱，别的都收。慢慢看。”</p></header>
    <section><h2>卡牌</h2><div class="cards">${s.cards.map((c, i) => { const why = shopWhy(run, c); return `<div class="ware${c.sold ? ' sold' : ''}">${cardHtml({ id: c.id, up: false }, `data-do="buyCard" data-index="${i}"`, { disabled: why })}${price(run, c)}${why ? `<em>${why}</em>` : ''}</div>`; }).join('')}</div></section>
    <section><h2>遗物与药水</h2><div class="choices">${s.relics.map((r, i) => good(r, 'buyRelic', i, relicIcon, RELICS)).join('')}${s.potions.map((p, i) => good(p, 'buyPotion', i, potionIcon, POTIONS)).join('')}
    <button class="pick" data-do="removeCard" ${removeWhy ? 'disabled' : ''}>${icon('deck')}<b>删掉一张牌</b><span>从牌组里永久移除。以后每次删牌加价 20 金。</span>${price(run, { price: removePrice(run) })}${removeWhy ? `<em>${removeWhy}</em>` : ''}</button></div></section>
    <footer>${btn('离开杂货铺', 'leaveShop', { cls: 'gold big' })}</footer></div>`);
}

export function rest(run) {
  const n = sleepAmount(run), done = run.rest.done, can = run.deck.some(canUpgrade);
  const body = done
    ? `<p class="echo">${done.type === 'sleep' ? `你睡了很沉的一觉，回复 ${done.n} 生命。` : `金粉沿着纸纹化开，“${CARDS[done.id].name}”升级了。`}</p><footer>${btn('继续航行', 'leaveRest', { cls: 'gold big' })}</footer>`
    : `<p>吊床在两朵云之间轻轻晃。船灯够亮，也可以趁现在给一封旧信描上金边。</p>
      <div class="choices"><button class="pick" data-do="sleep" ${n ? '' : 'disabled'}>${icon('hp')}<b>安睡</b><span>${n ? `回复 ${n} 生命，${run.hp} → ${run.hp + n}` : '生命已满，不需要安睡'}</span></button>
      <button class="pick" data-do="forge" ${can ? '' : 'disabled'}>${icon('letter')}<b>描金</b><span>${can ? '永久升级一张牌，确认前可以看到前后差别' : '没有可以升级的牌'}</span></button></div>
      ${!n && !can ? `<footer>${btn('离开', 'leaveRest', { cls: 'gold big' })}</footer>` : ''}`;
  return frame(run, 'rest', `<div class="panel"><div class="hero-art">${VIGNETTES.rest}</div><header class="head"><h1>云间吊床</h1></header>${body}</div>`);
}

export function event(run) {
  const e = run.event, def = EVENTS[e.id];
  const body = e.echo
    ? `<p class="echo">${esc(e.echo)}</p><footer>${btn('继续航行', 'leaveEvent', { cls: 'gold big' })}</footer>`
    : `${def.lines.map(l => `<p>${l}</p>`).join('')}<div class="options">${def.options.map(o => { const why = optionBlocked(run, o); return `<button class="option" data-do="option" data-option="${o.id}" ${why ? 'disabled' : ''}><b>${o.label}</b><span>${o.cost(run, e.roll)}</span>${why ? `<em>${esc(why)}</em>` : ''}</button>`; }).join('')}<button class="option leave" data-do="leaveEvent"><b>挥手告别</b><span>离开，什么也不失去</span></button></div>`;
  return frame(run, 'event', `<div class="panel"><div class="hero-art">${VIGNETTES[e.id]}</div><header class="head"><h1>${def.name}</h1></header>${body}</div>`);
}

export function interlude(run) {
  const a = ACTS[run.act - 1], old = ACTS[run.interlude.from - 1];
  return `<main class="screen interlude"><div class="backdrop">${harbor(run.interlude.from)}</div><div class="panel letterpaper"><p class="no">${old.name} → ${a.name}</p><h1>${old.station}亮了</h1><p>${old.name}的屋顶一盏接一盏地亮起来。有人站在窗边，朝你的船挥了很久的手。</p>${run.interlude.healed ? `<p>你在灯光里歇了一会儿，回复 <b>${run.interlude.healed}</b> 生命，现在 ${run.hp}/${run.maxHp}。</p>` : ''}<p>前面是${a.name}。${a.line}</p>${btn(`驶入${a.name}`, 'sail', { cls: 'gold big' })}</div></main>`;
}

const foesOf = p => p.foes.map(id => ENEMIES[id].name).join('和');

/** 明信片正文只写真实发生过的事，缺项改写为经过的战斗。 */
function postcard(run) {
  const s = run.stats, win = run.result === 'win', lines = [];
  const mem = s.memories.at(-1), top = Object.entries(s.mailed).sort((a, b) => b[1] - a[1])[0];
  const beaten = run.path.filter(p => p.turns && !(p === run.path.at(-1) && !win)).at(-1);
  if (mem) lines.push(`路过${ACTS[mem.act - 1].name}时，我${mem.text}。`);
  else if (beaten) lines.push(`在${ACTS[beaten.act - 1].name}，我送走了${foesOf(beaten)}，花了 ${beaten.turns} 个回合。`);
  if (top) lines.push(`寄给自己最多的一封是“${CARDS[top[0]].name}”，一共 ${top[1]} 次，每次都准时到了。`);
  else lines.push('这一程我没有给自己寄过信，下次想试试。');
  const deed = s.charters.at(-1);
  if (deed) lines.push(deed.ok ? `${ACTS[deed.act - 1].name}那封${CHARTERS[deed.kind].name}委托，我赶在第 9 层交到了。` : `${ACTS[deed.act - 1].name}那封${CHARTERS[deed.kind].name}委托没赶上，他们说平安就好。`);
  if (win) lines.push('悬日织梦机松开最后一根线，三座风站都转起来了。屋顶上全是灯。', '天亮以后，记得开窗。');
  else if (s.abandoned) lines.push('我在半路调了头。信还在船上，换个日子再送。');
  else if (s.lastHit) lines.push(`最后是${s.lastHit.source}拦住了我。信都还干着，请等下一班船。`);
  return lines;
}

export function over(run, meta) {
  const win = run.result === 'win', s = run.stats, last = run.path.at(-1), hit = s.lastHit;
  const mins = Math.max(1, Math.round((meta.ms || 0) / 60000));
  const damage = Object.entries(s.damage).sort((a, b) => b[1] - a[1]);
  const path = [1, 2, 3].map(n => [n, run.path.filter(p => p.act === n)]).filter(([, l]) => l.length);
  return `<main class="screen over ${win ? 'win' : 'lose'}"><div class="backdrop">${harbor(win ? 3 : run.act - 1)}</div><div class="body">
    <article class="postcard"><div class="pc-text"><p class="no">${win ? '归航明信片' : '未寄达的明信片'}</p><h1>${win ? '信都送到了' : '船先靠岸歇一歇'}</h1>${postcard(run).map(l => `<p>${esc(l)}</p>`).join('')}<p class="sign">${CHARACTERS[run.char].name}　${win ? '写于晴屿的清晨' : `写于${ACTS[run.act - 1].name}第 ${run.floor} 层`}</p></div>
      <div class="pc-side"><div class="postmark">${icon('letter')}<span>${win ? '已送达' : '待续寄'}</span></div><dl><dt>用时</dt><dd>约 ${mins} 分钟</dd><dt>走到</dt><dd>第 ${run.act} 幕第 ${run.floor} 层</dd><dt>战斗</dt><dd>胜 ${s.wins} 场</dd><dt>寄信</dt><dd>${s.mails} 次，收信 ${s.receives} 次</dd><dt>种子</dt><dd class="seedval">${esc(run.seed)}</dd></dl></div></article>
    <div class="acts">${btn('换一片云海', 'select', { cls: 'gold big' })}${btn('同一种子再来', 'retry')}${btn('回到标题', 'title', { cls: 'quiet' })}</div>
    <section class="panel wide">
      ${!win && hit ? `<h2>最后一次失血</h2><p>第 ${hit.turn} 回合，${esc(hit.source)}造成 ${hit.dmg} 点${hit.absorbed ? `，格挡吸收 ${hit.absorbed}` : ''}，失去 ${hit.lost} 生命。</p>` : ''}
      ${run.lastLog.length ? btn('最后一场战斗记录', 'log', { cls: 'quiet' }) : ''}
      <h2>失血来源</h2>${damage.length ? `<ul class="tags">${damage.map(([k, v]) => `<li>${esc(k)} <b>${v}</b></li>`).join('')}</ul>` : '<p>一滴血也没有流。</p>'}
      <h2>走过的路</h2>${path.map(([n, l]) => `<p class="trail"><b>${ACTS[n - 1].name}</b>${l.map(p => `<span title="${NODE[p.type].name}${p.foes ? `：${foesOf(p)}` : ''}">${nodeIcon(p.type)}<small>${NODE[p.type].name}</small></span>`).join('')}</p>`).join('')}
      <h2>遗物</h2><ul class="tags">${run.relics.map(r => `<li>${RELICS[r.id].name}</li>`).join('')}</ul>
      <h2>牌组 ${run.deck.length} 张</h2><div class="cards mini">${sortDeck(run.deck).map(c => cardHtml(c)).join('')}</div>
    </section></div></main>`;
}
export const lastNode = run => run.path.at(-1);
