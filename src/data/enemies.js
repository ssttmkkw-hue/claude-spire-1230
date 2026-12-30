// 行动谱：每个内层数组是一整个意图，循环执行。
const atk = (n, t = 1) => ({ op: 'atk', n, t });
const block = n => ({ op: 'block', n });
const str = n => ({ op: 'str', n });
const weak = n => ({ op: 'weak', n });
const vuln = n => ({ op: 'vuln', n });
const poison = n => ({ op: 'poison', n });

const list = [
  { id: 'windbun', act: 1, tier: 'normal', name: '风扣团子', hp: 32, note: '一团被旧纽扣扣住的风，憋久了会撞人。',
    moves: [[atk(6)], [block(5), str(1)], [atk(9)]] },
  { id: 'tideidol', act: 1, tier: 'elite', name: '拦潮陶偶', hp: 68, note: '守着干涸的码头，把每艘船都当成潮水。',
    moves: [[atk(10)], [block(10), str(2)], [atk(6, 3)]] },
  { id: 'organship', act: 1, tier: 'boss', name: '吞霞风琴船', hp: 118, note: '吃下太多晚霞的货船，风箱里住着没唱完的歌。',
    moves: [[atk(8)], [block(10), atk(5)], [vuln(1)], [atk(6, 2)]] },
  { id: 'parasoldeer', act: 2, tier: 'normal', name: '伞冠浮鹿', hp: 54, note: '角上撑着花伞，从不肯让路。',
    moves: [[atk(9)], [block(9), weak(1)], [atk(13)]] },
  { id: 'louverwarden', act: 2, tier: 'elite', name: '百叶巡园者', hp: 92, note: '每片百叶后面都有一双不睡觉的灯。',
    moves: [[atk(5, 3)], [block(12), str(2)], [atk(16)]] },
  { id: 'clockstag', act: 2, tier: 'boss', name: '停时桂冠鹿', hp: 169, note: '它把花期停在最好的一刻，也停住了送信的人。',
    moves: [[block(12), atk(9)], [poison(3)], [atk(6, 3)], [str(2), atk(8)]] },
  { id: 'glassotter', act: 3, tier: 'normal', name: '玻璃星獭', hp: 69, note: '透明的肚子里抱着一颗不肯归还的星。',
    moves: [[atk(13)], [block(11), str(2)], [atk(6, 3)]] },
  { id: 'skyferry', act: 3, tier: 'elite', name: '天穹摆渡轮', hp: 128, note: '空座位转了一圈又一圈，等不到乘客。',
    moves: [[atk(8, 2)], [vuln(1), block(14)], [atk(16)], [str(3)]] },
  { id: 'sunloom', act: 3, tier: 'boss', name: '悬日织梦机', hp: 224, note: '用未寄出的梦织成白昼，线头连着每一座熄灯的屋顶。',
    moves: [[atk(15)], [weak(1), block(16)], [atk(7, 3)], [str(2), atk(10)]] },
];
export const ENEMIES = Object.fromEntries(list.map(e => [e.id, e]));
export const ENEMY_LIST = list;
