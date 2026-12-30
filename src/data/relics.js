// on.* 为触发器，mods 为回合开始时直接读取的常量修正，state 给出战斗中的剩余次数。
export const RELIC_RARITY = { start: '初始', common: '普通', rare: '珍奇', beacon: '航标' };
/** 月港调速器的每回合出牌上限。 */
const GOVERNOR = 4;
const list = [
  { id: 'weathervane', name: '绒尾风标', rarity: 'start', text: '开战得 1 风彩。每场首次收信再得 2 风彩。',
    state: c => (c.n.receives ? '本场首次收信已触发' : '首次收信未触发'),
    on: {
      battleStart(x, self) { x.trigger(self); x.gainColor(1); },
      received(x, self, d) { if (d.nth === 1) { x.trigger(self); x.gainColor(2); } },
    } },
  { id: 'earpot', name: '瓷耳苗盆', rarity: 'start', text: '开战得 1 芽灯。每场首次开花时，再得 5 格挡。',
    state: c => (c.n.blooms ? '本场首次开花已触发' : '首次开花未触发'),
    on: {
      battleStart(x, self) { x.trigger(self); x.gainBud(1); },
      bloom(x, self, d) { if (d.nth === 1) { x.trigger(self); x.block(5); } },
    } },
  { id: 'moorclasp', name: '橙光系缆扣', rarity: 'common', text: '每场战斗开始时，得 8 格挡。',
    on: { firstClear(x, self) { x.trigger(self); x.block(8); } } },
  { id: 'gullledger', name: '鸥羽账本', rarity: 'common', text: '普通战斗的金币奖励加 5。' },
  { id: 'bathpaper', name: '温泡信纸', rarity: 'common', text: '每场首次寄信时，得 6 格挡。',
    state: c => (c.n.mails ? '本场已触发' : '本场未触发'),
    on: { mailed(x, self, d) { if (d.nth === 1) { x.trigger(self); x.block(6); } } } },
  { id: 'dropcup', name: '晴滴量杯', rarity: 'common', text: '使用药水后，回复 3 生命。',
    on: { potionUsed(x, self) { x.trigger(self); x.heal(3); } } },
  { id: 'twinflute', name: '双孔木笛', rarity: 'common', text: '每场第 2 回合开始时，额外抽 2 张。',
    state: c => (c.turn >= 2 ? '本场已触发' : '下回合触发'),
    on: { turnStart(x, self) { if (x.c.turn === 2) { x.trigger(self); x.draw(2); } } } },
  { id: 'portcushion', name: '风港坐垫', rarity: 'common', text: '在休息点安睡时，多回复 6 生命。' },
  { id: 'lightpin', name: '拾光别针', rarity: 'common', text: '每回合打出第 3 张攻击牌后，得 4 格挡。',
    state: c => (c.t.attacks >= 3 ? '本回合已触发' : `本回合攻击 ${c.t.attacks}/3`),
    on: { played(x, self, d) { if (d.type === 'attack' && d.attacks === 3) { x.trigger(self); x.block(4); } } } },
  { id: 'buoycup', name: '浮标茶盏', rarity: 'rare', text: '每场首次因出牌或寄信而空手时，抽 2 张。',
    state: (c, self) => (self.used ? '本场已触发' : '本场未触发'),
    on: { settled(x, self) {
      if (self.used || x.c.hand.length) return;
      self.used = true; x.trigger(self); x.draw(2);
    } } },
  { id: 'sundial', name: '翻页日轮', rarity: 'rare', text: '每场第 3、6、9 回合开始时，各得 1 能量。',
    state: c => (c.turn < 9 ? `下次在第 ${[3, 6, 9].find(n => n > c.turn)} 回合` : '本场已全部触发'),
    on: { turnStart(x, self) { if ([3, 6, 9].includes(x.c.turn)) { x.trigger(self); x.gainEnergy(1); } } } },
  { id: 'sailfork', name: '帆骨音叉', rarity: 'rare', text: '每场首次打出来信后，给全体敌人 1 层易伤。',
    state: c => (c.n.letters ? '本场已触发' : '本场未触发'),
    on: { played(x, self, d) { if (d.letter && d.letters === 1) { x.trigger(self); for (const e of x.living) x.addStatus(e, 'vuln', 1); } } } },
  { id: 'heronseal', name: '鹭足印盒', rarity: 'rare', text: '每场首次打出能力牌后，得 10 格挡。',
    state: c => (c.n.powers ? '本场已触发' : '本场未触发'),
    on: { played(x, self, d) { if (d.type === 'power' && d.powers === 1) { x.trigger(self); x.block(10); } } } },
  { id: 'amberpost', name: '琥珀邮筒', rarity: 'rare', text: '战斗胜利时，若本场收信至少 3 次，回复 5 生命。',
    state: c => `本场收信 ${Math.min(3, c.n.receives)}/3` },
  { id: 'tidemast', name: '跃潮主帆', rarity: 'beacon', text: '每回合能量加 1。每场第 1 回合少抽 1 张。',
    mods: { energy: 1, quota: turn => (turn === 1 ? -1 : 0) } },
  { id: 'moongovernor', name: '月港调速器', rarity: 'beacon', text: `每回合能量加 1。每回合最多打出 ${GOVERNOR} 张牌。`,
    state: c => `本回合已打 ${c.t.plays}/${GOVERNOR} 张`,
    mods: { energy: 1, playLimit: GOVERNOR } },
  { id: 'fireflycoach', name: '流萤驿车', rarity: 'beacon', text: '奇数回合多抽 2 张。',
    mods: { quota: turn => (turn % 2 ? 2 : 0) } },
  { id: 'dawnport', name: '日出舷窗', rarity: 'beacon', text: '每场战斗开始时，得 3 力量和 3 敏捷。此后安睡的回复量减半。',
    on: { battleStart(x, self) { x.trigger(self); x.gainStr(3); x.gainDex(3); } } },
];
export const RELICS = Object.fromEntries(list.map(r => [r.id, r]));
export const RELIC_LIST = list;
