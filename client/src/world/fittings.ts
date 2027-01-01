import { CylinderGeometry } from 'three';
import { paintPlace, type District } from './dressing';
import { FLAME, lantern } from './land';
import { dropUndersides, KERB, kerbArc, kerbRun } from './landmarks/kerb';
import { bakeAo, box } from './landmarks/shapes';
import { HUB_THEME } from './landmarks/themes';
import type { LookPalette } from './look';
import { tone } from './props/craft';
import { PropColour } from './props/prop-shapes';
import { SWING_BED, swings } from './swings';
import { grove, type Grove, type Species } from './tree';

/** What every island's ground is fitted with: kerbs, lanterns, groves and swings, each laid into a district in world space. */

/** How close (m) a kid comes to a trunk's middle. */
const TRUNK = 0.4;

/** A kerb round paving of radius `R` from angle `a0` to `a1`; returns the radius of its middle line. */
export function kerbRing(d: District, p: LookPalette, x: number, z: number, R: number, a0: number, a1: number): number {
  const r = R + KERB.w / 2 - 0.08;
  d.terrain.push({ geometry: kerbArc(r, a0, a1, p.trim, Math.round(R * 100 + a0 * 10)).translate(x, 0.005, z), solid: false, detail: true });
  d.kerbs?.push({ kind: 'arc', x, z, r, a0, a1 });
  return r;
}

/** A straight kerb `len` long, its middle at (x, z), `lift` m up. */
export function kerbLine(d: District, p: LookPalette, x: number, z: number, yaw: number, len: number, lift = 0): void {
  const seed = (Math.round(x * 10) * 73856093) ^ (Math.round(z * 10) * 19349663);
  d.terrain.push({ geometry: kerbRun(len, p.trim, seed).rotateY(yaw).translate(x, lift, z), solid: false, detail: true });
  d.kerbs?.push({ kind: 'run', x, z, yaw, len });
}

/** A lantern as on the sections' bridges, its foot at (x, y, z); on a wide island it is seen as far as its post. */
export function hangLantern(d: District, x: number, y: number, z: number): void {
  lantern((geometry) => void d.terrain.push({ geometry, solid: false, detail: !d.wide }), x, y, z);
  d.glow.push(paintPlace(new CylinderGeometry(0.13, 0.11, 0.32, 6), PropColour.lamp, x, y + FLAME, z, 0));
}

/** The reach (m) of a lantern's own post. */
export const POST_R = 0.35;

/** A lantern on a cut-stone post of its own, on ground at height `y`. */
export function lightPost(d: District, p: LookPalette, x: number, y: number, z: number, yaw: number): void {
  const [post, cap] = [box(0.5, 0.86, 0.5, p.trim, 0, 0, 0), box(0.62, 0.1, 0.62, p.trimShade, 0, 0.86, 0)];
  for (const g of [bakeAo(post, 0, 0.4, 0.3), cap]) d.terrain.push({ geometry: g.rotateY(yaw).translate(x, y, z), solid: true, detail: false });
  hangLantern(d, x, y + 0.96, z);
}

/** A tree or a grove with its middle at (x, y, z), its trunks walls to the kid; returns where they stand. */
export function plantTrees(d: District, g: Grove, x: number, y: number, z: number): { x: number; z: number }[] {
  const lod = d.wide && g.far ? 'near' as const : undefined;
  d.terrain.push({ geometry: g.solid.translate(x, y, z), solid: false, detail: false, lod }, { geometry: g.loose.translate(x, y, z), solid: false, detail: true });
  if (lod) d.terrain.push({ geometry: g.far!.translate(x, y, z), solid: false, detail: false, lod: 'far' });
  return g.trunks.map(([tx, tz]) => {
    d.blockers.push(new CylinderGeometry(TRUNK, TRUNK, 4, 6, 1, true).translate(x + tx, y + 2, z + tz));
    return { x: x + tx, z: z + tz };
  });
}

/** A grove of three, never twice the same. */
export function plantGrove(d: District, species: Species, x: number, y: number, z: number): { x: number; z: number }[] {
  return plantTrees(d, grove(species, Math.round(x * 97 + z * 7919) >>> 0), x, y, z);
}

/** The swings on their kerbed sand, front turned to `face`. */
export function swingBed(d: District, p: LookPalette, x: number, z: number, face: number): void {
  d.terrain.push({ geometry: paintPlace(dropUndersides(new CylinderGeometry(SWING_BED, SWING_BED, 0.07, 28)), p.sand, x, 0.035, z, 0), solid: false, detail: false });
  const { solid, loose } = swings(HUB_THEME.accent, PropColour.coral, tone(p.sand, 0.8));
  for (const g of [solid, loose]) d.terrain.push({ geometry: g.rotateY(face).translate(x, 0.07, z), solid: g === solid, detail: g !== solid && !d.wide, shadeless: g !== solid });
}
