const list = [
  { id: 'honeydew', name: '日蜜露', text: '回复 12 生命。', target: false,
    blocked: run => (run.hp >= run.maxHp ? '生命已满，现在喝不会有效果' : null),
    use: x => x.heal(12) },
  { id: 'silverfizz', name: '银湾泡', text: '立刻得 15 格挡。', target: false, use: x => x.block(15) },
  { id: 'emberwash', name: '琉火浆', text: '对一个敌人造成 18 直伤，不受格挡阻挡。', target: true,
    use: (x, t) => x.directDamage(t, 18, '琉火浆') },
];
export const POTIONS = Object.fromEntries(list.map(p => [p.id, p]));
export const POTION_LIST = list;
