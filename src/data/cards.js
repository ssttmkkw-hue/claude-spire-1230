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
add('lan', 'twinkites', '并翼纸燕', 1, 'attack', 'common', [{ op: 'hit', n: [6, 9], all: true }]);
add('lan', 'dawnmist', '吹开晨雾', 1, 'skill', 'common', [{ op: 'draw', n: 2 }, { op: 'color', n: [1, 3] }]);
add('lan', 'skyport', '空港借力', 0, 'skill', 'common', [{ op: 'color', n: [2, 4] }], { exhaust: true });
add('lan', 'sunsetnet', '兜住落日', 2, 'skill', 'common', [
  { op: 'block', n: [14, 18] }, { op: 'if', cond: 'letter', then: [{ op: 'dex', n: 1 }] }]);
add('lan', 'cloudruler', '扫云尺', 1, 'attack', 'common', [
  { op: 'hit', n: 8 }, { op: 'if', cond: 'letter', then: [{ op: 'hit', n: [5, 9] }] }]);
add('lan', 'lowpass', '低空绕行', 1, 'skill', 'common', [{ op: 'weak', n: [1, 2] }, { op: 'block', n: [4, 6] }]);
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
add('lan', 'shuttlebox', '织风梭匣', 1, 'skill', 'fine', [{ op: 'make', card: 'plume', n: [2, 3] }], { exhaust: true });
add('lan', 'duskgather', '落霞收束', 2, 'attack', 'fine', [{ op: 'spendHit', n: 10, per: [3, 4] }]);
add('lan', 'lampship', '灯船掩护', 1, 'skill', 'fine', [{ op: 'block', n: [7, 10], perSpent: 2 }]);
add('lan', 'wavecrest', '破浪花押', 2, 'attack', 'fine', [{ op: 'hit', n: [11, 15], all: true }, { op: 'weak', n: 1, all: true }]);
add('lan', 'windsleeve', '留风袖', 0, 'skill', 'fine', [
  { op: 'spend', n: 2, then: [{ op: 'energy', n: 1 }, { op: 'draw', n: [1, 2] }] }], { exhaust: true });
add('lan', 'prismpedal', '折光踏板', 1, 'attack', 'fine', [
  { op: 'hit', n: [9, 13] }, { op: 'if', cond: 'color4', once: true, then: [{ op: 'str', n: 1 }] }]);
add('lan', 'cloudtailor', '剪云学徒', 1, 'power', 'fine', [], {
  vals: { b: [0, 3] },
  text: v => ['每回合打出第 2 张攻击牌后，得 ', { v: 2 }, ' 风彩', ...(v.b ? ['和 ', { v: v.b }, ' 格挡'] : []), '。'],
  on: { played(x, self, d, v) {
    if (d.type !== 'attack' || d.attacks !== 2) return;
    x.trigger(self); x.gainColor(2); if (v.b) x.block(v.b);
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
add('lan', 'clearsign', '晴空签收', 1, 'power', 'rare', [], {
  vals: { n: [3, 4] },
  text: v => ['每次收信时，得 ', { v: 1 }, ' 力量，每场至多 ', { v: v.n }, ' 次。'],
  on: { received(x, self, d, v) {
    if ((self.uses || 0) >= v.n) return;
    self.uses = (self.uses || 0) + 1;
    x.trigger(self); x.gainStr(1);
  } },
});
add('lan', 'thousandsails', '万帆归湾', [3, 2], 'attack', 'rare', [{ op: 'hit', n: 21, all: true, perSpent: 2 }]);
add('lan', 'dawnlower', '曙色降帆', 2, 'skill', 'rare', [{ op: 'block', n: [18, 24] }, { op: 'dex', n: 2 }], { exhaust: true });
/* 公用 */
add('shared', 'cornerstone', '海图压角石', 1, 'attack', 'common', [
  { op: 'hit', n: [8, 11] }, { op: 'if', cond: 'mailed', then: [{ op: 'block', n: 4 }] }]);

add('shared', 'sandfold', '白沙折页', 1, 'skill', 'common', [
  { op: 'block', n: [7, 10] }, { op: 'if', cond: 'letter', then: [{ op: 'draw', n: 2 }] }]);
add('shared', 'bellpaddle', '追铃短桨', 0, 'attack', 'common', [{ op: 'hit', n: [4, 8] }], { exhaust: true });
add('shared', 'bridgenote', '云桥期票', [1, 0], 'skill', 'fine', [{ op: 'nextEnergy', n: 1 }, { op: 'draw', n: 1 }], { exhaust: true });
add('shared', 'calmsail', '安帆手势', 1, 'skill', 'fine', [{ op: 'weak', n: 1, all: true }, { op: 'block', n: [4, 8] }]);
add('shared', 'twoshores', '两岸邮差', 1, 'power', 'fine', [], {
  vals: { n: [4, 6] },
  text: v => ['每回合首次寄信后，得 ', { v: v.n }, ' 格挡。'],
  on: { mailed(x, self, d, v) {
    if (self.turnUses) return;
    self.turnUses = 1; x.trigger(self); x.block(v.n);
  } },
});
add('shared', 'dawnbell', '晨钟改点', 2, 'skill', 'rare', [
  { op: 'block', n: [13, 18] }, { op: 'nextDraw', n: 2 }, { op: 'nextEnergy', n: 1 }], { exhaust: true });
add('shared', 'starrite', '寄星仪式', [2, 1], 'power', 'rare', [], {
  text: () => ['每回合打出来信后，得 ', { v: 1 }, ' 力量和 ', { v: 1 }, ' 敏捷，每场至多 2 次。'],
  on: { played(x, self, d) {
    if (!d.letter || (self.uses || 0) >= 2) return;
    self.uses = (self.uses || 0) + 1;
    x.trigger(self); x.gainStr(1); x.gainDex(1);
  } },
});
/* 临时牌：不进奖励、商店、寄信与永久改牌候选 */
add('lan', 'plume', '彩羽签', 0, 'attack', 'temp', [{ op: 'hit', n: 4 }, { op: 'color', n: 1 }], { exhaust: true });

export const CARDS = Object.fromEntries(list.map(c => [c.id, c]));
export const CARD_LIST = list;
/** 按升级状态取值。 */
export const val = (x, up) => (Array.isArray(x) ? x[up ? 1 : 0] : x);
export const valsOf = (def, up) =>
  Object.fromEntries(Object.entries(def.vals || {}).map(([k, x]) => [k, val(x, up)]));
/** 可以永久加入牌组的定义。 */
export const PERMANENT = list.filter(c => c.rarity !== 'temp');
export const pool = (name, rarity) => list.filter(c => c.pool === name && c.rarity === rarity);

export const CHARACTERS = {
  lan: {
    id: 'lan', name: '岚沐', title: '绘风师', hp: 76, relic: 'weathervane', colorCap: 8,
    deck: ['shuttle', 'shuttle', 'shuttle', 'shuttle', 'sailknot', 'sailknot', 'sailknot', 'sailknot', 'masttip', 'foldreply'],
    intro: '在帆边长大的绘风师。袖口收着六种风的颜色，攒够了就一次剪开。',
  },
};
