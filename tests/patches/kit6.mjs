// 只把牌、遗物与角色生命退回第 6 轮，敌人保持现行数值。用来拆开看第 7 轮两组改动各自的影响。
import { ENEMIES } from '../../src/data/enemies.js';

const now = structuredClone(Object.fromEntries(Object.values(ENEMIES).map(e => [e.id, { hp: e.hp, moves: e.moves, phase: e.phase }])));
await import('./round6.mjs');
for (const [id, e] of Object.entries(now)) Object.assign(ENEMIES[id], { hp: e.hp, moves: e.moves, ...(e.phase ? { phase: e.phase } : {}) });
