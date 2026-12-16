import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Path, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintPlace } from '../world/dressing';
import type { BoatLook } from './boat-look';

/** Vertex roles the boatyard recolours: fixed paint, hull, sail, trim (stripe and gunwale band). */
export const Role = { fixed: 0, hull: 1, sail: 2, trim: 3, stripe: 4, half: 5, both: 6 } as const;

const WOOD = 0xb97a4a;
const WOOD_DARK = 0x8a5636;
const DECK = 0xe0b07a;
const ROPE = 0xf4e6cc;
const INK = 0x2b2f3a;

/** Heights (m) above the waterline: hull top, gunwale rim top, deck, the stern bench top and the masthead. */
export const BOAT = { top: 0.5, rim: 0.59, deck: 0.18, bench: 0.6, benchZ: -1.25, mast: 4.6, mastZ: 0.55, length: 5.2 } as const;

/** Hull outline seen from above (x across, z along; bow +z). */
const OUTLINE: readonly [number, number][] = [
  [0, 2.65], [0.55, 2.05], [0.88, 1.2], [1.0, 0.2], [0.98, -1.2], [0.8, -2.0], [0.4, -2.25], [-0.4, -2.25], [-0.8, -2.0], [-0.98, -1.2], [-1.0, 0.2], [-0.88, 1.2], [-0.55, 2.05],
];

type Part = { g: BufferGeometry; role: number };

