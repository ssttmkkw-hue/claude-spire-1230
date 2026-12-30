// 选项的 blocked 返回不可选原因。随机结果在进入节点时写入 node.roll，之后不再变化。
export const EVENTS = {
  twins: {
    id: 'twins', act: 1, name: '卖风的双胞胎',
    lines: [
      '两个一模一样的孩子坐在缆桩上，脚边的布袋鼓鼓囊囊，袋口各系一根红绳。',
      '左边的说：“你那招太旧了，跟我换一阵新的。”右边的摇头：“别听他的。我卖的风能装进瓶子里。”',
      '他们同时朝你伸出手，掌心里都有一小片会打转的树叶。',
    ],
    prepare: (run, h) => ({ potions: h.samplePotions('event', 3) }),
    options: [
      { id: 'swap', label: '跟左边的换一阵风', cost: () => '变形 1 张未升级的基础牌', pick: 'transformBasic',
        blocked: (run, h) => (run.deck.some(c => !h.pickReason('transformBasic', c)) ? null : '没有未升级的基础牌'),
        apply(run, h, roll, a) {
          const { from, to } = h.transform(a.uid, 'transformBasic');
          return { echo: `你交出“${h.cardName(from)}”，布袋里钻出一阵新风，落在掌心成了“${h.cardName(to)}”。`, memory: '和双胞胎换过一阵风' };
        } },
      { id: 'bottle', label: '向右边的买一瓶风', cost: () => '花 35 金，从三种药水里选 1 瓶', pick: 'potion',
        blocked: run => (run.gold < 35 ? `还差 ${35 - run.gold} 金` : null),
        apply(run, h, roll, a) {
          const id = roll.potions[a.potion];
          h.need(id, '请先选一瓶药水');
          h.pay(35); h.addPotion(id, a.slot);
          return { echo: `瓶塞“啵”地响了一声。你把${h.potionName(id)}系在腰间，两个孩子已经在数钱了。`, memory: '买过一瓶会打转的风' };
        } },
    ],
  },
  rainbath: {
    id: 'rainbath', act: 2, name: '在云上晒雨',
    lines: [
      '一位老人把昨夜的雨一匹一匹晾在云上，雨珠里还映着别人家的灯。',
      '“收雨要快，”老人递来一只长柄网，“手快的能捞到银亮的，手慢的会被冷雨浇个透。”',
      '云脚下另有一堆已经晒干的雨，薄薄的，叮当作响。',
    ],
    prepare: (run, h) => ({ lucky: h.roll('event', 2) === 0 }),
    options: [
      { id: 'gamble', label: '接过长柄网', cost: () => '一半机会得 70 金，一半机会失去 5 生命',
        blocked: run => (run.hp <= 5 ? '生命不足，经不起一场冷雨' : null),
        apply(run, h, roll) {
          if (roll.lucky) { h.gainGold(70); return { echo: '网里沉甸甸的，全是亮晶晶的雨。你得到 70 金。', memory: '在云上捞过一网银亮的雨' }; }
          h.loseLife(5, '云上的冷雨');
          return { echo: '一整匹雨从头浇下。你失去 5 生命，老人笑着递来一条干毛巾。', memory: '在云上淋过一场冷雨' };
        } },
      { id: 'dry', label: '帮忙收起晒干的雨', cost: () => '得 22 金',
        apply(run, h) { h.gainGold(22); return { echo: '干透的雨在布袋里叮当作响。老人分给你 22 金。', memory: '帮人收过一袋晒干的雨' }; } },
    ],
  },
  observatory: {
    id: 'observatory', act: 3, name: '昼星观测席',
    lines: [
      '环形的看台悬在半空，白天的星星排得整整齐齐。检票员把一张旧椅子擦了又擦。',
      '“前排能摘到东西，要收钱。后排不收钱，坐久了人会长高一点。”',
      '你抬头，看见自己出发的那座岛也在星星中间，很小，很亮。',
    ],
    prepare: (run, h) => ({ relic: h.sampleRelic('event', 'rare') }),
    options: [
      { id: 'front', label: '坐到前排', cost: () => '花 80 金，得 1 件随机珍奇遗物',
        blocked: (run, h, roll) => (!roll.relic ? '珍奇遗物已全部集齐，补偿只有 45 金，不值 80 金' : run.gold < 80 ? `还差 ${80 - run.gold} 金` : null),
        apply(run, h, roll) {
          h.pay(80); h.addRelic(roll.relic);
          return { echo: `你伸手一够，${h.relicName(roll.relic)}落进怀里，还带着白天的温度。`, memory: '从前排摘下过一颗白天的星' };
        } },
      { id: 'back', label: '坐到后排', cost: () => '生命上限加 6，并回复 6 生命',
        apply(run, h) { h.raiseMaxHp(6); return { echo: '你坐了很久。站起来时，袖口短了一截。', memory: '在后排看过白天的星' }; } },
    ],
  },
};
export const EVENT_LIST = Object.values(EVENTS);
