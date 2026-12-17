import { describe, expect, it } from 'vitest';
import { RESCUE, Rescue, type Footing } from '../../src/player/rescue';

const ok: Footing = { x: 1, y: 0, z: 2, onGround: true, buried: false, inBounds: true };
const run = (r: Rescue, f: Footing, seconds: number) => {
  let out: ReturnType<Rescue['step']> = null;
  for (let t = 0; t < seconds && !out; t += 1 / 60) out = r.step(1 / 60, f);
  return out;
};

describe('Rescue (T2724)', () => {
  it('never moves a kid walking, jumping or standing against a wall on an island', () => {
    const r = new Rescue();
    expect(run(r, ok, 30)).toBeNull();
    for (let k = 0; k < 120; k++) expect(r.step(1 / 60, { ...ok, onGround: false, y: Math.sin(k / 20) })).toBeNull();
  });

  it('sets a kid stuck inside an island back on the last safe spot within half a second', () => {
    const r = new Rescue();
    run(r, ok, 1);
    expect(run(r, { ...ok, x: 9, y: -2.7, buried: true }, RESCUE.buried - 0.05)).toBeNull();
    expect(run(r, { ...ok, x: 9, y: -2.7, buried: true }, 0.2)).toEqual({ x: 1, z: 2 });
  });

  it('sets back a kid stood off every island and port, and one wedged mid-air', () => {
    const r = new Rescue();
    run(r, ok, 1);
    expect(run(r, { ...ok, x: 50, inBounds: false }, RESCUE.lost + 0.1)).toEqual({ x: 1, z: 2 });
    expect(run(r, { ...ok, x: 7, y: 1, onGround: false }, RESCUE.wedged + 0.1)).toEqual({ x: 1, z: 2 });
  });

  it('says lost when it never saw the kid safe', () => {
    expect(run(new Rescue(), { ...ok, buried: true }, 1)).toBe('lost');
  });
});
