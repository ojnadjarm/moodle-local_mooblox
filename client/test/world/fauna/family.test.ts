import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { BREEDS, FAMILY } from '../../../src/world/fauna/breeds';
import type { Den } from '../../../src/world/fauna/den';
import { Family, type Visitor } from '../../../src/world/fauna/family';
import { FamilyRig } from '../../../src/world/fauna/rig';
import { LIVES, type Air } from '../../../src/world/fauna/scenes';
import type { BeastKind } from '../../../src/world/beasts';
import { seededRandom } from '../../../src/world/random';

const KINDS: readonly BeastKind[] = ['fox', 'owl', 'bear', 'dragon', 'whale'];
const DAY: Air = { night: false, wet: false, snow: false, windy: false, season: 'summer' };
const AIRS: readonly Air[] = [DAY, { ...DAY, night: true }, { ...DAY, wet: true }, { ...DAY, snow: true, season: 'winter' }, { ...DAY, windy: true, season: 'autumn' }];
const AWAY: Visitor = { near: false, x: 0, z: 0, v: 0 };
const WORLD = { puff: () => undefined, clear: () => undefined };

function family(kind: BeastKind, seed = 1): Family {
  const r = kind === 'whale' ? 3.4 : 3;
  const den: Den = { kind, x: 0, z: 0, yaw: 0, r, bank: kind === 'bear' ? { x: 3.6, z: 0 } : null };
  const n = FAMILY[kind].sizes.length;
  return new Family(den, new FamilyRig(new MeshBasicMaterial(), BREEDS[kind](), n), n, WORLD, seededRandom(seed));
}
/** Runs `s` seconds and calls `each` on every frame. */
function run(f: Family, s: number, air: Air, kid: Visitor, each: () => void = () => undefined): void {
  for (let t = 0; t < s; t += 1 / 30) f.step(1 / 30, air, kid), each();
}
/** Every animal is somewhere, in or over its den, and not in the ground. */
function sound(f: Family, where: string): void {
  const far = f.den.r + (f.den.kind === 'owl' ? 2.5 : 1.2);
  const lost = f.animals.find((a) => !(a.out.every(Number.isFinite) && Math.hypot(a.x, a.z) < far && a.y > -0.01 && Number.isFinite(a.yaw)));
  if (lost) expect({ x: lost.x, y: lost.y, z: lost.z, yaw: lost.yaw, out: [...lost.out] }, where).toBe('in its den');
}

describe.each(KINDS)('the %s family', (kind) => {
  it('plays each of its games to the end inside its den, in some air', () => {
    for (const scene of LIVES[kind].scenes) {
      const air = AIRS.find((a) => (family(kind).settle(a), scene.when(a, LIVES[kind].mood(a), true)));
      expect(air, scene.name).toBeDefined();
      const f = family(kind);
      f.settle(air!);
      expect(f.play(air!, scene.name)).toBe(true);
      run(f, scene.beats.reduce((n, b) => n + b.s, 0) + 2, air!, { near: true, x: 1, z: f.den.r + 2, v: 0 }, () => sound(f, `${scene.name}`));
      expect(f.scene, scene.name).toBeNull();
    }
  });

  it('always has a game for the air, and ends none of them in a pile', () => {
    for (const air of AIRS) {
      const f = family(kind);
      f.settle(air);
      expect(f.play(air)).toBe(true);
      const night = f.mood !== 'rest';
      while (f.scene) f.step(1 / 30, air, AWAY);
      if (night) continue;
      const [a, b] = f.animals;
      expect(Math.hypot(a!.x - b!.x, a!.z - b!.z), JSON.stringify(air)).toBeGreaterThan(0.9);
    }
  });

  it('lives on by itself for five minutes with a child about, and stays in its den', () => {
    for (const air of AIRS) {
      const f = family(kind, 7);
      f.settle(air);
      const kid = { near: true, x: 0, z: 9, v: 1 };
      let t = 0;
      run(f, 300, air, kid, () => {
        t += 1 / 30;
        // To and fro past the den, now and then at a run, now and then standing.
        const k = Math.sin(t * 0.13);
        kid.z = 4 + 5 * k, kid.x = 2 * Math.sin(t * 0.31), kid.v = t % 40 < 12 ? 0 : t % 90 > 80 ? 5 : 2;
        sound(f, kind);
      });
    }
  });
});

it('rests by day and sleeps at night, the owl the other way round; all but the whales shelter from rain', () => {
  const mood = (k: BeastKind, a: Air): string => LIVES[k].mood(a);
  expect(KINDS.map((k) => mood(k, DAY))).toEqual(['rest', 'sleep', 'rest', 'rest', 'rest']);
  expect(KINDS.map((k) => mood(k, { ...DAY, night: true }))).toEqual(['sleep', 'rest', 'sleep', 'sleep', 'sleep']);
  expect(KINDS.map((k) => mood(k, { ...DAY, wet: true }))).toEqual(['shelter', 'shelter', 'shelter', 'shelter', 'rest']);
});

it('a family stays small: one draw under 1,900 triangles', () => {
  for (const k of KINDS) {
    const g = new FamilyRig(new MeshBasicMaterial(), BREEDS[k](), FAMILY[k].sizes.length).mesh.geometry;
    expect((g.index?.count ?? g.getAttribute('position').count) / 3, k).toBeLessThan(1900);
  }
});
