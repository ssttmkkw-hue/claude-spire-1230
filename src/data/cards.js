// 卡牌唯一定义。数值写成 [原版, 升级版]，执行、文案、预览都读这里。
// 效果按数组顺序逐条结算，each / then 为附加效果。
export const RARITY = { basic: '基础', common: '普通', fine: '精巧', rare: '稀有', temp: '临时' };
export const TYPE = { attack: '攻击', skill: '技能', power: '能力' };
export const POOL = { lan: '岚沐', shared: '公用' };

const list = [];
const add = (pool, id, name, cost, type, rarity, fx, extra = {}) =>
  list.push({ pool, id, name, cost, type, rarity, fx, ...extra });

/* 岚沐 · 基础 */
add('lan', 'shuttle', '晴梭掠', 1, 'attack', 'basic', [{ op: 'hit', n: [7, 10] }]);
add('lan', 'sailknot', '帆边结', 1, 'skill', 'basic', [{ op: 'block', n: [6, 9] }]);
add('lan', 'masttip', '点亮桅尖', 1, 'attack', 'basic', [{ op: 'hit', n: [5, 8] }, { op: 'color', n: [2, 3] }]);
add('lan', 'foldreply', '折风回函', 1, 'skill', 'basic', [
  { op: 'block', n: [7, 10] }, { op: 'if', cond: 'mailed', then: [{ op: 'draw', n: 1 }] }]);
/* 岚沐 · 普通 */
add('lan', 'finchtail', '雀尾弧', 1, 'attack', 'common', [{ op: 'hit', n: [4, 6], times: 2 }]);
add('lan', 'eaves', '沿檐跑', 0, 'attack', 'common', [{ op: 'hit', n: [3, 5] }, { op: 'color', n: 1 }]);
add('lan', 'rainbowline', '晾虹绳', 1, 'skill', 'common', [{ op: 'block', n: [5, 8] }, { op: 'color', n: 2 }]);
add('lan', 'cloudparcel', '霞团投递', 2, 'attack', 'common', [{ op: 'hit', n: [13, 16] }, { op: 'vuln', n: [1, 2] }]);
add('lan', 'bluesail', '青帆侧转', 1, 'skill', 'common', [
  { op: 'block', n: [8, 11] }, { op: 'spend', n: 1, then: [{ op: 'block', n: 4 }] }]);
add('lan', 'goldwhistle', '流金哨', 1, 'attack', 'common', [
  { op: 'hit', n: [6, 9] }, { op: 'spend', n: 1, then: [{ op: 'draw', n: 1 }] }]);
/* 岚沐 · 精巧 */
add('lan', 'sixshears', '六色帆剪', 1, 'attack', 'fine', [
  { op: 'hit', n: 5 }, { op: 'spend', upTo: 3, each: [{ op: 'hit', n: [4, 5] }] }]);
add('lan', 'skywell', '天井引流', [1, 0], 'power', 'fine', [], {
  text: () => ['每回合首次花费风彩时，抽 ', { v: 1 }, ' 张。'],
  on: { spent(x, self, d) { if (d.nth === 1) { x.trigger(self); x.draw(1); } } },
});
add('lan', 'ribbon', '回旋缎带', 1, 'power', 'fine', [], {
  vals: { n: [3, 4] },
  text: v => ['每次花费风彩，得 ', { v: v.n }, ' 格挡，每回合至多 3 次。'],
  on: { spent(x, self, d, v) {
    if ((self.turnUses || 0) >= 3) return;
    self.turnUses = (self.turnUses || 0) + 1;
    x.trigger(self); x.block(v.n);
  } },
});
/* 岚沐 · 稀有 */
add('lan', 'longday', '长昼巡航', 2, 'power', 'rare', [], {
  vals: { n: [3, 6] },
  text: v => ['后续每个回合开始时，得 2 风彩和 ', { v: v.n }, ' 格挡。'],
  on: { turnStart(x, self, d, v) { x.trigger(self); x.gainColor(2); x.block(v.n); } },
});
add('lan', 'sevenwindow', '七重天窗', 2, 'attack', 'rare', [
  { op: 'hit', n: [3, 4], times: 4 }, { op: 'spend', n: 4, then: [{ op: 'hit', n: [3, 4], times: 3 }] }]);
add('lan', 'kitedock', '风筝船坞', [1, 0], 'skill', 'rare', [
  { op: 'block', n: 8 }, { op: 'fillColor' }], { exhaust: true });
/* 公用 */
add('shared', 'cornerstone', '海图压角石', 1, 'attack', 'common', [
  { op: 'hit', n: [8, 11] }, { op: 'if', cond: 'mailed', then: [{ op: 'block', n: 4 }] }]);

export const CARDS = Object.fromEntries(list.map(c => [c.id, c]));
export const CARD_LIST = list;
/** 按升级状态取值。 */
export const val = (x, up) => (Array.isArray(x) ? x[up ? 1 : 0] : x);
export const valsOf = (def, up) =>
  Object.fromEntries(Object.entries(def.vals || {}).map(([k, x]) => [k, val(x, up)]));
export const pool = (name, rarity) => list.filter(c => c.pool === name && c.rarity === rarity);

export const CHARACTERS = {
  lan: {
    id: 'lan', name: '岚沐', title: '绘风师', hp: 76, relic: 'weathervane', colorCap: 8,
    deck: ['shuttle', 'shuttle', 'shuttle', 'shuttle', 'sailknot', 'sailknot', 'sailknot', 'sailknot', 'masttip', 'foldreply'],
    intro: '在帆边长大的绘风师。袖口收着六种风的颜色，攒够了就一次剪开。',
  },
};
