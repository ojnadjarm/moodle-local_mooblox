import { BoxGeometry, Color, CylinderGeometry, Quaternion, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { gullPerched } from '../world/animals';
import type { BeastKind } from '../world/beasts';
import { DECK_Y, paintPlace, PLAZA_BEAST, type District, type LifeSpot, type Placement, type TerrainPart } from '../world/dressing';
import { lathe } from '../world/landmarks/shapes';
import { block, join, painted, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight } from '../world/stair';
import { Surface } from '../world/surfaces';
import { bushes } from '../world/tree';
import { RAINBOW } from '../travel/keeper';
import { landingOf, PIER_HEAD, PORT, portPoint, type Harbour } from './ports';
import { wallParts } from './harbour-wall';
import { rainbowLanding } from './rainbow-landing';
import { quayHalf } from '../world/quay-edge';
import { gateParts, pierParts, quayParts, roseParts, STAIR_HALF } from './quay-art';

/** Gate over the quay's root: post spread, beam height, the name board's size and centre height (its frame clears `HEADROOM`). */
export const ARCH = { u: 0.15, half: 2.45, beam: 5.0, board: { w: 3.9, h: 0.82, y: 4.41 } } as const;
/** Least height (m) of anything overhead on a walk: the tallest avatar (head top 2.7, wizard hat 0.9) and a margin. */
export const HEADROOM = 3.9;
const STEEL = 0x56616f;
const ROPE = 0xd9c38f;
const LAMP_RED = 0xff5a4a;

/** What a port adds to its island: the district parts, its life (a moored rowboat, pennants) and the name boards' spots. */
export interface PortArt {
  readonly district: District;
  readonly life: LifeSpot[];
}

/**
 * A port in the Mooblox low-poly style: a stone quay on two arches, a grand stair down to a broad landing with a compass rose,
 * a pier with a round head right of the slip and the rainbow's landing left of it; a gate made of an upturned boat, cargo, a
 * bench; round it a wall with two towers, two of `beast` asleep on them. A plaza port is wider with a tall flag; the Lobby's has
 * a fish stall and a cart, and no wall.
 * Without `board` the gate hangs no name (the course main island's name is on its gateway).
 */
export function portArt(h: Harbour, p: LookPalette, board = true, beast: BeastKind = PLAZA_BEAST): PortArt {
  const terrain: TerrainPart[] = [];
  const placements: Placement[] = [];
  const glow: BufferGeometry[] = [];
  const life: LifeSpot[] = [];
  const blockers: BufferGeometry[] = [];
  const rand = seededRandom(Math.round(h.x * 31 + h.z * 17) ^ 0x9a7b);
  const at = (u: number, v: number) => portPoint(h, u, v);
  const part = (g: BufferGeometry, colour: number, u: number, y: number, v: number, solid: boolean, yaw = 0): void => {
    const q = at(u, v);
    terrain.push({ geometry: paintPlace(g, colour, q.x, y, q.z, h.yaw + yaw), solid, detail: false });
  };
  /** Adds parts built in the port's own space. */
  const place = (parts: BufferGeometry[], solid: boolean, detail = false): void => void terrain.push({ geometry: join(parts).rotateY(h.yaw).translate(h.x, 0, h.z), solid, detail });
  const half = quayHalf(h.big);
  const top = DECK_Y;

  const quay = quayParts(half, h.radius, p, rand);
  const pier = pierParts(p, rand);
  const rainbow = rainbowLanding(landingOf(h), p, h.yaw);
  place([...quay.solid, ...pier.solid, ...rainbow.solid], true);
  place([...quay.trim, ...pier.trim, ...rainbow.trim, roseParts(p)], false);
  const s = at(PORT.quay, 0);
  const stair = makeStair(s.x, s.z, h.yaw, PORT.stageY, top, STAIR_HALF * 2 - 0.1);
  terrain.push({ geometry: stairFlight(stair, { tread: p.trim, riser: p.stone, side: p.stoneDark }), solid: true, detail: false });

  const gulls = [[PORT.stageEnd - 0.15, PORT.stageHalf - 0.12, PORT.stageY + 1.18, 0.9], [PORT.quay - 0.1, -half + 1.6, top + 0.22, -0.5]] as const;
  place(gulls.map(([u, v, y, turn]) => gullPerched().scale(1.25, 1.25, 1.25).rotateY(turn).translate(v, y, u)), false, true);
  // Bollards on the landing for the boat's ropes, and on the quay front.
  const bollard = (u: number, v: number, y: number): void => {
    const turned = (profile: [number, number][], colour: number): BufferGeometry => lathe(profile, 7, colour, v, y, u, false);
    place([turned([[0.3, 0], [0.17, 0.12], [0.16, 0.36], [0.31, 0.44], [0.26, 0.54], [0, 0.58]], STEEL)], true);
    // Old rope round its neck.
    place([turned([[0.17, 0.13], [0.24, 0.21], [0.17, 0.29]], ROPE)], false, true);
  };
  for (const side of [-1, 1]) {
    bollard(PORT.stageEnd - 0.35, side * BOLLARD, PORT.stageY);
    bollard(PORT.quay - 0.75, side * (half - 0.75), top);
  }

  if (h.kind === 'walled') {
    const wall = wallParts(h.radius, beast);
    place(wall.solid, true);
    place(wall.trim, false);
  }

  // The gate at the quay's root: two posts, the upturned boat over them, the name board under it.
  const { u: gate, half: post } = ARCH;
  const lift = gateLift(h);
  const beam = ARCH.beam + (board ? lift : TALL);
  for (const side of [-1, 1]) {
    part(new CylinderGeometry(0.22, 0.27, beam + 0.2, 7), p.woodDark, gate, top + (beam + 0.2) / 2, side * post, true);
    part(new CylinderGeometry(0.42, 0.5, 0.36, 7), p.stone, gate, top + 0.18, side * post, true);
  }
  part(new BoxGeometry(post * 2 + 0.9, 0.28, 0.4), p.woodDark, gate, top + beam, 0, false);
  if (board) {
    const b = ARCH.board;
    // The view from behind a kid on the plaza stops before the board, not in it.
    const mid = at(gate, 0);
    blockers.push(new BoxGeometry(b.w + 0.16, b.h + 0.16, 0.6).rotateY(h.yaw).translate(mid.x, top + lift + b.y, mid.z));
    part(new BoxGeometry(b.w + 0.16, b.h + 0.16, 0.1), p.woodDark, gate, top + lift + b.y, 0, false);
    for (const side of [-1, 1]) part(new BoxGeometry(0.05, beam - lift - b.y - b.h / 2, 0.05), ROPE, gate, top + (beam + lift + b.y + b.h / 2) / 2, side * (b.w / 2 - 0.3), false);
  }
  place(gateParts(post, top + beam + 0.35, LAMP_RED, p).map((g) => g.translate(0, 0, gate)), false);

  // Life on the quay: lanterns on the stair's newels, cargo on one wing.
  const put = (id: string, u: number, v: number, y: number, height: number, solid: boolean, yaw = 0): void => {
    const q = at(u, v);
    placements.push({ id, x: q.x, y, z: q.z, yaw: h.yaw + yaw, height, solid, detail: !solid });
  };
  for (const side of [-1, 1]) put('town/lantern', PORT.quay - 0.25, side * (STAIR_HALF + 0.5), top + 1.3, 1.7, true);
  // A market wing has its cargo on the left, a stall and a cart on the right; else the cargo is on the right, a bench on the left.
  const market = h.kind !== 'walled';
  const cargo = market ? -1 : 1;
  put('pirate/barrel', 1.2, cargo * (half - 1.1), top, 1.05, true, rand());
  put('pirate/barrel', 2.2, cargo * (half - 1.0), top, 1.05, true, rand());
  put('pirate/crate', 1.8, cargo * (half - 2.1), top, 0.95, true, 0.2);
  put('pirate/crate', 1.85, cargo * (half - 2.1), top + 0.95, 0.7, false, 0.7);
  if (!market) put('town/stall-bench', 3.0, -5.6, top, 0.95, true);
  for (const side of [-1, 1]) {
    const { box, shrub, bloom } = planter(p, side < 0 ? [RAINBOW[0], 0xfff3f6] : [RAINBOW[2], RAINBOW[6]], rand());
    place([box.translate(side * (half - 1.1), top, -0.9)], true);
    place([shrub.translate(side * (half - 1.1), top, -0.9)], false);
    place([bloom.translate(side * (half - 1.1), top, -0.9)], false, h.kind !== 'lobby');
  }
  // The boat's pier: a lamp on its head for the way in at night, a coil of its rope at the foot.
  put('town/lantern', PIER_HEAD.u + 0.7, PIER_HEAD.v + 0.7, PORT.stageY, 2.7, true);
  for (const [r, y] of [[0.42, 0.08], [0.4, 0.2], [0.36, 0.32]] as const) part(new TorusGeometry(r, 0.075, 5, 12).rotateX(Math.PI / 2), ROPE, PIER_HEAD.u - 0.5, PORT.stageY + y, PIER_HEAD.v + 1.1, false);
  if (market) {
    put('town/stall-red', 1.0, half - 2.4, top, 2.6, true, -Math.PI / 2);
    put('town/cart', 2.6, 4.0, top, 1.3, true, 0.4);
  }
  if (h.big) {
    const f = at(PORT.quay - 0.9, half - 2.2);
    life.push({ kind: 'flag', id: '', x: f.x, y: top, z: f.z, yaw: h.yaw, height: 3.4 });
  }

  const centre = at(h.reach / 2, -2);
  return { district: { island: { x: centre.x, z: centre.z, radius: h.reach / 2 + 10 }, placements, terrain, glow, blockers }, life };
}

/** The landing's mooring bollards: metres either side of the slip. */
export const BOLLARD = 2.8;
/** How much higher (m) the Lobby's gate stands: the dragon's ground shows whole under its name. */
export const gateLift = (h: Pick<Harbour, 'kind'>): number => (h.kind === 'lobby' ? 3.6 : 0);
/** How much higher (m) a gate without a board stands: the name on the gateway behind it shows through. */
const TALL = 1.6;

/** A planter on the quay about its foot: a box of planks between four posts, and out of it a shrub; `bloom`: its flowers, seen from near. */
function planter(p: LookPalette, colours: readonly number[], turn: number): { readonly box: BufferGeometry; readonly shrub: BufferGeometry; readonly bloom: BufferGeometry } {
  const planks = [p.woodDark, p.wood].map((c, row) => tag(block(0.88, 0.2, 0.88, c, 0, 0.13 + row * 0.215, 0), Surface.wood));
  const posts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => tag(block(0.14, 0.52, 0.14, p.woodDark, x! * 0.42, 0.26, z! * 0.42), Surface.wood));
  // Flowers open all over it, none hidden under another.
  const flowers = Array.from({ length: 6 }, (_, i) => {
    const [a, up] = [turn * 6 + i * 2.4, 0.97 - i * 0.12];
    const out = Math.sqrt(1 - up * up);
    return blossom(new Vector3(Math.cos(a) * out, up, Math.sin(a) * out), colours[i % 2]!).translate(Math.cos(a) * out * 0.4, 0.65 + up * 0.3, Math.sin(a) * out * 0.4);
  });
  return { box: join([...planks, ...posts, block(0.78, 0.04, 0.78, 0x5d4030, 0, 0.44, 0)]), shrub: bushes([{ c: new Vector3(0, 0.66, 0), r: 0.4 }], Math.round(turn * 900)), bloom: join(flowers) };
}

/** An open flower that looks along `n`: five petals round a golden eye. */
function blossom(n: Vector3, colour: number): BufferGeometry {
  const [pos, col]: [number[], number[]] = [[], []];
  const [petal, eye] = [new Color(colour), new Color(0xffd24a)];
  const rim = (i: number, r: number, y: number): number[] => [Math.cos(i * 0.6283) * r, y, -Math.sin(i * 0.6283) * r];
  const tri = (k: Color, ...p: number[][]): void => p.forEach((q) => (pos.push(...q), col.push(k.r, k.g, k.b)));
  for (let i = 0; i < 10; i += 2) {
    tri(petal, [0, 0, 0], rim(i - 0.6, 0.12, 0.055), rim(i, 0.15, 0.03)), tri(petal, [0, 0, 0], rim(i, 0.15, 0.03), rim(i + 0.6, 0.12, 0.055));
    tri(eye, [0, 0.075, 0], rim(i, 0.045, 0.03), rim(i + 2, 0.045, 0.03));
  }
  return painted(pos, col).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n));
}
