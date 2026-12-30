// 确定性整数伪随机数。每条子流只存一个 32 位游标，可直接序列化。
export const STREAMS = ['map', 'encounter', 'shuffle', 'loot', 'shop', 'event', 'transform'];

export function hashText(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}

export const createStreams = seed =>
  Object.fromEntries(STREAMS.map(name => [name, hashText(`${seed}/${name}`)]));

/** 推进指定子流并返回 [0, n) 的整数。 */
export function roll(run, stream, n) {
  const next = (run.rng[stream] + 0x6d2b79f5) >>> 0;
  run.rng[stream] = next;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return Math.floor((((t ^ (t >>> 14)) >>> 0) * n) / 4294967296);
}

export const between = (run, stream, lo, hi) => lo + roll(run, stream, hi - lo + 1);
export const choose = (run, stream, list) => list[roll(run, stream, list.length)];

export function weighted(run, stream, weights) {
  let r = roll(run, stream, weights.reduce((a, b) => a + b, 0));
  for (let i = 0; i < weights.length; i++) {
    if (r < weights[i]) return i;
    r -= weights[i];
  }
  return weights.length - 1;
}

export function shuffle(run, stream, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = roll(run, stream, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function sample(run, stream, list, n) {
  const pool = [...list], out = [];
  while (out.length < n && pool.length) out.push(pool.splice(roll(run, stream, pool.length), 1)[0]);
  return out;
}
