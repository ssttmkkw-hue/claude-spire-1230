// 随机玩家：不讲策略地乱点，专走代理不会走的岔路。每一步都像刷新页面那样存一遍再读回来，
// 正常游玩产生的存档绝不能被校验误拒，被拒绝的动作也不能留下任何痕迹。
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, newRun } from '../src/core/run.js';
import { reachable } from '../src/core/map.js';
import { validateRun } from '../src/validate.js';
import { Store } from '../src/save.js';

/** 当前阶段所有可能的动作，合法与否都列出，由规则层自己判断。 */
function moves(run) {
  const deck = run.deck.map(c => c.uid), at = [0, 1, 2], slots = [0, 1];
  const on = (type, key, list) => list.map(v => ({ type, [key]: v }));
  switch (run.phase) {
    case 'charter': return on('charter', 'kind', ['gold', 'plain']);
    case 'map': return on('travel', 'node', reachable(run));
    case 'delivery': return [...on('deliver', 'uid', deck), { type: 'leaveDelivery' }];
    case 'interlude': return [{ type: 'sail' }];
    case 'rest': return [{ type: 'sleep' }, ...on('forge', 'uid', deck), { type: 'leaveRest' }];
    case 'shop': return [...['buyCard', 'buyRelic'].flatMap(t => on(t, 'index', at)), ...at.flatMap(index => slots.map(slot => ({ type: 'buyPotion', index, slot }))), ...on('removeCard', 'uid', deck.slice(0, 4)), { type: 'leaveShop' }, { type: 'leaveShop' }];
    case 'reward': return [...on('takeCard', 'index', at), ...on('takeRelic', 'index', at), ...on('takePotion', 'slot', slots), { type: 'skipCard' }, { type: 'skipRelic' }, { type: 'leaveReward' }];
    case 'event': {
      const options = ['push', 'ride', 'leave', 'drop', 'bless', 'swap', 'bottle', 'rewind', 'basket', 'gamble', 'dry', 'lend', 'blow', 'double', 'blur', 'store', 'bench', 'front', 'back'];
      return [...options.flatMap(option => [{ type: 'event', option }, { type: 'event', option, uids: deck.slice(-2) }, ...deck.slice(0, 5).map(uid => ({ type: 'event', option, uid })), ...at.map(n => ({ type: 'event', option, slot: n % 2, potion: n }))]), ...(run.event.echo ? Array(200).fill({ type: 'leaveEvent' }) : [{ type: 'leaveEvent' }])];
    }
    default: {
      const c = run.combat, foes = c.enemies.map(e => e.uid);
      if (c.pending) return [...on('choose', 'uid', [...c.pending.hand.map(k => k.uid), ...c.hand.map(k => k.uid)]), { type: 'endTurn' }];
      return [...c.hand.flatMap(k => foes.map(target => ({ type: 'play', uid: k.uid, target }))), ...on('mail', 'uid', c.hand.map(k => k.uid)),
        ...slots.flatMap(slot => foes.map(target => ({ type: 'potion', slot, target }))), { type: 'endTurn' }, { type: 'dropPotion', slot: 0 }];
    }
  }
}

test('随机游玩：每一步的存档都能原样读回，被拒动作不改状态', () => {
  const seen = new Set();
  let steps = 0, refused = 0;
  for (let game = 0; game < 16; game++) {
    let s = 7919 * (game + 1);
    const rnd = n => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 2 ** 32) * n); };
    const disk = {}, store = new Store({ getItem: k => disk[k] ?? null, setItem: (k, v) => { disk[k] = v; }, removeItem: k => { delete disk[k]; } });
    let run = newRun({ seed: `乱点-${game}`, char: game % 2 ? 'ling' : 'lan', runId: `fuzz-${game}` });
    // 多数局给足生命，好让乱打也能走进第二、三幕。
    if (game % 4) run.hp = run.maxHp = 900;
    for (let i = 0; i < 1500 && !run.result; i++) {
      const list = moves(run), a = i === 1499 ? { type: 'abandon' } : list[rnd(list.length)], before = JSON.stringify(run), r = act(run, a);
      assert.equal(JSON.stringify(run), before, '动作不改传入的状态');
      if (!r.ok) { refused++; assert.ok(!r.limit, r.error); assert.equal(JSON.stringify(r.run), before); continue; }
      run = r.run; steps++; seen.add(`${run.act}-${run.phase}`);
      assert.equal(validateRun(run), null, `第 ${game} 局第 ${i} 步 ${JSON.stringify(a)}`);
      assert.ok(store.save(run));
      const back = store.load();
      assert.equal(back.error, undefined);
      assert.deepEqual(back.run, run);
      run = back.run;
    }
    assert.ok(run.result, '每局都有结局');
  }
  assert.ok(steps > 2000 && refused > 500, `有效 ${steps} 步，拒绝 ${refused} 次`);
  for (const k of ['1-combat', '2-combat', '3-combat', '2-interlude', '1-reward', '1-shop', '1-event', '2-event', '3-event', '1-rest']) assert.ok(seen.has(k), `没有走到 ${k}`);
  assert.ok([1, 2, 3].some(n => seen.has(`${n}-over`)));
});
