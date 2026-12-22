import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { animalGeometry } from '../../src/world/critter-models';

/** Vertices painted this sRGB colour. */
function painted(kind: 'duck' | 'cat' | 'dog', hex: number): { z: number; y: number }[] {
  const g = animalGeometry(kind);
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const c = new Color(hex);
  const out: { z: number; y: number }[] = [];
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 1e-4) out.push({ z: pos.getZ(i), y: pos.getY(i) });
  }
  return out;
}

describe('animals wear a friendly face', () => {
  for (const kind of ['duck', 'cat', 'dog'] as const) {
    it(`${kind}: two ink eyes with white highlights high on the front of the body, a rosy nose or ears on the pets`, () => {
      const eyes = painted(kind, 0x2b2f3a).filter((p) => (kind === 'duck' ? p.y > 0.3 && p.z > 0 : p.y > 0.75));
      const eyeTop = Math.min(...eyes.map((p) => p.y));
      const shine = painted(kind, 0xffffff).filter((p) => p.y > eyeTop && p.z > Math.min(...eyes.map((q) => q.z)));
      expect(eyes.length).toBeGreaterThanOrEqual(2 * 36);
      expect(shine.length).toBeGreaterThanOrEqual(2 * 36);
      if (kind !== 'duck') expect(painted(kind, 0xff8a9a).length).toBeGreaterThanOrEqual(36);
      expect(Math.min(...eyes.map((p) => p.z))).toBeGreaterThan(kind === 'duck' ? 0.2 : 0.51);
    });
  }

  it('each kind has its own markings (more parts than the plain T1309 boxes)', () => {
    const tris = (k: 'duck' | 'cat' | 'dog') => animalGeometry(k).getAttribute('position').count / 3;
    expect(tris('duck')).toBeGreaterThan(4 * 12 + 9 * 12);
    expect(tris('cat')).toBeGreaterThan(10 * 12 + 9 * 12);
    expect(tris('dog')).toBeGreaterThan(10 * 12 + 9 * 12);
  });
});
