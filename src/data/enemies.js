import { foeAtk } from './diffs.js';

// 行动谱：每个内层数组是一整个意图，循环执行。phase 为首领半血后的第二套循环。
const atk = (n, t = 1) => ({ op: 'atk', n, t });
const block = n => ({ op: 'block', n });
const str = n => ({ op: 'str', n });
const weak = n => ({ op: 'weak', n });
const vuln = n => ({ op: 'vuln', n });
const poison = n => ({ op: 'poison', n });
/** 蓄势：当次不出手，界面直接标出紧接着的那一击。 */
const charge = { op: 'charge' };

const list = [
  { id: 'windbun', act: 1, tier: 'normal', name: '风扣团子', hp: 44, note: '一团被旧纽扣扣住的风，憋久了会撞人。',
    moves: [[atk(9)], [block(5), str(1)], [atk(14)]] },
  { id: 'saltconch', act: 1, tier: 'normal', name: '盐花螺', hp: 52, note: '壳里存着一整片退潮的海，见人就先关门。',
    moves: [[block(8)], [atk(8, 2)], [atk(11)]] },
  { id: 'foldfinch', act: 1, tier: 'normal', name: '折帆雀', hp: 27, small: true, note: '用撕破的船帆折成的鸟，专啄信封的封口。',
    moves: [[atk(6)], [atk(9)], [weak(1)]] },
  { id: 'bellorb', act: 1, tier: 'normal', name: '迷途铃球', hp: 25, small: true, note: '从风铃上走丢的一颗，滚到哪里都说这里是家。',
    moves: [[vuln(1)], [atk(8)], [block(6), atk(5)]] },
  { id: 'tideidol', act: 1, tier: 'elite', name: '拦潮陶偶', hp: 94, note: '守着干涸的码头，把每艘船都当成潮水。',
    moves: [[atk(15)], [block(10), str(2)], [atk(9, 3)]] },
  { id: 'mistbeak', act: 1, tier: 'elite', name: '揽雾长喙', hp: 100, note: '披着一身晨雾站着不动，等你自己走近。',
    moves: [[weak(2), atk(8)], [atk(20)], [charge], [atk(32)]] },
  { id: 'organship', act: 1, tier: 'boss', name: '吞霞风琴船', hp: 166, note: '吃下太多晚霞的货船，风箱里住着没唱完的歌。',
    moves: [[atk(12)], [block(10), atk(8)], [vuln(1)], [atk(9, 2)]],
    phase: { title: '帆幕掀起', hint: '风箱已经鼓满，下一声会很响。', moves: [[charge], [atk(27)], [atk(8, 3)], [block(8), str(1)]] } },
  { id: 'parasoldeer', act: 2, tier: 'normal', name: '伞冠浮鹿', hp: 71, note: '角上撑着花伞，从不肯让路。',
    moves: [[atk(14)], [block(9), weak(1)], [atk(19)]] },
  { id: 'jadebox', act: 2, tier: 'normal', name: '翡翠果匣', hp: 66, note: '熟过头的果子锁在匣里，谁来都要请一口。',
    moves: [[poison(3)], [atk(8, 2)], [str(2), block(6)]] },
  { id: 'dewweaver', act: 2, tier: 'normal', name: '金露织虫', hp: 36, small: true, note: '把露水纺成线，把路过的人也一起织进去。',
    moves: [[atk(6, 2)], [block(8)], [atk(9)]] },
  { id: 'nightbloom', act: 2, tier: 'normal', name: '夜航花盏', hp: 38, small: true, note: '只在夜里开的花，灯芯里掺了一点苦。',
    moves: [[atk(8)], [poison(2)], [atk(12)]] },
  { id: 'louverwarden', act: 2, tier: 'elite', name: '百叶巡园者', hp: 124, note: '每片百叶后面都有一双不睡觉的灯。',
    moves: [[atk(7, 3)], [block(12), str(2)], [atk(23)]] },
  { id: 'hangbloom', act: 2, tier: 'elite', name: '倒挂花墩', hp: 134, note: '嫌天空太空，便把自己头朝下种了上去。',
    moves: [[poison(4), atk(9)], [weak(1), block(10)], [atk(29)]] },
  { id: 'clockstag', act: 2, tier: 'boss', name: '停时桂冠鹿', hp: 226, note: '它把花期停在最好的一刻，也停住了送信的人。',
    moves: [[block(12), atk(14)], [poison(3)], [atk(8, 3)], [str(2), atk(12)]],
    phase: { title: '花钟重转', hint: '停住的指针又走了起来。', moves: [[str(2), block(10)], [atk(12, 2)], [poison(4), atk(11)]] } },
  { id: 'glassotter', act: 3, tier: 'normal', name: '玻璃星獭', hp: 92, note: '透明的肚子里抱着一颗不肯归还的星。',
    moves: [[atk(19)], [block(11), str(2)], [atk(9, 3)]] },
  { id: 'daysketcher', act: 3, tier: 'normal', name: '描昼仪', hp: 102, note: '它要把白天描得分毫不差，包括站在画里的你。',
    moves: [[weak(1), atk(12)], [charge], [atk(33)]] },
  { id: 'lightfin', act: 3, tier: 'normal', name: '浮光鳍', hp: 47, small: true, note: '在光柱里逆流而上的鱼，游得越久越有力气。',
    moves: [[atk(9)], [str(2)], [atk(7, 2)]] },
  { id: 'silkmoth', act: 3, tier: 'normal', name: '绢月蛾', hp: 45, small: true, note: '翅膀是两片借来的月亮，鳞粉闻起来像旧信纸。',
    moves: [[poison(3)], [atk(13)], [block(9), atk(6)]] },
  { id: 'skyferry', act: 3, tier: 'elite', name: '天穹摆渡轮', hp: 172, note: '空座位转了一圈又一圈，等不到乘客。',
    moves: [[atk(12, 2)], [vuln(1), block(14)], [atk(23)], [str(3)]] },
  { id: 'bookwhale', act: 3, tier: 'elite', name: '白昼藏书鲸', hp: 182, note: '肚子里全是没人来还的书，逾期的它亲自来收。',
    moves: [[poison(5)], [atk(10, 3)], [block(16), atk(16)]] },
  { id: 'sunloom', act: 3, tier: 'boss', name: '悬日织梦机', hp: 298, note: '用未寄出的梦织成白昼，线头连着每一座熄灯的屋顶。',
    moves: [[atk(22)], [weak(1), block(16)], [atk(10, 3)], [str(2), atk(15)]],
    phase: { title: '夜尽天明', hint: '夜色从织机上滑落，日光全部朝你照来。', moves: [[charge], [atk(40)], [atk(9, 4)], [str(2), block(14)]] } },
];
export const ENEMIES = Object.fromEntries(list.map(e => [e.id, e]));
export const ENEMY_LIST = list;
/** 每幕四组普通编组，按书写顺序站位。每幕前两场各用前两组一次。 */
export const GROUPS = {
  1: [['windbun'], ['saltconch'], ['foldfinch', 'bellorb'], ['foldfinch', 'foldfinch']],
  2: [['parasoldeer'], ['jadebox'], ['dewweaver', 'nightbloom'], ['dewweaver', 'dewweaver']],
  3: [['glassotter'], ['daysketcher'], ['lightfin', 'silkmoth'], ['lightfin', 'lightfin']],
};
/** 某只敌人在给定难度下的一段循环，每段基础攻击已按难度修正。同一段只算一次。 */
const tables = new Map();
export function movesFor(id, phase, diff) {
  const key = `${id}/${phase ? 1 : 0}/${diff}`;
  if (!tables.has(key)) {
    const { moves } = phase ? ENEMIES[id].phase : ENEMIES[id];
    tables.set(key, moves.map(m => m.map(op => (op.op === 'atk' ? { ...op, n: foeAtk(op.n, diff) } : op))));
  }
  return tables.get(key);
}
/** 当前阶段的循环。难度记在敌人身上，意图、蓄势预告、详情与执行读的都是同一张表。 */
export const movesOf = e => movesFor(e.id, e.phase, e.diff);
export const moveOf = e => movesOf(e)[e.move];
/** 转阶段阈值：最大生命的一半向下取整。 */
export const phaseLine = e => Math.floor(e.maxHp / 2);
