import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { block, join, limb, loft, painted, plate, skin, tag } from '../world/loft';
import { Surface } from '../world/surfaces';
import type { BoatLook } from './boat-look';

/** Vertex roles the boatyard recolours: fixed paint, hull, sail, trim (top strake, horns, crest, rudder), the sail's panels by pattern. */
export const Role = { fixed: 0, hull: 1, sail: 2, trim: 3, stripe: 4, half: 5, both: 6 } as const;

const WOOD = 0xb97a4a;
const WOOD_DARK = 0x8a5636;
const DECK = 0xe0b07a;
const ROPE = 0xf4e6cc;
const CREAM = 0xfff1d6;
const INK = 0x2b2f3a;
const LAMP = 0xffd65a;

/** Heights (m) above the waterline: the gunwale's top amidships, deck, the stern bench top, the masthead; `crown` the dragon's head, `bow` how far ahead it is. */
export const BOAT = { rim: 0.62, deck: 0.18, bench: 0.6, benchZ: -1.25, mast: 5.7, mastZ: 0.55, crown: 2.75, bow: 3.45 } as const;

/** The hull from stern to bow: [z, half beam, gunwale height, keel depth]. */
export const FRAMES: readonly (readonly [number, number, number, number])[] = [
  [-3.0, 0.07, 1.12, 0.1], [-2.6, 0.46, 0.92, -0.2], [-2.0, 0.84, 0.74, -0.42], [-1.2, 1.07, 0.64, -0.55], [-0.2, 1.15, BOAT.rim, -0.6],
  [0.8, 1.09, 0.64, -0.58], [1.6, 0.87, 0.74, -0.48], [2.3, 0.53, 0.94, -0.3], [2.8, 0.22, 1.16, -0.08], [3.05, 0.06, 1.32, 0.1],
];
/** How full the hull is at each plank's lower and upper edge: [share of the height, share of the beam]. */
const PLANKS = [[0, 0.05], [0.24, 0.6], [0.5, 0.85], [0.75, 0.96], [1, 1]] as const;
/** How far each plank laps over the one below (m). */
const LAP = 0.045;

type Part = { g: BufferGeometry; role: number };
type P3 = readonly [number, number, number];
type Add = (role: number, ...g: BufferGeometry[]) => void;
/** Adds parts in bare wood. */
type Timber = (...g: BufferGeometry[]) => void;

/** One mesh of the boat: its geometry and a role per vertex (`Role`). */
export interface BoatPart {
  readonly geometry: BufferGeometry;
  readonly roles: Uint8Array;
}

