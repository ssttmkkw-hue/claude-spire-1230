const list = [
  { id: 'honeydew', name: '日蜜露', text: '回复 12 生命。', target: false,
    blocked: run => (run.hp >= run.maxHp ? '生命已满，现在喝不会有效果' : null),
    use: x => x.heal(12) },
  { id: 'silverfizz', name: '银湾泡', text: '立刻得 15 格挡。', target: false, use: x => x.block(15) },
  { id: 'emberwash', name: '琉火浆', text: '对一个敌人造成 18 直伤，不受格挡阻挡。', target: true,
    use: (x, t) => x.directDamage(t, 18, '琉火浆') },
  { id: 'tidesoda', name: '云潮汽水', text: '本回合得 2 能量。', target: false,
    blocked: run => (run.combat && run.combat.energy >= 12 ? '能量已到上限' : null), use: x => x.gainEnergy(2) },
  { id: 'wisteria', name: '紫藤雾', text: '给一个敌人 8 层中毒。', target: true, use: (x, t) => x.addStatus(t, 'poison', 8) },
  { id: 'snowplume', name: '雪羽酊', text: '给全体敌人 2 层虚弱。', target: false,
    use: x => { for (const e of x.living) x.addStatus(e, 'weak', 2); } },
  { id: 'ambermorn', name: '琥珀晨饮', text: '本场战斗得 2 力量。', target: false, use: x => x.gainStr(2) },
  { id: 'bluebell', name: '蓝铃苏打', text: '抽 3 张牌。', target: false,
    blocked: ({ combat: c }) => (!c ? null : c.hand.length >= 10 ? '手牌已满' : c.draw.length + c.discard.length ? null : '没有牌可以抽'),
    use: x => x.draw(3) },
];
export const POTIONS = Object.fromEntries(list.map(p => [p.id, p]));
export const POTION_LIST = list;
