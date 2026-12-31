// 选项的 blocked 返回不可选原因。随机结果在进入节点时写入 event.roll，之后不再变化。
// apply 的 a.cards 已由规则层按 pick 与 count 核验过张数、归属和用途。
// bye 是挥手告别时的一句话。
// pick 为选牌方式，count 给出最少与最多张数（默认 1 张），note 写在选牌页上。
const noneFor = (run, h, mode, text, n = 1) => (run.deck.filter(c => !h.pickReason(mode, c)).length >= n ? null : text);
const short = (run, n) => (run.gold < n ? `还差 ${n - run.gold} 金` : null);
const frail = (run, n) => (run.hp <= n ? `生命须高于 ${n}` : null);

export const EVENTS = {
  whalecart: {
    id: 'whalecart', act: 1, name: '搁浅的云鲸车', bye: '云鲸喷了一小片雾，算是跟你道别。',
    lines: [
      '一头拉车的云鲸搁在退潮的云滩上，车厢歪着，尾巴一下一下拍起细雪似的水汽。',
      '车夫满头是汗：“推一把就能走，就是鳍有点利。你要是赶时间，买张票坐上来也行。”',
      '鲸鱼转过一只很大的眼睛看你，里面有一整片天。',
    ],
    options: [
      { id: 'push', label: '下船去推', cost: () => '失去 6 生命，得 48 金', blocked: run => frail(run, 6),
        apply(run, h) {
          h.loseLife(6, '云鲸的鳍'); h.gainGold(48);
          return { echo: '你推得两手都是口子。云鲸浮起来的时候，车夫把整袋零钱塞进你怀里：48 金。', memory: '推过一头搁浅的云鲸' };
        } },
      { id: 'ride', label: '买票搭一程', cost: () => '花 25 金，升级 1 张基础牌', pick: 'upgradeBasic', note: '车上很稳，正好练一练老手艺。只能选未升级的基础牌。',
        blocked: (run, h) => short(run, 25) || noneFor(run, h, 'upgradeBasic', '没有未升级的基础牌'),
        apply(run, h, roll, a) {
          h.pay(25); const [name] = h.upgrade(a.cards);
          return { echo: `云鲸游得很慢。等你下车，“${name}”已经练得比从前顺手。`, memory: '搭过一程云鲸车' };
        } },
    ],
  },
  whitebox: {
    id: 'whitebox', act: 1, name: '白塔的空信箱', bye: '信箱打了个哈欠，朝霞又落回塔顶。',
    lines: [
      '塔顶的信箱正吞吐一小片朝霞，铁皮盖一开一合，像在打哈欠。',
      '看守人说：“它能替你留下一件太重的行李。也可以只留一句话，给下个爬上来的人。”',
    ],
    options: [
      { id: 'drop', label: '卸下重担', cost: () => '失去 7 生命，删除 1 张牌', pick: 'remove', note: '选中的牌会永久离开牌组。',
        blocked: (run, h) => frail(run, 7) || noneFor(run, h, 'remove', '牌组至少保留 5 张'),
        apply(run, h, roll, a) {
          h.loseLife(7, '白塔的石阶'); h.remove(a.cards);
          return { echo: '船轻了一点。信箱里多了一页你走过的路。', memory: '在白塔留下过一件太重的行李' };
        } },
      { id: 'bless', label: '写下祝福', cost: run => `回复 ${Math.min(8, run.maxHp - run.hp)} 生命`, blocked: run => (run.hp >= run.maxHp ? '生命已满' : null),
        apply(run, h) {
          const n = h.heal(8);
          return { echo: `你写：“后面的路风景很好。”放下笔，自己也松了口气，回复 ${n} 生命。`, memory: '给下个爬塔的人留过一句话' };
        } },
    ],
  },
  twins: {
    id: 'twins', act: 1, name: '卖风的双胞胎', bye: '两个孩子同时耸耸肩，把红绳重新系紧。',
    lines: [
      '两个一模一样的孩子坐在缆桩上，脚边的布袋鼓鼓囊囊，袋口各系一根红绳。',
      '左边的说：“你那招太旧了，跟我换一阵新的。”右边的摇头：“别听他的。我卖的风能装进瓶子里。”',
      '他们同时朝你伸出手，掌心里都有一小片会打转的树叶。',
    ],
    prepare: (run, h) => ({ potions: h.samplePotions('event', 3) }),
    options: [
      { id: 'swap', label: '跟左边的换一阵风', cost: () => '变形 1 张未升级的基础牌', pick: 'transformBasic', note: '基础牌会随机变成另一张本角色的普通牌。',
        blocked: (run, h) => (run.deck.some(c => !h.pickReason('transformBasic', c)) ? null : '没有未升级的基础牌'),
        apply(run, h, roll, a) {
          const { from, to } = h.transform(a.cards, 'transformBasic');
          return { echo: `你交出“${h.cardName(from)}”，布袋里钻出一阵新风，落在掌心成了“${h.cardName(to)}”。`, memory: '和双胞胎换过一阵风' };
        } },
      { id: 'bottle', label: '向右边的买一瓶风', cost: () => '花 35 金，从三种药水里选 1 瓶', pick: 'potion',
        blocked: run => (run.gold < 35 ? `还差 ${35 - run.gold} 金` : null),
        apply(run, h, roll, a) {
          const id = Number.isInteger(a.potion) ? roll.potions[a.potion] : null;
          h.need(id, '请先选一瓶药水');
          h.pay(35); h.addPotion(id, a.slot);
          return { echo: `瓶塞“啵”地响了一声。你把${h.potionName(id)}系在腰间，两个孩子已经在数钱了。`, memory: '买过一瓶会打转的风' };
        } },
    ],
  },
  flowerclock: {
    id: 'flowerclock', act: 2, name: '倒流的花钟', bye: '花瓣绕开你的脚边，继续往回飞。',
    lines: [
      '花坛拼成的钟面正往回走，凋谢的花瓣一片片飞回枝头。',
      '园丁扶着草帽喊：“别站在刻度上！不过，要是你有想重来一次的事，倒可以伸手拨一拨。”',
      '花坛边还摆着一篮今早才开的，标着价。',
    ],
    prepare: (run, h) => ({ card: h.sampleCard('event', 'fine') }),
    options: [
      { id: 'rewind', label: '伸手拨动指针', cost: () => '失去 9 生命，升级 2 张未升级的牌', pick: 'upgrade', count: () => [2, 2], note: '选择两张尚未升级的牌，可以同名，不能重复选择同一张。',
        blocked: (run, h) => frail(run, 9) || noneFor(run, h, 'upgrade', '可升级的牌不足 2 张', 2),
        apply(run, h, roll, a) {
          h.loseLife(9, '倒流的花刺'); const names = h.upgrade(a.cards);
          return { echo: `花刺扎得手心发麻。“${names[0]}”和“${names[1]}”都回到了最好的样子。`, memory: '拨动过一座倒流的花钟' };
        } },
      { id: 'basket', label: '买下那篮花', cost: () => '花 42 金，得 1 张随机的已升级精巧牌', blocked: run => short(run, 42),
        apply(run, h, roll) {
          h.pay(42); h.addCard(roll.card, true);
          return { echo: `花篮最底下压着一张牌：“${h.cardName(roll.card)}”，边上已经描好了金。`, memory: '在花钟下买过一篮早晨' };
        } },
    ],
  },
  rainbath: {
    id: 'rainbath', act: 2, name: '在云上晒雨', bye: '老人冲你点点头，又晾起一匹雨。',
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
  lampbreeze: {
    id: 'lampbreeze', act: 2, name: '借灯的微风', bye: '微风替你把船灯吹亮了一点，才慢慢走开。',
    lines: [
      '一阵很小的风停在你的船灯旁边，把火苗吹得直眨眼。',
      '“我想借一点亮的东西，”它说，“瓶子里会晃的那种就很好。我拿捡来的旧物跟你换。”',
      '它又绕着你的牌组转了一圈：“付得起钱的话，我也能把不想要的吹走。”',
    ],
    prepare: (run, h) => ({ relic: h.sampleRelic('event', 'common') }),
    options: [
      { id: 'lend', label: '递给它一瓶药水', pick: 'ownPotion',
        cost: (run, roll) => (roll.relic ? '交出 1 瓶自选药水，得 1 件随机普通遗物' : '交出 1 瓶自选药水。普通遗物已集齐，改得 45 金'),
        blocked: run => (run.potions.some(Boolean) ? null : '身上没有药水'),
        apply(run, h, roll, a) {
          const id = h.takePotion(a.slot);
          if (!roll.relic) { h.gainGold(45); return { echo: `微风抱着${h.potionName(id)}跑远了，地上留下 45 金。`, memory: '借给微风一瓶会晃的光' }; }
          h.addRelic(roll.relic);
          return { echo: `微风抱着${h.potionName(id)}跑远了。船舷上多了一件${h.relicName(roll.relic)}。`, memory: '借给微风一瓶会晃的光' };
        } },
      { id: 'blow', label: '请它吹走一张牌', cost: () => '花 52 金，删除 1 张牌', pick: 'remove', note: '选中的牌会永久离开牌组，商店的删牌价格不受影响。',
        blocked: (run, h) => short(run, 52) || noneFor(run, h, 'remove', '牌组至少保留 5 张'),
        apply(run, h, roll, a) {
          h.pay(52); const [name] = h.remove(a.cards);
          return { echo: `“${name}”打着旋儿飞过花田，很快就看不见了。`, memory: '请微风吹走过一张旧牌' };
        } },
    ],
  },
  latestamp: {
    id: 'latestamp', act: 3, name: '迟到一年的邮戳', bye: '邮戳滚到云阶边上，继续等下一封信。',
    lines: [
      '一枚邮戳在云阶上滚来滚去，日期停在去年的今天。',
      '“对不起，我迟到了，”它小声说，“我还能盖一次。盖得重一点，就会印出两份。盖得轻一点，字会变成别的字。”',
    ],
    options: [
      { id: 'double', label: '重重盖下去', cost: () => '失去 8 生命，复制 1 张非稀有牌，保留升级', pick: 'copy', note: '稀有牌的纸太厚，印不透。',
        blocked: (run, h) => frail(run, 8) || noneFor(run, h, 'copy', '没有可以复制的牌'),
        apply(run, h, roll, a) {
          h.loseLife(8, '迟到的邮戳'); const name = h.copy(a.cards);
          return { echo: `油墨透过纸背，桌上多出一张一模一样的“${name}”。`, memory: '等到过一枚迟到一年的邮戳' };
        } },
      { id: 'blur', label: '轻轻按一下', cost: () => '变形 1 张牌，并升级变出的牌', pick: 'transform', note: '会随机换成同来源、同稀有度的另一张牌，基础牌换成普通牌，变出的牌已升级。',
        blocked: (run, h) => noneFor(run, h, 'transform', '没有可以变形的牌'),
        apply(run, h, roll, a) {
          const { from, to } = h.transform(a.cards, 'transform', true);
          return { echo: `“${h.cardName(from)}”的字迹化开又聚拢，变成了已升级的“${h.cardName(to)}”。`, memory: '看一枚旧邮戳把字变成别的字' };
        } },
    ],
  },
  returnticket: {
    id: 'returnticket', act: 3, name: '未署名的返航票', bye: '返航票还留在台上。织机声在前面，你没有回头。',
    lines: [
      '售票窗里没有人，台上放着一张返航票，姓名那一栏空着。',
      '票背面写着：“行李可以寄存，不必都带到终点。”旁边的长椅晒得很暖，椅脚下有个投币口。',
      '远处的织机声一下一下，像有人在敲门。',
    ],
    options: [
      { id: 'store', label: '寄存行李', cost: () => '失去 12 生命，删除 1 至 2 张牌', pick: 'remove', count: run => [1, Math.min(2, run.deck.length - 5)], note: '至少选 1 张，最多 2 张。',
        blocked: (run, h) => frail(run, 12) || noneFor(run, h, 'remove', '牌组至少保留 5 张'),
        apply(run, h, roll, a) {
          h.loseLife(12, '返航的念头'); const names = h.remove(a.cards);
          return { echo: `你在寄存单上签了名。${names.map(n => `“${n}”`).join('和')}留在了窗口后面。`, memory: '把行李寄存在没有人的售票窗' };
        } },
      { id: 'bench', label: '投币坐一会儿', cost: run => `花 36 金，回复 ${Math.min(20, run.maxHp - run.hp)} 生命`,
        blocked: run => (run.hp >= run.maxHp ? '生命已满' : short(run, 36)),
        apply(run, h) {
          h.pay(36); const n = h.heal(20);
          return { echo: `长椅很暖。你没有上那班返航的船，只是歇了歇，回复 ${n} 生命。`, memory: '在返航的站台上坐了一会儿，然后继续往前' };
        } },
    ],
  },
  observatory: {
    id: 'observatory', act: 3, name: '昼星观测席', bye: '检票员把那张椅子又擦了一遍，留给下一位。',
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
