// 第 6 轮（规则版本 5）的完整数值快照，用来做改动前后对照，也用来重放第 3 至 6 轮的整局记录：
//   node tests/simulate.mjs --patch tests/patches/round6.mjs …
// 结算规则本身没有变，差别全在内容数值。
import './foes6.mjs';
import './round7.mjs';
import { CARDS } from '../../src/data/cards.js';
import { RELICS } from '../../src/data/relics.js';

CARDS.skyport.fx[0].n = [2, 4];
CARDS.windsleeve.fx[0].then[1].n = [1, 2];
CARDS.mistsprout.fx[0].then[1].n = [1, 2];
CARDS.moonshears.fx[0].per = [4, 5];
CARDS.bellpaddle.fx[0].n = [4, 8];
CARDS.bridgenote.fx[0].n = 1;

RELICS.earpot.on.bloom = (x, self, d) => { if (d.nth === 1) { x.trigger(self); x.heal(3); } };
RELICS.tidemast.mods.quota = turn => (turn === 1 ? -2 : 0);
RELICS.fireflycoach.mods.quota = turn => (turn % 2 ? 2 : -1);
RELICS.moongovernor.mods.playLimit = 6;
RELICS.dawnport.on.battleStart = (x, self) => { x.trigger(self); x.gainStr(2); x.gainDex(2); };
