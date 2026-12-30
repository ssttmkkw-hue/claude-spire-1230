// 航线图。节点编号为 幕-层-列，列为 l / m / r，边只连下一层。
import { choose, roll, shuffle, weighted } from './rng.js';

const LEFT = ['normal', 'event', 'shop', 'normal', 'rest', 'normal', 'event'];
const RIGHT = ['event', 'normal', 'elite', 'shop', 'normal', 'elite', 'normal'];
const LANES = ['l', 'm', 'r'];
const TYPES = ['normal', 'event', 'shop', 'rest', 'elite'];
const WEIGHTS = [40, 22, 12, 10, 16];
const TRIES = 30;
const at = lane => LANES.indexOf(lane);

/** 固定双线模板，只在随机生成连续失败时使用。 */
export function templateMap(act) {
  const id = (floor, lane) => `${act}-${floor}-${lane}`;
  const nodes = [{ id: id(1, 'm'), floor: 1, lane: 'm', type: 'normal', next: [id(2, 'l'), id(2, 'r')] }];
  for (let i = 0; i < 7; i++) {
    const floor = i + 2;
    for (const [lane, types] of [['l', LEFT], ['r', RIGHT]]) {
      const next = [floor === 8 ? id(9, 'm') : id(floor + 1, lane)];
      if (lane === 'l' && floor === 5) next.push(id(6, 'r'));
      nodes.push({ id: id(floor, lane), floor, lane, type: types[i], next });
    }
  }
  nodes.push({ id: id(9, 'm'), floor: 9, lane: 'm', type: 'rest', next: [id(10, 'm')] });
  nodes.push({ id: id(10, 'm'), floor: 10, lane: 'm', type: 'boss', next: [] });
  return { act, fixed: true, nodes };
}

export const nodeById = (map, id) => map.nodes.find(n => n.id === id);

export function reachable(run) {
  if (!run.at) return run.map.nodes.filter(n => n.floor === 1).map(n => n.id);
  return nodeById(run.map, run.at).next;
}

export function routesFrom(map, starts) {
  const byId = new Map(map.nodes.map(n => [n.id, n])), out = [];
  const walk = (node, trail) => {
    const path = [...trail, node];
    if (!node.next.length) out.push(path);
    for (const n of node.next) walk(byId.get(n), path);
  };
  starts.forEach(n => walk(n, []));
  return out;
}
export const allRoutes = map => routesFrom(map, map.nodes.filter(n => n.floor === 1));

/** 单条路线的硬约束，返回违规说明。partial 时不检查下限。 */
export function routeFault(types, floors, partial = false) {
  const n = t => types.filter(x => x === t).length;
  if (n('shop') > 2) return '商店过多';
  if (n('elite') > 2) return '精英过多';
  for (let i = 0; i < types.length; i++) {
    if (types[i] === 'elite' && floors[i] < 4) return '精英过早';
    if (i && types[i] === types[i - 1] && ['rest', 'elite'].includes(types[i])) return '相邻休息或精英';
    if (types[i] === 'rest' && floors[i] === 8) return '相邻休息或精英';
  }
  if (partial) return null;
  if (n('normal') < 3) return '普通战不足';
  if (n('shop') < 1) return '缺少商店';
  return null;
}

/** 整张图的约束，返回违规说明，正常返回 null。 */
export function mapFault(map) {
  const routes = allRoutes(map);
  for (const r of routes) {
    if (r.length !== 10) return '路线中断';
    const why = routeFault(r.map(n => n.type), r.map(n => n.floor));
    if (why) return why;
  }
  const has = (r, t) => r.some(n => n.type === t);
  if (!routes.some(r => has(r, 'elite')) || routes.every(r => has(r, 'elite'))) return '精英路线失衡';
  const used = new Set(routes.flat().map(n => n.id));
  if (used.size !== map.nodes.length) return '有到不了的节点';
  if (!routes.flat().some(n => n.type === 'event' && n.floor >= 3 && n.floor <= 7)) return '缺少事件';
  return null;
}

