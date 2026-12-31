// 卡牌唯一定义。数值写成 [原版, 升级版]，执行、文案、预览都读这里。
// 效果按数组顺序逐条结算，each / then 为附加效果。
export const RARITY = { basic: '基础', common: '普通', fine: '精巧', rare: '稀有', temp: '临时' };
export const TYPE = { attack: '攻击', skill: '技能', power: '能力' };
export const POOL = { lan: '岚沐', ling: '禾铃', shared: '公用' };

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
add('lan', 'skyport', '空港借力', 0, 'skill', 'common', [{ op: 'color', n: [3, 5] }], { exhaust: true });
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
  { op: 'spend', n: 2, then: [{ op: 'energy', n: 1 }, { op: 'draw', n: [2, 3] }] }], { exhaust: true });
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
/* 禾铃 · 基础 */
add('ling', 'dewsling', '露珠弹弓', 1, 'attack', 'basic', [{ op: 'hit', n: [6, 9] }]);
add('ling', 'reedcape', '苇肩披', 1, 'skill', 'basic', [{ op: 'block', n: [5, 9] }]);
add('ling', 'springvial', '瓶中春汛', 1, 'attack', 'basic', [{ op: 'hit', n: 4 }, { op: 'poison', n: [3, 5] }]);
add('ling', 'naphouse', '浅眠花房', 1, 'skill', 'basic', [{ op: 'block', n: [5, 8] }, { op: 'bud', n: [2, 3] }]);
/* 禾铃 · 普通 */
add('ling', 'fluffrain', '蒲绒针雨', 1, 'attack', 'common', [{ op: 'hit', n: [4, 6], all: true }, { op: 'poison', n: [1, 2], all: true }]);
add('ling', 'brooksprout', '溪畔发芽', 0, 'skill', 'common', [{ op: 'bud', n: 1 }, { op: 'block', n: [3, 5] }]);
add('ling', 'mintwax', '薄荷封蜡', 1, 'skill', 'common', [{ op: 'poison', n: [4, 6] }]);
add('ling', 'wakestaff', '醒枝杖', 1, 'attack', 'common', [{ op: 'hit', n: [7, 10] }, { op: 'bud', n: 1 }]);
add('ling', 'hedgepath', '小径绕篱', 1, 'skill', 'common', [{ op: 'block', n: [5, 8] }, { op: 'draw', n: 1 }]);
add('ling', 'budlantern', '纸苞灯', [1, 0], 'skill', 'common', [{ op: 'bud', n: 2 }, { op: 'draw', n: 1 }]);
add('ling', 'amberfruit', '琥珀垂果', 2, 'attack', 'common', [
  { op: 'hit', n: [14, 18] }, { op: 'if', cond: 'poisoned', then: [{ op: 'poison', n: 3 }] }]);
add('ling', 'nutshell', '榛壳翻身', 2, 'skill', 'common', [{ op: 'block', n: [13, 17] }, { op: 'bud', n: 1 }]);
add('ling', 'vinetug', '甜藤牵绊', 1, 'skill', 'common', [{ op: 'weak', n: [1, 2] }, { op: 'poison', n: [2, 3] }]);
add('ling', 'greenstamp', '绿邮戳', 1, 'attack', 'common', [
  { op: 'hit', n: [8, 12] }, { op: 'if', cond: 'letter', then: [{ op: 'bud', n: 3 }] }]);
add('ling', 'lampmoth', '探灯蛾', 0, 'attack', 'common', [
  { op: 'hit', n: [3, 5] }, { op: 'if', cond: 'poisoned', turnKey: 'lampmoth', then: [{ op: 'draw', n: 1 }] }], {
  note: '看的是命中时目标有没有中毒。把带毒的敌人击倒也照样抽牌，前提是场上还有别的敌人。击倒最后一个敌人时战斗立即结束，不再抽牌。原版与升级版的探灯蛾共用每回合 1 次的机会，打中没有中毒的目标不会用掉它。' });
add('ling', 'seedpack', '种籽分装', 1, 'skill', 'common', [{ op: 'make', card: 'petal', n: [2, 3] }], { exhaust: true });
/* 禾铃 · 精巧 */
add('ling', 'earlybloom', '花期提早', [1, 0], 'skill', 'fine', [{ op: 'bud', n: 2 }, { op: 'bloom' }]);
add('ling', 'vinecabin', '藤编座舱', 1, 'power', 'fine', [], {
  vals: { n: [4, 6] },
  text: v => ['每次开花，额外得 ', { v: v.n }, ' 格挡。'],
  on: { bloom(x, self, d, v) { x.trigger(self); x.block(v.n); } },
});
add('ling', 'veinrub', '叶脉拓印', 1, 'attack', 'fine', [{ op: 'hit', n: [7, 10] }, { op: 'spread', cap: [6, 9] }]);
add('ling', 'drizzle', '微雨课', 1, 'power', 'fine', [], {
  vals: { b: [0, 2] },
  text: v => ['每回合首次用牌施加中毒后，得 ', { v: 1 }, ' 芽灯', ...(v.b ? ['和 ', { v: v.b }, ' 格挡'] : []), '。'],
  on: { cardPoison(x, self, d, v) {
    if (d.nth !== 1) return;
    x.trigger(self); x.gainBud(1); if (v.b) x.block(v.b);
  } },
});
add('ling', 'moonshears', '月白果剪', 1, 'attack', 'fine', [{ op: 'budHit', n: 6, upTo: 3, per: [5, 6] }]);
add('ling', 'mossguest', '苔坪来客', 1, 'skill', 'fine', [
  { op: 'block', n: [8, 12] }, { op: 'if', cond: 'received', then: [{ op: 'draw', n: 2 }] }]);
