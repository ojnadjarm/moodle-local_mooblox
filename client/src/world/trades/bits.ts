import { Vector3, type BufferGeometry } from 'three';
import { LIT } from '../clockwork';
import { box, prism, without } from '../landmarks/shapes';
import { skin, tag, type Paint } from '../loft';
import { Surface, type SurfaceId } from '../surfaces';

export const BRASS = 0xf0b843;
export const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
/** `g` without the face it stands on. */
export const standing = (g: BufferGeometry): BufferGeometry => without(g, 0, -1, 0);
/** Plain colour for what has no surface of its own. */
export const plain = (g: readonly BufferGeometry[]): BufferGeometry[] => g.map((x) => (x.getAttribute('surface') ? x : tag(x, Surface.metal)));
/** A box without its back. */
export const front = (...a: Parameters<typeof box>): BufferGeometry => without(box(...a), 0, 0, -1);

/** A lit lantern under a brass cap, hung `cord` m below (x, y, z). */
export const lantern = (x: number, y: number, z: number, cord: number): BufferGeometry[] => [
  prism(0.17, 0.14, 0.32, 6, LIT, x, y - cord - 0.52, z), prism(0.03, 0.22, 0.2, 6, BRASS, x, y - cord - 0.2, z), limb([[x, y - cord - 0.02, z, 0.03], [x, y, z, 0.03]], 0x3d4158, 4),
];

/** A limb along `path` ([x, y, z, radius, flatness]) that never twists, also straight up and down: each ring turns on from the last. */
export function limb(path: readonly (readonly [number, number, number, number, number?])[], paint: Paint, sides = 6): BufferGeometry {
  const at = path.map(([x, y, z]) => new Vector3(x, y, z));
  const side = new Vector3();
  const rings = path.map(([, , , r, flat = 1], i) => {
    const t = at[Math.min(at.length - 1, i + 1)]!.clone().sub(at[Math.max(0, i - 1)]!).normalize();
    if (!i) side.set(0, 1, 0).cross(t).lengthSq() < 0.02 && side.set(1, 0, 0);
    side.addScaledVector(t, -side.dot(t)).normalize();
    const up = t.clone().cross(side);
    return Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return at[i]!.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * flat);
    });
  });
  return skin(rings, paint);
}
