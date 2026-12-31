// 第 7 轮（规则版本 6）的整局记录。载入当时的数值后必须逐步一致，证明之后只改了数值，没有改结算。
import './patches/round7.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { replay } from './replay.mjs';

const dir = new URL('./replays/v6/', import.meta.url);
for (const file of readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json'))) test(`第 6 版记录 ${file}：在旧数值下逐步一致`, () => {
  const log = JSON.parse(readFileSync(new URL(file, dir), 'utf8')), r = replay(log, { rules: 6 });
  assert.ok(r.ok, r.problem); assert.match(replay(log).problem, /规则版本/);
});
