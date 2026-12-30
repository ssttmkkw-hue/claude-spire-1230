// 第 6 轮（规则版本 5）的敌人数值与角色生命，给规则测试当固定靶子（见 tests/helpers.mjs）。
// 那些测试核对的是结算规则，用固定敌人就不会因调参而改写预期。现行数值由 tests/balance.test.mjs 核对，不读这里。
import { CHARACTERS } from '../../src/data/cards.js';
import { ENEMIES } from '../../src/data/enemies.js';

const op = ([op, n, t]) => (op === 'atk' ? { op, n, t } : op === 'charge' ? { op } : { op, n });
const FOES = {
  windbun: [32, [[['atk', 6, 1]], [['block', 5], ['str', 1]], [['atk', 9, 1]]]],
  saltconch: [37, [[['block', 8]], [['atk', 5, 2]], [['atk', 7, 1]]]],
  foldfinch: [19, [[['atk', 4, 1]], [['atk', 6, 1]], [['weak', 1]]]],
  bellorb: [18, [[['vuln', 1]], [['atk', 5, 1]], [['block', 6], ['atk', 3, 1]]]],
  tideidol: [68, [[['atk', 10, 1]], [['block', 10], ['str', 2]], [['atk', 6, 3]]]],
  mistbeak: [73, [[['weak', 2], ['atk', 5, 1]], [['atk', 13, 1]], [['charge']], [['atk', 21, 1]]]],
  organship: [118, [[['atk', 8, 1]], [['block', 10], ['atk', 5, 1]], [['vuln', 1]], [['atk', 6, 2]]], [[['charge']], [['atk', 18, 1]], [['atk', 5, 3]], [['block', 8], ['str', 1]]]],
  parasoldeer: [54, [[['atk', 9, 1]], [['block', 9], ['weak', 1]], [['atk', 13, 1]]]],
  jadebox: [50, [[['poison', 3]], [['atk', 5, 2]], [['str', 2], ['block', 6]]]],
  dewweaver: [27, [[['atk', 4, 2]], [['block', 8]], [['atk', 6, 1]]]],
  nightbloom: [29, [[['atk', 5, 1]], [['poison', 2]], [['atk', 8, 1]]]],
  louverwarden: [92, [[['atk', 5, 3]], [['block', 12], ['str', 2]], [['atk', 16, 1]]]],
  hangbloom: [101, [[['poison', 4], ['atk', 6, 1]], [['weak', 1], ['block', 10]], [['atk', 20, 1]]]],
  clockstag: [169, [[['block', 12], ['atk', 9, 1]], [['poison', 3]], [['atk', 6, 3]], [['str', 2], ['atk', 8, 1]]], [[['str', 2], ['block', 10]], [['atk', 8, 2]], [['poison', 4], ['atk', 7, 1]]]],
  glassotter: [69, [[['atk', 13, 1]], [['block', 11], ['str', 2]], [['atk', 6, 3]]]],
  daysketcher: [76, [[['weak', 1], ['atk', 8, 1]], [['charge']], [['atk', 23, 1]]]],
  lightfin: [36, [[['atk', 6, 1]], [['str', 2]], [['atk', 5, 2]]]],
  silkmoth: [34, [[['poison', 3]], [['atk', 9, 1]], [['block', 9], ['atk', 4, 1]]]],
  skyferry: [128, [[['atk', 8, 2]], [['vuln', 1], ['block', 14]], [['atk', 16, 1]], [['str', 3]]]],
  bookwhale: [138, [[['poison', 5]], [['atk', 7, 3]], [['block', 16], ['atk', 11, 1]]]],
  sunloom: [224, [[['atk', 15, 1]], [['weak', 1], ['block', 16]], [['atk', 7, 3]], [['str', 2], ['atk', 10, 1]]], [[['charge']], [['atk', 28, 1]], [['atk', 6, 4]], [['str', 2], ['block', 14]]]],
};
for (const [id, [hp, moves, phase]] of Object.entries(FOES)) {
  const e = ENEMIES[id];
  e.hp = hp; e.moves = moves.map(m => m.map(op));
  if (phase) e.phase.moves = phase.map(m => m.map(op));
}
CHARACTERS.lan.hp = 76; CHARACTERS.ling.hp = 70;