/** 先预留必需节点，再按权重补满一条主线（第 2 至 8 层）。 */
function mainLine(run, { elite, event }) {
  const line = Array(7).fill(null), floors = [2, 3, 4, 5, 6, 7, 8];
  const put = (type, ok) => {
    const spots = floors.filter(f => !line[f - 2] && ok(f));
    if (!spots.length) return false;
    line[choose(run, 'map', spots) - 2] = type;
    return true;
  };
  if (elite && !put('elite', f => f >= 4)) return null;
  if (event && !put('event', f => f >= 3 && f <= 7)) return null;
  if (!put('shop', () => true) || !put('normal', () => true) || !put('normal', () => true)) return null;
  for (const f of floors) {
    if (line[f - 2]) continue;
    const weights = TYPES.map((t, i) => {
      if (t === 'elite' && !elite) return 0;
      const trial = [...line];
      trial[f - 2] = t;
      return routeFault(['normal', ...trial, 'rest'].map(x => x || '-'), [1, ...floors, 9], true) ? 0 : WEIGHTS[i];
    });
    line[f - 2] = TYPES[weighted(run, 'map', weights)];
  }
  return line;
}

function attempt(run, act) {
  const id = (floor, lane) => `${act}-${floor}-${lane}`;
  const eliteLeft = roll(run, 'map', 2) === 0, eventLeft = roll(run, 'map', 2) === 0;
  const left = mainLine(run, { elite: eliteLeft, event: eventLeft });
  const right = mainLine(run, { elite: !eliteLeft, event: !eventLeft });
  if (!left || !right) return null;
  const map = { act, fixed: false, nodes: [] };
  const add = (floor, lane, type, next) => { const n = { id: id(floor, lane), floor, lane, type, next }; map.nodes.push(n); return n; };
  add(1, 'm', 'normal', [id(2, 'l'), id(2, 'r')]);
  for (let f = 2; f <= 8; f++) {
    for (const [lane, line] of [['l', left], ['r', right]]) add(f, lane, line[f - 2], [f === 8 ? id(9, 'm') : id(f + 1, lane)]);
  }
  add(9, 'm', 'rest', [id(10, 'm')]);
  add(10, 'm', 'boss', []);
  if (mapFault(map)) return null;
  const row = f => map.nodes.filter(n => n.floor === f).sort((a, b) => at(a.lane) - at(b.lane));

  // 中列节点：先接一进一出，再试类型。都不合规则就不放。
  for (let f = 2; f <= 8; f++) {
    if (roll(run, 'map', 100) >= 58) continue;
    // 上一层中列若已接到左或右，就不能再从那一侧斜插进来。
    const before = row(f - 1), mid = before.find(n => n.lane === 'm');
    const from = choose(run, 'map', f === 2 ? before : before.filter(n => n === mid || !mid?.next.includes(id(f, n.lane))));
    const node = add(f, 'm', null, [f === 8 ? id(9, 'm') : choose(run, 'map', row(f + 1)).id]);
    from.next.push(node.id);
    const left_ = TYPES.map((t, i) => [t, WEIGHTS[i]]);
    let placed = false;
    while (left_.length && !placed) {
      const i = weighted(run, 'map', left_.map(x => x[1]));
      node.type = left_.splice(i, 1)[0][0];
      placed = !mapFault(map);
    }
    if (!placed) { from.next.pop(); map.nodes.splice(map.nodes.indexOf(node), 1); }
  }

  // 相邻列之间补分叉与汇合。逐条加，查出违规就撤回，也不让航线互相穿过。
  const extra = [];
  for (let f = 2; f < 8; f++) {
    const a = row(f), b = row(f + 1);
    a.forEach((x, i) => b.forEach((y, j) => {
      const near = Math.abs(at(x.lane) - at(y.lane)) < 2 || (a.length === 2 && b.length === 2 && i !== j);
      if (near && !x.next.includes(y.id)) extra.push([x, y, f]);
    }));
  }
  for (const [x, y, f] of shuffle(run, 'map', extra)) {
    if (roll(run, 'map', 100) >= 50 || x.next.length >= 3) continue;
    const crosses = row(f).some(o => o !== x && o.next.some(k => (at(o.lane) - at(x.lane)) * (at(nodeById(map, k).lane) - at(y.lane)) < 0));
    if (crosses) continue;
    x.next.push(y.id);
    if (mapFault(map)) x.next.pop();
  }
  for (const n of map.nodes) n.next.sort((a, b) => at(a.split('-')[2]) - at(b.split('-')[2]));
  map.nodes.sort((a, b) => a.floor - b.floor || at(a.lane) - at(b.lane));
  return mapFault(map) ? null : map;
}

/** 随机地图，失败最多重建 30 次，再退回固定模板。 */
export function buildMap(run, act) {
  for (let i = 0; i < TRIES; i++) {
    const map = attempt(run, act);
    if (map) return map;
  }
  return templateMap(act);
}
