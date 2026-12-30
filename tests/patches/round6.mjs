// 第 6 轮（规则版本 5）的完整数值快照，用来做改动前后对照，也用来重放第 3 至 6 轮的整局记录：
//   node tests/simulate.mjs --patch tests/patches/round6.mjs …
// 结算规则本身没有变，差别全在内容数值。
import './foes6.mjs';
import { RELICS } from '../../src/data/relics.js';

RELICS.earpot.on.bloom = (x, self, d) => { if (d.nth === 1) { x.trigger(self); x.heal(3); } };