add('ling', 'airing', '温棚换气', 1, 'skill', 'fine', [{ op: 'draw', n: 3 }, { op: 'discard' }, { op: 'bud', n: [0, 2] }]);
add('ling', 'hushspores', '轻眠孢雾', 2, 'skill', 'fine', [{ op: 'poison', n: [4, 6], all: true }, { op: 'weak', n: 1, all: true }]);
add('ling', 'streamsow', '沿溪播种', 2, 'attack', 'fine', [{ op: 'hit', n: [6, 8], times: 2, after: [{ op: 'poison', n: 2 }] }]);
add('ling', 'mistsprout', '雾中催芽', 0, 'skill', 'fine', [
  { op: 'spend', res: 'buds', n: 2, then: [{ op: 'energy', n: 1 }, { op: 'draw', n: [2, 3] }] }], { exhaust: true });
/* 禾铃 · 稀有 */
add('ling', 'summerhall', '盛夏长廊', 2, 'power', 'rare', [], {
  vals: { n: [3, 5] },
  text: v => ['后续每回合开始得 2 芽灯。每次开花，对全体造成 ', { v: v.n }, ' 直伤。'],
  on: {
    turnStart(x, self) { x.trigger(self); x.gainBud(2); },
    bloom(x, self, d, v) { x.trigger(self); x.directAll(v.n, '盛夏长廊'); },
  },
});
add('ling', 'bellfeast', '铃果夜宴', 2, 'skill', 'rare', [{ op: 'poison', n: [7, 10], all: true }, { op: 'bloom' }], { exhaust: true });
add('ling', 'glassroots', '琉璃根网', [2, 1], 'skill', 'rare', [{ op: 'block', n: 12, perPoison: 16 }]);
add('ling', 'forestmail', '林间急件', 1, 'power', 'rare', [], {
  vals: { n: [2, 3] },
  text: v => ['每次收信时，给全体敌人 ', { v: v.n }, ' 层中毒。'],
  on: { received(x, self, d, v) { x.trigger(self); for (const e of x.living) x.addStatus(e, 'poison', v.n); } },
});
add('ling', 'petalrise', '千瓣升空', 2, 'attack', 'rare', [{ op: 'hit', n: [5, 7], times: 3, perBloom: 5 }]);
add('ling', 'rainpick', '雨后拾梦', [1, 0], 'skill', 'rare', [{ op: 'fillBud' }, { op: 'bloom' }, { op: 'draw', n: 2 }], { exhaust: true });
/* 公用 */
add('shared', 'cornerstone', '海图压角石', 1, 'attack', 'common', [
  { op: 'hit', n: [8, 11] }, { op: 'if', cond: 'mailed', then: [{ op: 'block', n: 4 }] }]);
add('shared', 'sandfold', '白沙折页', 1, 'skill', 'common', [
  { op: 'block', n: [7, 10] }, { op: 'if', cond: 'letter', then: [{ op: 'draw', n: 2 }] }]);
add('shared', 'bellpaddle', '追铃短桨', 0, 'attack', 'common', [{ op: 'hit', n: [7, 11] }], { exhaust: true });
add('shared', 'bridgenote', '云桥期票', [1, 0], 'skill', 'fine', [{ op: 'nextEnergy', n: 2 }, { op: 'draw', n: 1 }], { exhaust: true });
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
add('ling', 'petal', '蜜露瓣', 0, 'skill', 'temp', [{ op: 'block', n: 2 }, { op: 'bud', n: 1 }], { exhaust: true });

export const CARDS = Object.fromEntries(list.map(c => [c.id, c]));
export const CARD_LIST = list;
/** 按升级状态取值。 */
export const val = (x, up) => (Array.isArray(x) ? x[up ? 1 : 0] : x);
export const valsOf = (def, up) =>
  Object.fromEntries(Object.entries(def.vals || {}).map(([k, x]) => [k, val(x, up)]));
/** 可以永久加入牌组的定义。 */
export const PERMANENT = list.filter(c => c.rarity !== 'temp');
export const pool = (name, rarity) => list.filter(c => c.pool === name && c.rarity === rarity);

/** 开花花掉的芽灯数，以及角色效果本身的收益。 */
export const BLOOM = { cost: 3, block: 6, poison: 2 };

/** res.key 对应战斗状态里的字段。两名角色的资源各自独立，没有的那一项上限为 0。 */
export const CHARACTERS = {
  lan: {
    id: 'lan', name: '岚沐', title: '绘风师', hp: 80, relic: 'weathervane', colorCap: 8, budCap: 0,
    res: { key: 'color', name: '风彩', cap: 8, text: '上限 8，跨回合保留。攒起来一次花掉换爆发，或零散花费换格挡和抽牌。' },
    deck: ['shuttle', 'shuttle', 'shuttle', 'shuttle', 'sailknot', 'sailknot', 'sailknot', 'sailknot', 'masttip', 'foldreply'],
    intro: '在帆边长大的绘风师。袖口收着六种风的颜色，攒够了就一次剪开。',
  },
  ling: {
    id: 'ling', name: '禾铃', title: '育梦师', hp: 64, relic: 'earpot', colorCap: 0, budCap: 6,
    res: { key: 'buds', name: '芽灯', cap: 6, text: '上限 6，跨回合保留。回合结束时满 3 盏会自动开花：花 3 芽灯，得 6 格挡，并给中毒最多的敌人 2 层中毒。' },
    deck: ['dewsling', 'dewsling', 'dewsling', 'dewsling', 'reedcape', 'reedcape', 'reedcape', 'reedcape', 'springvial', 'naphouse'],
    intro: '背着一匣梦的种子，帽檐下挂六盏芽灯。从不急着动手，等花开了，麻烦自己会睡着。',
  },
};