/** The kid's boat without its sails: a small clinker-built dragon, awake. Facing +z, waterline at y 0. */
export function boatGeometry(): BoatPart {
  const parts: Part[] = [];
  const add: Add = (role, ...g) => void parts.push(...g.map((x) => ({ g: x, role })));
  const timber: Timber = (...g) => add(Role.fixed, ...g.map((x) => tag(x, Surface.wood)));
  // Planks lapped over each other, the top one in the trim colour; the inside, the deck and the gunwale in wood.
  const rib = (k: number, share: readonly [number, number], out: number): [number, number, number] => {
    const [z, beam, rim, keel] = FRAMES[k]!;
    return [beam * share[1] + out, keel + (rim - keel) * share[0], z];
  };
  for (let i = 0; i + 1 < PLANKS.length; i++) {
    const quads: P3[][] = [];
    for (let k = 0; k + 1 < FRAMES.length; k++) {
      const low = [rib(k, PLANKS[i]!, i ? LAP : 0), rib(k + 1, PLANKS[i]!, i ? LAP : 0)] as const;
      const high = [rib(k, PLANKS[i + 1]!, 0), rib(k + 1, PLANKS[i + 1]!, 0)] as const;
      quads.push([high[0], high[1], low[1], low[0]]);
      if (i) quads.push([low[0], low[1], rib(k + 1, PLANKS[i]!, 0), rib(k, PLANKS[i]!, 0)]);
    }
    add(i === 3 ? Role.trim : Role.hull, tag(mirrored(quads, 0xffffff), Surface.wood));
  }
  const inner: P3[][] = [];
  const deck: P3[][] = [];
  const rail: P3[][] = [];
  for (let k = 0; k + 1 < FRAMES.length; k++) {
    const [a, b] = [FRAMES[k]!, FRAMES[k + 1]!];
    const inside = ([, beam]: typeof a): number => Math.max(0.01, beam - 0.12);
    const outside = ([, beam]: typeof a): number => beam + 0.05;
    const up = 0.07;
    inner.push([[inside(b), b[2], b[0]], [inside(a), a[2], a[0]], [inside(a), BOAT.deck - 0.1, a[0]], [inside(b), BOAT.deck - 0.1, b[0]]]);
    deck.push([[0, BOAT.deck, a[0]], [0, BOAT.deck, b[0]], [inside(b), BOAT.deck, b[0]], [inside(a), BOAT.deck, a[0]]]);
    rail.push([[inside(a), a[2] + up, a[0]], [inside(b), b[2] + up, b[0]], [outside(b), b[2] + up, b[0]], [outside(a), a[2] + up, a[0]]]);
    rail.push([[outside(a), a[2] - 0.05, a[0]], [outside(a), a[2] + up, a[0]], [outside(b), b[2] + up, b[0]], [outside(b), b[2] - 0.05, b[0]]]);
    rail.push([[inside(a), a[2] + up, a[0]], [inside(a), a[2] - 0.05, a[0]], [inside(b), b[2] - 0.05, b[0]], [inside(b), b[2] + up, b[0]]]);
  }
  timber(mirrored(inner, WOOD_DARK), mirrored(deck, DECK), mirrored(rail, WOOD));
  for (const [z, w] of [[-1.9, 1.3], [-0.55, 1.95], [0.1, 1.98], [1.2, 1.7], [1.8, 1.2]] as const) timber(block(w, 0.03, 0.05, WOOD, 0, BOAT.deck + 0.015, z));
  // Stern bench, a thwart at the mast, the steering oar on the right with its tiller to the kid's hand.
  timber(block(1.95, 0.09, 0.5, WOOD, 0, BOAT.bench - 0.045, BOAT.benchZ), ...[-0.6, 0.6].map((x) => block(0.1, 0.34, 0.12, WOOD_DARK, x, 0.35, BOAT.benchZ)));
  timber(limb([[1.02, 1.12, -1.95, 0.05], [1.28, 0.1, -2.35, 0.06]], WOOD_DARK, 5), limb([[1.02, 1.08, -1.95, 0.04], [0.42, 0.98, -1.75, 0.045]], WOOD_DARK, 5));
  add(Role.trim, plate([[1.25, 0.32, -2.12], [1.22, 0.32, -2.48], [1.42, -0.6, -2.78], [1.44, -0.65, -2.2]], 0.07, 0xffffff));
  // A coil of rope and the kid's sea chest by the mast.
  add(Role.fixed, limb([[0, BOAT.deck, 1.75, 0.2], [0, BOAT.deck + 0.14, 1.75, 0.2]], ROPE, 7), block(0.59, 0.1, 0.4, LAMP, -0.5, BOAT.deck + 0.37, 0.95));
  timber(block(0.55, 0.32, 0.36, WOOD_DARK, -0.5, BOAT.deck + 0.16, 0.95));
  dragon(add);
  // Mast with its golden knob.
  timber(limb([[0, BOAT.deck, BOAT.mastZ, 0.1], [0, BOAT.mast, BOAT.mastZ, 0.065]], WOOD, 6));
  add(Role.fixed, limb([[0, BOAT.mast - 0.02, BOAT.mastZ, 0.09], [0, BOAT.mast + 0.08, BOAT.mastZ, 0.14], [0, BOAT.mast + 0.2, BOAT.mastZ, 0.03]], LAMP, 6));
  return merged(parts);
}

