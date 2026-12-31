// 第 7 轮（规则版本 6）的数值快照。与现行只差一处，用来做改动前后对照和重放 v6/ 里的记录：
//   node tests/simulate.mjs --patch tests/patches/round7.mjs …
import { CARDS } from '../../src/data/cards.js';

CARDS.reedcape.fx[0].n = [6, 9];
