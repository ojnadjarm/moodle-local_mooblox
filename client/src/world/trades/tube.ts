import { Vector3, type BufferGeometry } from 'three';
import { skin, type Paint } from '../loft';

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