/** The sails, round the mast (x and z 0 there) so they fold against it: a dragon's wing astern and the jib, a small one, ahead. */
export function wingGeometry(): BoatPart {
  const parts: Part[] = [];
  wing((role, ...g) => void parts.push(...g.map((x) => ({ g: x, role }))));
  const part = merged(parts);
  part.geometry.translate(0, 0, -BOAT.mastZ);
  return part;
}

function merged(parts: readonly Part[]): BoatPart {
  const geometry = join(parts.map((p) => p.g));
  const roles = new Uint8Array(geometry.getAttribute('position').count);
  let o = 0;
  for (const p of parts) {
    const n = p.g.getAttribute('position').count;
    roles.fill(p.role, o, o + n);
    o += n;
    p.g.dispose();
  }
  return { geometry, roles };
}

/** The dragon the hull is: neck and head at the bow, wide awake; at the stern the tail, curled aside, carrying the lantern. */
function dragon(add: Add): void {
  const z = BOAT.bow;
  add(Role.hull, limb([[0, -0.15, 2.72, 0.2], [0, 0.55, 3.0, 0.3], [0, 1.2, 3.22, 0.3], [0, 1.8, 3.26, 0.26], [0, 2.3, 3.28, 0.26]], 0xffffff, 6));
  const y = 2.42;
  add(Role.hull,
    loft([{ z: z - 0.62, y: y + 0.02, w: 0.24, h: 0.24 }, { z: z - 0.32, y: y + 0.06, w: 0.42, h: 0.35 }, { z: z + 0.12, y: y + 0.02, w: 0.38, h: 0.3 }, { z: z + 0.72, y: y - 0.04, w: 0.3, h: 0.21 }, { z: z + 0.86, y: y - 0.05, w: 0.22, h: 0.13 }], 0xffffff),
    ...[-1, 1].map((s) => block(0.26, 0.12, 0.34, 0xffffff, s * 0.3, y + 0.42, z + 0.02, 1.15)),
    ...[-1, 1].map((s) => plate([[s * 0.36, y + 0.16, z - 0.3], [s * 0.9, y + 0.5, z - 0.62], [s * 0.86, y + 0.12, z - 0.6], [s * 0.72, y - 0.12, z - 0.5], [s * 0.36, y - 0.16, z - 0.36]], 0.07, 0xffffff)));
  add(Role.fixed,
    loft([{ z: z - 0.2, y: y - 0.32, w: 0.3, h: 0.09 }, { z: z + 0.62, y: y - 0.34, w: 0.24, h: 0.08 }], CREAM),
    ...[-1, 1].flatMap((s) => [
      block(0.1, 0.3, 0.3, 0xffffff, s * 0.4, y + 0.2, z + 0.08), block(0.06, 0.24, 0.17, INK, s * 0.45, y + 0.19, z + 0.13), block(0.04, 0.08, 0.07, 0xffffff, s * 0.49, y + 0.26, z + 0.17),
      block(0.08, 0.07, 0.08, INK, s * 0.13, y + 0.14, z + 0.76), block(0.07, 0.13, 0.08, 0xffffff, s * 0.19, y - 0.27, z + 0.68, 0.3),
    ]));
  // Horns, a crest down the neck, plates on the throat, a crest and a lantern on the tail.
  add(Role.trim,
    ...[-1, 1].map((s) => limb([[s * 0.24, y + 0.34, z - 0.28, 0.13], [s * 0.42, y + 0.68, z - 0.56, 0.11], [s * 0.46, y + 1.05, z - 0.66, 0.07], [s * 0.4, y + 1.3, z - 0.56, 0.015]], 0xffffff, 5)),
    ...[[2.3, 2.98], [1.75, 2.98], [1.2, 2.92]].map(([h, d], i) => plate([[0, h! - 0.2, d! + 0.06], [0, h! + 0.24, d! - 0.3 + i * 0.03], [0, h! + 0.2, d! + 0.06]], 0.09, 0xffffff)),
    ...[0.62, 1.02, 1.42, 1.82].map((h, i) => block(0.4 - i * 0.03, 0.26, 0.12, 0xffffff, 0, h, [3.34, 3.48, 3.55, 3.54][i]!, 0.7)));
  add(Role.hull, limb([[0, -0.1, -2.72, 0.16], [0, 0.6, -3.02, 0.24], [-0.1, 1.2, -3.3, 0.21], [-0.45, 1.72, -3.46, 0.17], [-0.92, 1.95, -3.32, 0.13], [-1.16, 1.86, -3.04, 0.09]], 0xffffff, 6));
  add(Role.trim, plate([[-1.0, 1.98, -3.2], [-1.5, 2.36, -3.0], [-1.56, 1.9, -2.72], [-1.2, 1.78, -2.95]], 0.08, 0xffffff), ...([[-0.02, 1.0, -3.42], [-0.3, 1.62, -3.6]] as const).map(([x, h, d]) => plate([[x, h - 0.2, d + 0.06], [x - 0.04, h + 0.16, d - 0.24], [x - 0.02, h + 0.2, d + 0.08]], 0.08, 0xffffff)));
  add(Role.fixed, limb([[-1.16, 1.84, -2.98, 0.02], [-1.16, 1.56, -2.98, 0.02]], INK, 4), block(0.24, 0.28, 0.24, LAMP, -1.16, 1.38, -2.98), block(0.3, 0.06, 0.3, INK, -1.16, 1.55, -2.98, 1.1), block(0.28, 0.05, 0.28, INK, -1.16, 1.22, -2.98));
}