/** The kid's sloop, faceted plastic in the campus palette: one geometry, a role per vertex (`Role`), facing +z, waterline at y 0. */
export function boatGeometry(): { geometry: BufferGeometry; roles: Uint8Array } {
  const parts: Part[] = [];
  const add = (g: BufferGeometry, colour: number, role: number, x = 0, y = 0, z = 0, yaw = 0) => parts.push({ g: paintPlace(g, colour, x, y, z, yaw), role });
  // Hull shell: the outline with the inside cut out, tapering to a narrow keel line.
  const shell = new Shape(OUTLINE.map(([x, z]) => new Vector2(x, -z)));
  shell.holes.push(new Path(OUTLINE.map(([x, z]) => new Vector2(x * 0.86, -(z * 0.9 - 0.05)))));
  const hull = new ExtrudeGeometry(shell, { depth: 1.05, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -0.55, 0);
  taper(hull, -0.55, 0.62, 0.82);
  add(hull, 0xffffff, Role.hull);
  // Bottom of the hull: a closed keel plate under the waterline.
  const keel = new ExtrudeGeometry(new Shape(OUTLINE.map(([x, z]) => new Vector2(x * 0.62, -z * 0.8))), { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.62, 0);
  add(keel, 0xffffff, Role.hull);
  // Trim band round the hull and the gunwale rim on top.
  const band = new Shape(OUTLINE.map(([x, z]) => new Vector2(x * 1.025, -z * 1.012)));
  band.holes.push(new Path(OUTLINE.map(([x, z]) => new Vector2(x * 0.9, -(z * 0.93 - 0.04)))));
  add(new ExtrudeGeometry(band, { depth: 0.13, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 0.16, 0), 0xffffff, Role.trim);
  const rim = new Shape(OUTLINE.map(([x, z]) => new Vector2(x * 1.04, -z * 1.02)));
  rim.holes.push(new Path(OUTLINE.map(([x, z]) => new Vector2(x * 0.84, -(z * 0.88 - 0.06)))));
  add(new ExtrudeGeometry(rim, { depth: BOAT.rim - BOAT.top, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, BOAT.top, 0), WOOD, Role.fixed);
  // Deck planks inside the shell.
  const deck = new ExtrudeGeometry(new Shape(OUTLINE.map(([x, z]) => new Vector2(x * 0.88, -(z * 0.91 - 0.05)))), { depth: 0.06, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, BOAT.deck - 0.06, 0);
  add(deck, DECK, Role.fixed);
  for (const z of [-1.6, -0.9, -0.2, 0.5, 1.2]) add(new BoxGeometry(1.5, 0.012, 0.04), WOOD, Role.fixed, 0, BOAT.deck + 0.006, z);
  // Stern bench, the tiller and the rudder.
  add(new BoxGeometry(1.5, 0.08, 0.5), WOOD, Role.fixed, 0, BOAT.bench - 0.04, BOAT.benchZ);
  add(new BoxGeometry(0.1, BOAT.bench - BOAT.deck - 0.08, 0.1), WOOD_DARK, Role.fixed, 0.6, (BOAT.bench + BOAT.deck) / 2 - 0.04, BOAT.benchZ);
  add(new BoxGeometry(0.1, BOAT.bench - BOAT.deck - 0.08, 0.1), WOOD_DARK, Role.fixed, -0.6, (BOAT.bench + BOAT.deck) / 2 - 0.04, BOAT.benchZ);
  add(new BoxGeometry(0.08, 0.08, 1.0).rotateX(-0.25), WOOD_DARK, Role.fixed, 0, 0.78, -2.05);
  add(new BoxGeometry(0.1, 0.9, 0.55), 0xffffff, Role.trim, 0, -0.1, -2.45);
  // Mast, boom, bowsprit, a cleat of rope.
  add(new CylinderGeometry(0.07, 0.09, BOAT.mast - BOAT.deck, 7), WOOD, Role.fixed, 0, (BOAT.mast + BOAT.deck) / 2, BOAT.mastZ);
  add(new SphereGeometry(0.12, 6, 4), 0xf5cd30, Role.fixed, 0, BOAT.mast + 0.05, BOAT.mastZ);
  add(new CylinderGeometry(0.055, 0.055, 2.7, 6).rotateX(Math.PI / 2).translate(0, 0, -1.35), WOOD_DARK, Role.fixed, 0, 1.05, BOAT.mastZ, SWING);
  add(new CylinderGeometry(0.05, 0.06, 1.1, 6).rotateX(Math.PI / 2 - 0.2), WOOD_DARK, Role.fixed, 0, 0.62, 2.95);
  add(new CylinderGeometry(0.11, 0.11, 0.12, 8), ROPE, Role.fixed, 0, BOAT.deck + 0.06, 1.65);
  // Life ring on the port side, red and white quarters.
  const ring = new TorusGeometry(0.26, 0.07, 6, 12).rotateY(Math.PI / 2);
  const ringG = paintPlace(ring, 0xffffff, -0.98, 0.25, -0.6, 0);
  stripeRing(ringG, -0.6);
  parts.push({ g: ringG, role: Role.fixed });
  // Stern lantern.
  add(new CylinderGeometry(0.03, 0.03, 0.9, 5), INK, Role.fixed, 0.55, 0.95, -2.0);
  add(new BoxGeometry(0.2, 0.24, 0.2), 0xffd65a, Role.fixed, 0.55, 1.45, -2.0);
  add(new BoxGeometry(0.26, 0.05, 0.26), INK, Role.fixed, 0.55, 1.6, -2.0);
  // Mainsail in horizontal strips (patterns colour whole strips), and the jib.
  parts.push(...mainsail());
  add(triangle([0, BOAT.mast - 0.55, BOAT.mastZ + 0.08], [0, 0.72, 3.4], [0, 0.95, BOAT.mastZ + 0.35]), 0xffffff, Role.sail);
  // Pennant halyard rope from the masthead to the bowsprit.
  add(new CylinderGeometry(0.015, 0.015, 4.85, 4).rotateX(Math.atan2(3.4 - BOAT.mastZ, BOAT.mast - 0.6)), ROPE, Role.fixed, 0, (BOAT.mast + 0.6) / 2, (BOAT.mastZ + 3.4) / 2);
  for (const p of parts) for (const name of Object.keys(p.g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') p.g.deleteAttribute(name);
  const geometry = mergeGeometries(parts.map((p) => p.g), false)!;
  const roles = new Uint8Array(geometry.getAttribute('position').count);
  let o = 0;
  for (const p of parts) {
    const n = p.g.getAttribute('position').count;
    roles.fill(p.role, o, o + n);
    o += n;
  }
  for (const p of parts) p.g.dispose();
  return { geometry, roles };
}

/** The hull seen from above, flat at the rim's top: drawn depth-only so the sea never shows inside the hull. */
export function hullCap(): BufferGeometry {
  return new ShapeGeometry(new Shape(OUTLINE.map(([x, z]) => new Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, BOAT.rim, 0);
}

/** Recolours the boat's roles in place (one colour upload): hull, sail with its pattern, trim. */
export function paintBoat(g: BufferGeometry, roles: Uint8Array, look: BoatLook): void {
  const colour = g.getAttribute('color') as BufferAttribute;
  const hull = new Color(look.hull);
  const sail = new Color(look.sail);
  const trim = new Color(look.trim);
  const stripe = look.pattern === 'stripes' ? trim : sail;
  const half = look.pattern === 'half' ? trim : sail;
  const both = look.pattern === 'plain' ? sail : trim;
  for (let i = 0; i < roles.length; i++) {
    const r = roles[i];
    const c = r === Role.hull ? hull : r === Role.sail ? sail : r === Role.trim ? trim : r === Role.stripe ? stripe : r === Role.half ? half : r === Role.both ? both : null;
    if (c) colour.setXYZ(i, c.r, c.g, c.b);
  }
  colour.needsUpdate = true;
}

/** How far the boom and mainsail swing out from the centreline (rad): clear of the kid, and the cloth shows from behind. */
const SWING = 0.55;

/** The mainsail from tack (above the boom) to head to clew, cut in six strips: stripes colour strips 2 and 4, half the top three. */
function mainsail(): Part[] {
  const tack = [0, 1.12, BOAT.mastZ - 0.1];
  const head = [0, BOAT.mast - 0.15, BOAT.mastZ - 0.1];
  const clew = [0, 1.12, BOAT.mastZ - 2.6];
  const strips = 6;
  const out: Part[] = [];
  for (let k = 0; k < strips; k++) {
    const t0 = k / strips;
    const t1 = (k + 1) / strips;
    const luff0 = lerp(tack, head, t0);
    const luff1 = lerp(tack, head, t1);
    const leech0 = lerp(clew, head, t0);
    const leech1 = lerp(clew, head, t1);
    const g = quad(luff0, leech0, leech1, luff1);
    // A little belly: the middle of the cloth bulges to starboard.
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const along = (BOAT.mastZ - 0.1 - z) / 2.5;
      pos.setX(i, pos.getX(i) + Math.sin(Math.PI * Math.min(1, Math.max(0, along))) * 0.22 * (1 - (k + 0.5) / strips));
    }
    g.translate(0, 0, -BOAT.mastZ).rotateY(SWING).translate(0, 0, BOAT.mastZ);
    g.computeVertexNormals();
    const role = k === 3 ? Role.both : k > 3 ? Role.half : k === 1 ? Role.stripe : Role.sail;
    out.push({ g: paintPlace(g, 0xffffff, 0, 0, 0, 0), role });
  }
  return out;
}

/** Height of a flag at the masthead and its width (m). */
export const FLAG_SIZE = { w: 1.1, h: 0.8 } as const;

/** The flag cloth: a grid hanging off the mast top towards -z, uv over the drawing (left edge at the pole). */
export function flagGeometry(): BufferGeometry {
  const cols = 8;
  const rows = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      pos.push(0, BOAT.mast + 0.1 - (r / rows) * FLAG_SIZE.h, BOAT.mastZ - 0.08 - (c / cols) * FLAG_SIZE.w);
      uv.push(c / cols, 1 - r / rows);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Narrows the lower part of a hull towards the keel (x by `bottomX`, z by `bottomZ` at the bottom). */
function taper(g: BufferGeometry, bottom: number, bottomX: number, bottomZ: number): void {
  const pos = g.getAttribute('position');
  g.computeBoundingBox();
  const top = g.boundingBox!.max.y;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (top - pos.getY(i)) / (top - bottom)));
    const k = t * t;
    pos.setX(i, pos.getX(i) * (1 + (bottomX - 1) * k));
    pos.setZ(i, pos.getZ(i) * (1 + (bottomZ - 1) * k) + 0.25 * k);
  }
}

function stripeRing(g: BufferGeometry, cz: number): void {
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const red = new Color(0xe23d2b);
  for (let t = 0; t < pos.count; t += 3) {
    const a = Math.atan2(pos.getY(t) - 0.25, pos.getZ(t) - cz);
    if (Math.floor(((a + Math.PI) / (Math.PI * 2)) * 4) % 2 === 0) for (let k = 0; k < 3; k++) col.setXYZ(t + k, red.r, red.g, red.b);
  }
}

function lerp(a: number[], b: number[], t: number): number[] {
  return [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t];
}

function quad(a: number[], b: number[], c: number[], d: number[]): BufferGeometry {
  const g = new BufferGeometry();
  // Both faces: the sail is seen from either side.
  const p = [...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c];
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  return g;
}

function triangle(a: number[], b: number[], c: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...b]), 3));
  return g;
}
