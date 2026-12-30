// 规则测试用第 6 轮的敌人数值与角色生命当固定靶子，牌、遗物和药水用现行的。现行敌人数值见 balance.test.mjs。
import './patches/foes6.mjs';
import { newRun } from '../src/core/run.js';
import { Battle } from '../src/core/combat.js';

/** 直接搭出一个待输入的战斗局面。牌写成 'id'、'id+' 或对象。 */
export function scene({ hand = [], draw = [], discard = [], enemies = ['windbun'], relics = [], char = 'lan', ...rest } = {}) {
  const run = newRun({ seed: 'test', char });
  run.relics = relics.map(id => ({ id }));
  run.phase = 'combat';
  run.charter = { kind: 'plain', nodes: [], state: 'open' };
  Battle.start(run, 'normal', enemies);
  const c = run.combat;
  const make = k => (typeof k === 'string' ? { uid: run.nextUid++, id: k.replace('+', ''), up: k.endsWith('+'), src: null } : { uid: run.nextUid++, up: false, src: null, ...k });
  c.hand = hand.map(make);
  c.draw = draw.map(make);
  c.discard = discard.map(make);
  c.log = [];
  const { player, foe, run: runPatch, ...combat } = rest;
  Object.assign(c, combat);
  Object.assign(c.player, player);
  Object.assign(c.enemies[0], foe);
  Object.assign(run, runPatch);
  const ev = [];
  const x = new Battle(run, { ev });
  const find = id => c.hand.find(k => k.id === id);
  return {
    run, c, x, ev, p: c.player, foe: c.enemies[0], find,
    play: (id, t = 0) => { x.atoms = 0; x.play(find(id).uid, c.enemies[t].uid); },
    mail: id => { x.atoms = 0; x.mail(find(id).uid); },
    end: () => { x.atoms = 0; x.endTurn(); },
  };
}
export const ids = list => list.map(k => k.id);
