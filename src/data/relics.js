// on.* 为触发器，mods 为回合开始时直接读取的常量修正。
export const RELIC_RARITY = { start: '初始', common: '普通', rare: '珍奇', beacon: '航标' };
const list = [
  { id: 'weathervane', name: '绒尾风标', rarity: 'start', text: '开战得 1 风彩。每场首次收信再得 2 风彩。',
    on: {
      battleStart(x, self) { x.trigger(self); x.gainColor(1); },
      received(x, self, d) { if (d.nth === 1) { x.trigger(self); x.gainColor(2); } },
    } },
  { id: 'moorclasp', name: '橙光系缆扣', rarity: 'common', text: '每场战斗开始时，得 8 格挡。',
    on: { firstClear(x, self) { x.trigger(self); x.block(8); } } },
  { id: 'gullledger', name: '鸥羽账本', rarity: 'common', text: '普通战斗的金币奖励加 5。' },
  { id: 'bathpaper', name: '温泡信纸', rarity: 'common', text: '每场首次寄信时，得 6 格挡。',
    on: { mailed(x, self, d) { if (d.nth === 1) { x.trigger(self); x.block(6); } } } },
  { id: 'buoycup', name: '浮标茶盏', rarity: 'rare', text: '每场首次因出牌或寄信而空手时，抽 2 张。',
    on: { settled(x, self) {
      if (self.used || x.c.hand.length) return;
      self.used = true; x.trigger(self); x.draw(2);
    } } },
  { id: 'sundial', name: '翻页日轮', rarity: 'rare', text: '每场第 3、6、9 回合开始时，各得 1 能量。',
    on: { turnStart(x, self) { if ([3, 6, 9].includes(x.c.turn)) { x.trigger(self); x.gainEnergy(1); } } } },
  { id: 'tidemast', name: '跃潮主帆', rarity: 'beacon', text: '每回合能量加 1。每场第 1 回合少抽 2 张。',
    mods: { energy: 1, quota: turn => (turn === 1 ? -2 : 0) } },
  { id: 'moongovernor', name: '月港调速器', rarity: 'beacon', text: '每回合能量加 1。每回合最多打出 6 张牌。',
    mods: { energy: 1, playLimit: 6 } },
  { id: 'fireflycoach', name: '流萤驿车', rarity: 'beacon', text: '奇数回合多抽 2 张，偶数回合少抽 1 张。',
    mods: { quota: turn => (turn % 2 ? 2 : -1) } },
  { id: 'dawnport', name: '日出舷窗', rarity: 'beacon', text: '每场战斗开始时，得 2 力量和 2 敏捷。此后安睡的回复量减半。',
    on: { battleStart(x, self) { x.trigger(self); x.gainStr(2); x.gainDex(2); } } },
];
export const RELICS = Object.fromEntries(list.map(r => [r.id, r]));
export const RELIC_LIST = list;