/** How far the wing swings out from the centreline (rad): clear of the kid, and the cloth shows from behind. */
const SWING = 0.55;
/** The wrist on the mast the wing's fingers spread from, and their tips: [metres aft of the mast, height]. */
export const WRIST = 4.45;
export const TIPS = [[2.15, 5.45], [3.1, 4.05], [3.2, 2.55], [2.65, 1.2], [0.06, 1.2]] as const;

/** The role of each panel of the wing, top down: stripes colour the second and the last, half the top two. */
export const PANELS = [Role.half, Role.both, Role.sail, Role.stripe] as const;
/** Whether a sail panel of `role` wears the trim colour under `pattern`. */
export function inTrim(role: number, pattern: BoatLook['pattern']): boolean {
  return pattern === 'plain' ? false : role === Role.both || role === (pattern === 'half' ? Role.half : Role.stripe);
}

/** The mainsail: a dragon's wing, four panels of cloth between five fingers, scalloped along its edge; and the jib, a small wing ahead of the mast. */
function wing(add: Add): void {
  const timber: Timber = (...g) => add(Role.fixed, ...g.map((x) => tag(x, Surface.wood)));
  const [s, c] = [Math.sin(SWING), Math.cos(SWING)];
  const at = (aft: number, y: number, belly = 0): P3 => [-aft * s + belly * c, y, BOAT.mastZ - aft * c - belly * s];
  const w = at(0.06, WRIST);
  for (let k = 0; k + 1 < TIPS.length; k++) {
    const [a, b] = [TIPS[k]!, TIPS[k + 1]!];
    const pull = k === 3 ? 0.1 : 0.2;
    const m = [(a[0] + b[0]) / 2 * (1 - pull) + 0.06 * pull, ((a[1] + b[1]) / 2) * (1 - pull) + WRIST * pull] as const;
    const half = (p: readonly [number, number], belly: number): P3 => at((p[0] + 0.06) / 2, (p[1] + WRIST) / 2, belly);
    add(PANELS[k]!, panel(w, half(a, 0), half(m, 0.3), half(b, 0), at(a[0], a[1]), at(m[0], m[1], 0.18), at(b[0], b[1])));
  }
  for (const [i, tip] of TIPS.slice(0, 4).entries()) {
    const [x, y, z] = at(tip[0] * 1.04, tip[1] + (tip[1] - WRIST) * 0.04);
    timber(limb([[w[0], w[1], w[2], 0.07], [x, y, z, 0.035]], WOOD_DARK, 4));
    if (i < 3) add(Role.trim, limb([[x, y, z, 0.06], [...at(tip[0] * 1.13, tip[1] + (tip[1] - WRIST) * 0.13 - 0.05), 0.01]], 0xffffff, 4));
  }
  // The boom, from the mast to the lowest finger.
  timber(limb([[...at(0, 1.12), 0.06], [...at(TIPS[3][0] + 0.1, 1.14), 0.05]], WOOD_DARK, 5));
  const top: P3 = [0, 4.0, BOAT.mastZ + 0.1];
  const feet: P3[] = [[0, 1.75, 2.95], [0.12, 1.1, 1.95], [0, 1.15, 0.9]];
  for (let k = 0; k < 2; k++) {
    const [a, b] = [feet[k]!, feet[k + 1]!];
    const mix = (p: P3, q: P3, t: number, x = 0): P3 => [p[0] + (q[0] - p[0]) * t + x, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const m = mix(mix(a, b, 0.5), top, 0.12, 0.1);
    add(k ? Role.sail : Role.stripe, panel(top, mix(top, a, 0.5), mix(top, m, 0.5, 0.14), mix(top, b, 0.5), a, m, b));
  }
  add(Role.fixed, limb([[...top, 0.02], [...feet[0]!, 0.02]], ROPE, 3));
  timber(limb([[...top, 0.03], [...feet[1]!, 0.03]], WOOD_DARK, 4));
}

/** Cloth between two fingers, seen from both sides: from the wrist `w` over a bellied middle (`a`, `m`, `b`) to its edge (`A`, `M`, `B`). */
function panel(w: P3, a: P3, m: P3, b: P3, A: P3, M: P3, B: P3): BufferGeometry {
  const tris = [[w, a, m], [w, m, b], [a, A, M], [a, M, m], [m, M, b], [b, M, B]] as const;
  return tag(flat(tris.flatMap(([p, q, r]) => [[p, q, r], [p, r, q]]), 0xffffff), Surface.cloth);
}

/** Flat polygons in one colour, wound as given. */
function flat(polys: readonly (readonly P3[])[], colour: number): BufferGeometry {
  const c = new Color(colour);
  const pos = polys.flatMap((p) => Array.from({ length: p.length - 2 }, (_, i) => [p[0]!, p[i + 1]!, p[i + 2]!]).flat(2));
  return painted(pos, Array.from({ length: pos.length / 3 }, () => [c.r, c.g, c.b]).flat());
}

/** `polys` on the right side (wound to face away from the hull's middle) and the same on the left. */
function mirrored(polys: readonly (readonly P3[])[], colour: number): BufferGeometry {
  return flat([...polys, ...polys.map((p) => [...p].reverse().map(([x, y, z]): P3 => [-x, y, z]))], colour);
}

/** The hull seen from above at the gunwale: drawn depth-only so the sea never shows inside the hull. */
export function hullCap(): BufferGeometry {
  return skin(FRAMES.map(([z, beam, rim]) => [new Vector3(-beam, rim, z), new Vector3(beam, rim, z)]), 0);
}

/** Recolours the boat's roles in place (one colour upload): hull, sail with its pattern, trim. */
export function paintBoat(g: BufferGeometry, roles: Uint8Array, look: BoatLook): void {
  const colour = g.getAttribute('color') as BufferAttribute;
  const hull = new Color(look.hull);
  const sail = new Color(look.sail);
  const trim = new Color(look.trim);
  for (let i = 0; i < roles.length; i++) {
    const r = roles[i]!;
    if (r === Role.fixed) continue;
    const c = r === Role.hull ? hull : r === Role.trim || inTrim(r, look.pattern) ? trim : sail;
    colour.setXYZ(i, c.r, c.g, c.b);
  }
  colour.needsUpdate = true;
}

/** Height of a flag at the masthead and its width (m). */
export const FLAG_SIZE = { w: 1.25, h: 0.92 } as const;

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
