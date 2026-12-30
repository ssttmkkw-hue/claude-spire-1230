// 三档难度。界面说明、规则、存档校验和模拟器都只读这一份。
// hp 为敌人最大生命的百分比，四舍五入；atk 加在每段基础攻击上，先于力量和倍率，至少为 1。
export const DIFFS = {
  novice: { id: 'novice', name: '见习', hp: 85, atk: -1, gold: 0, potions: ['honeydew'], text: '幻兽生命少一成半，每段攻击减 1，出发时多带一瓶日蜜露。适合第一次出航。' },
  fair: { id: 'fair', name: '顺风', hp: 100, atk: 0, gold: 0, potions: [], text: '标准难度，给熟悉寄信与留牌的人。敌人与奖励按原定数值。' },
  gale: { id: 'gale', name: '凌风', hp: 112, atk: 1, gold: -20, potions: [], text: '幻兽生命多一成二，每段攻击加 1，起始金币少 20。' },
};
export const startGold = diff => 88 + DIFFS[diff].gold;
export const foeHp = (base, diff) => Math.floor((base * DIFFS[diff].hp + 50) / 100);
export const foeAtk = (base, diff) => Math.max(1, base + DIFFS[diff].atk);
