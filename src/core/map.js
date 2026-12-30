// 第 1 轮使用固定双线模板。节点编号为 幕-层-列，边只连下一层。
const LEFT = ['normal', 'event', 'shop', 'normal', 'rest', 'normal', 'event'];
const RIGHT = ['event', 'normal', 'elite', 'shop', 'normal', 'elite', 'normal'];

export function buildMap(act) {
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
  return { act, nodes };
}

export const nodeById = (map, id) => map.nodes.find(n => n.id === id);

export function reachable(run) {
  if (!run.at) return run.map.nodes.filter(n => n.floor === 1).map(n => n.id);
  return nodeById(run.map, run.at).next;
}

export function allRoutes(map) {
  const out = [];
  const walk = (node, trail) => {
    const path = [...trail, node];
    if (!node.next.length) out.push(path);
    for (const n of node.next) walk(nodeById(map, n), path);
  };
  map.nodes.filter(n => n.floor === 1).forEach(n => walk(n, []));
  return out;
}
