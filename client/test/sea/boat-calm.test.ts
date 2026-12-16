import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boatAt, sail, type SailEvents } from '../../src/sea/boat-motion';

describe('the player alone steers (FLAWS4 #11)', () => {
  it('a boat with no input stays put, from rest and after coasting to a stop', () => {
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    const s = boatAt(40, -20, 0.7);
    for (let i = 0; i < 600; i++) sail(s, 0, 0, false, false, 1 / 60, [], ev);
    expect([s.x, s.z, s.yaw]).toEqual([40, -20, 0.7]);
    s.speed = 8;
    for (let i = 0; i < 600; i++) sail(s, 0, 0, false, false, 1 / 60, [], ev);
    const rest = { x: s.x, z: s.z };
    for (let i = 0; i < 600; i++) sail(s, 0, 0, false, false, 1 / 60, [], ev);
    expect(Math.hypot(s.x - rest.x, s.z - rest.z)).toBe(0);
  });

  it('the sea loop moves the boat only through sail(): no current push', () => {
    const src = readFileSync(new URL('../../src/boot/sea.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/flowAt|state\.[xz] \+=/);
  });
});
