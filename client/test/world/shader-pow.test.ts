import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const SRC = join(__dirname, '../../src');
/** Held at 1 on the line above it. */
const SAFE = ['pow(1.0 - e, 2.2)'];

test('no shader raises what can fall below zero to a power: one such pixel turns into a black block at high quality', () => {
  const found = (readdirSync(SRC, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.ts'))
    .flatMap((f) => [...readFileSync(join(SRC, f), 'utf8').matchAll(/\bpow\(1\.0 - .*/g)].map((m) => `${f}: ${m[0].slice(0, 60)}`))
    .filter((s) => !SAFE.some((safe) => s.includes(safe)));
  expect(found).toEqual([]);
});
