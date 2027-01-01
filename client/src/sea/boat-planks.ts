import { BufferGeometry, Color, Vector3 } from 'three';
import { block, join, painted, skin, tag } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';

/** Vertex roles the boatyard recolours: fixed paint, hull, sail, trim (top strake, horns, crest, rudder), the sail's panels by pattern, the hull's colour in a deeper shade. */
export const Role = { fixed: 0, hull: 1, sail: 2, trim: 3, stripe: 4, half: 5, both: 6, deep: 7 } as const;

export const WOOD = 0xb97a4a;
export const WOOD_DARK = 0x8a5636;
export const DECK = 0xe0b07a;
export const ROPE = 0xf4e6cc;
export const CREAM = 0xfff1d6;
export const INK = 0x2b2f3a;
export const LAMP = 0xffd65a;

/** Heights (m) above the waterline: the gunwale's top amidships, deck, the stern bench top, the masthead; `crown` the dragon's head, `bow` how far ahead it is. */
export const BOAT = { rim: 0.62, deck: 0.18, bench: 0.6, benchZ: -1.25, mast: 5.7, mastZ: 0.55, crown: 2.75, bow: 3.45 } as const;

/** A hull from stern to bow: [z, half beam, gunwale height, keel depth]. */
export type Frames = readonly (readonly [number, number, number, number])[];
/** How full the hull is at each plank's lower and upper edge: [share of the height, share of the beam]. */
const PLANKS = [[0, 0.05], [0.24, 0.6], [0.5, 0.85], [0.75, 0.96], [1, 1]] as const;
/** How far each plank laps over the one below (m). */
const LAP = 0.045;

export type Part = { g: BufferGeometry; role: number };
export type P3 = readonly [number, number, number];
export type Add = (role: number, ...g: BufferGeometry[]) => void;
/** Adds parts in bare wood. */
export type Timber = (...g: BufferGeometry[]) => void;

/** One mesh of the boat: its geometry and a role per vertex (`Role`). */
export interface BoatPart {
  readonly geometry: BufferGeometry;
  readonly roles: Uint8Array;
}

/** Adds parts in bare wood to `add`. */
export const timberTo = (add: Add): Timber => (...g) => add(Role.fixed, ...g.map((x) => tag(x, Surface.wood)));

/** What a hull has its own way: the deck's height, the role of each plank from the keel up, a painted gunwale. */
export interface Lines {
  readonly deck?: number;
  readonly strakes?: readonly number[];
  readonly rail?: number;
}

/** A clinker-built hull through `frames`, open on top. */
export function planked(add: Add, frames: Frames, { deck: floor = BOAT.deck, strakes = [Role.hull, Role.hull, Role.hull, Role.trim], rail: gunwale }: Lines = {}): void {
  // Planks lapped over each other, the top one in the trim colour; the inside, the deck and the gunwale in wood.
  const rib = (k: number, share: readonly [number, number], out: number): [number, number, number] => {
    const [z, beam, rim, keel] = frames[k]!;
    return [beam * share[1] + out, keel + (rim - keel) * share[0], z];
  };
  for (let i = 0; i + 1 < PLANKS.length; i++) {
    const quads: P3[][] = [];
    for (let k = 0; k + 1 < frames.length; k++) {
      const low = [rib(k, PLANKS[i]!, i ? LAP : 0), rib(k + 1, PLANKS[i]!, i ? LAP : 0)] as const;
      const high = [rib(k, PLANKS[i + 1]!, 0), rib(k + 1, PLANKS[i + 1]!, 0)] as const;
      quads.push([high[0], high[1], low[1], low[0]]);
      if (i) quads.push([low[0], low[1], rib(k + 1, PLANKS[i]!, 0), rib(k, PLANKS[i]!, 0)]);
    }
    add(strakes[i]!, tag(mirrored(quads, 0xffffff), Surface.wood));
  }
  const inner: P3[][] = [];
  const deck: P3[][] = [];
  const rail: P3[][] = [];
  for (let k = 0; k + 1 < frames.length; k++) {
    const [a, b] = [frames[k]!, frames[k + 1]!];
    const inside = ([, beam]: typeof a): number => Math.max(0.01, beam - 0.12);
    const outside = ([, beam]: typeof a): number => beam + 0.05;
    const up = 0.07;
    inner.push([[inside(b), b[2], b[0]], [inside(a), a[2], a[0]], [inside(a), floor - 0.1, a[0]], [inside(b), floor - 0.1, b[0]]]);
    deck.push([[0, floor, a[0]], [0, floor, b[0]], [inside(b), floor, b[0]], [inside(a), floor, a[0]]]);
    rail.push([[inside(a), a[2] + up, a[0]], [inside(b), b[2] + up, b[0]], [outside(b), b[2] + up, b[0]], [outside(a), a[2] + up, a[0]]]);
    rail.push([[outside(a), a[2] - 0.05, a[0]], [outside(a), a[2] + up, a[0]], [outside(b), b[2] + up, b[0]], [outside(b), b[2] - 0.05, b[0]]]);
    rail.push([[inside(a), a[2] + up, a[0]], [inside(a), a[2] - 0.05, a[0]], [inside(b), b[2] - 0.05, b[0]], [inside(b), b[2] + up, b[0]]]);
  }
  timberTo(add)(mirrored(inner, WOOD_DARK), mirrored(deck, DECK));
  add(gunwale ?? Role.fixed, tag(mirrored(rail, gunwale === undefined ? WOOD : 0xffffff), Surface.wood));
}

/** The stern bench the kid sits on, `w` wide. */
export function bench(timber: Timber, w: number, legs: number): void {
  timber(block(w, 0.09, 0.5, WOOD, 0, BOAT.bench - 0.045, BOAT.benchZ), ...[-legs, legs].map((x) => block(0.1, 0.34, 0.12, WOOD_DARK, x, 0.35, BOAT.benchZ)));
}

/** Cloth over rows of points, seen from both sides; `role` of each cell. */
export function sheet(add: Add, rows: readonly (readonly P3[])[], role: (r: number, c: number) => number, surface: SurfaceId = Surface.cloth, colour = 0xffffff): void {
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c + 1 < rows[r]!.length; c++) {
      const quad = [rows[r]![c]!, rows[r + 1]![c]!, rows[r + 1]![c + 1]!, rows[r]![c + 1]!];
      add(role(r, c), tag(flat([quad, [...quad].reverse()], colour), surface));
    }
  }
}

/** Flat polygons in one colour, wound as given. */
export function flat(polys: readonly (readonly P3[])[], colour: number): BufferGeometry {
  const c = new Color(colour);
  const pos = polys.flatMap((p) => Array.from({ length: p.length - 2 }, (_, i) => [p[0]!, p[i + 1]!, p[i + 2]!]).flat(2));
  return painted(pos, Array.from({ length: pos.length / 3 }, () => [c.r, c.g, c.b]).flat());
}

/** `polys` on the right side (wound to face away from the hull's middle) and the same on the left. */
export function mirrored(polys: readonly (readonly P3[])[], colour: number): BufferGeometry {
  return flat([...polys, ...polys.map((p) => [...p].reverse().map(([x, y, z]): P3 => [-x, y, z]))], colour);
}

/** A hull seen from above at the gunwale: drawn depth-only so the sea never shows inside it. */
export function hullCap(frames: Frames): BufferGeometry {
  return skin(frames.map(([z, beam, rim]) => [new Vector3(-beam, rim, z), new Vector3(beam, rim, z)]), 0);
}

/** One mesh of `parts`. */
export function merged(parts: readonly Part[]): BoatPart {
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
