import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { gullPerched } from '../world/animals';
import { beastHead, type BeastKind } from '../world/beasts';
import { DECK_Y, paintPlace, WATER_Y, type District, type LifeSpot, type Placement, type TerrainPart } from '../world/dressing';
import { join, limb, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight } from '../world/stair';
import { Surface } from '../world/surfaces';
import { RAINBOW } from '../travel/keeper';
import { breakwater, landingOf, LIGHT_FOOT, LIGHTS, PIER_HEAD, PORT, portPoint, STAND, type Harbour } from './ports';
import { wallParts } from './harbour-wall';
import { lighthouseParts } from './light-art';
import { rainbowLanding } from './rainbow-landing';
import { quayHalf } from '../world/quay-edge';
import { gateParts, pierParts, quayParts, roseParts, STAIR_HALF } from './quay-art';

/** Gate over the quay's root: post spread, beam height, the name board's size and centre height (its frame clears `HEADROOM`). */
export const ARCH = { u: 0.15, half: 2.45, beam: 5.0, board: { w: 3.9, h: 0.82, y: 4.41 } } as const;
/** Least height (m) of anything overhead on a walk: the tallest avatar (head top 2.7, wizard hat 0.9) and a margin. */
export const HEADROOM = 3.9;
/** The carved posts on the pier heads: how far out they stand and how high (m) over the planks. */
export const TOTEM = { u: PIER_HEAD.u + 1, v: PIER_HEAD.v + 0.6, h: 1.9 } as const;
const IRON = 0x2f3440;
const ROPE = 0xd9c38f;
const LAMP_RED = 0xff5a4a;
const LAMP_GREEN = 0x58e07a;
const LAMP_WARM = 0xffd27a;
const CLOUD = 0xf7f4ee;

/** What a port adds to its island: the district parts, its life (a moored rowboat, pennants) and the name boards' spots. */
export interface PortArt {
  readonly district: District;
  readonly life: LifeSpot[];
}

/**
 * A port in the Mooblox low-poly style: a stone quay on two arches, a grand stair down to a broad landing with a compass rose,
 * two piers with round heads and the slip between them, on each head a post carved as `beast` (the one asleep on the island)
 * with the red or green lamp in its mouth; a gate made of an upturned boat, cargo, a bench, the keeper's hop stand on the left
 * wing, and the rainbow's landing for a left pier; round it a wall with two towers, two of `beast` on them, or a boulder breakwater
 * out to the lighthouse. A plaza port is wider with a tall flag; the Lobby's and the small one have a fish stall and a cart.
 * Without `board` the gate hangs no name (the course main island's name is on its gateway).
 */
export function portArt(h: Harbour, p: LookPalette, board = true, beast?: BeastKind): PortArt {
  const terrain: TerrainPart[] = [];
  const placements: Placement[] = [];
  const glow: BufferGeometry[] = [];
  const life: LifeSpot[] = [];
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
  const small = h.kind === 'small';
  const pier = pierParts(p, rand, small ? [-1, 1] : [1]);
  const landing = landingOf(h);
  const rainbow = landing ? rainbowLanding(landing, p, h.yaw) : { solid: [], trim: [] };
  place([...quay.solid, ...pier.solid, ...rainbow.solid], true);
  place([...quay.trim, ...pier.trim, ...rainbow.trim, roseParts(p)], false);
  const s = at(PORT.quay, 0);
  const stair = makeStair(s.x, s.z, h.yaw, PORT.stageY, top, STAIR_HALF * 2 - 0.1);
  terrain.push({ geometry: stairFlight(stair, { tread: p.trim, riser: p.stone, side: p.stoneDark }), solid: true, detail: false });

  // The small port's carved posts on the pier heads, red on the left and green on the right as you sail in.
  for (const side of small ? [-1, 1] : []) {
    const [x, z, y] = [side * TOTEM.v, TOTEM.u, PORT.stageY];
    const head = beastHead(beast ?? 'dragon').rotateY(side * 0.25).translate(x, y + TOTEM.h + 0.55, z);
    place([
      tag(limb([[x, y - 0.1, z, 0.44], [x, y + 0.5, z, 0.4], [x, y + TOTEM.h, z, 0.46]], p.woodDark, 8), Surface.wood),
      tag(limb([[x, y - 0.02, z, 0.62], [x, y + 0.24, z, 0.56]], p.trim, 8), Surface.rock),
    ], true);
    place([...[0.75, 0.93, 1.11].map((r) => tag(limb([[x, y + r, z, 0.48], [x, y + r + 0.13, z, 0.48]], ROPE, 8), Surface.plain)), head], false);
    const [lx, lz] = [x + Math.sin(side * 0.25) * 1.05, z + Math.cos(side * 0.25) * 1.05];
    const lamp = at(lz, lx);
    glow.push(paintPlace(new SphereGeometry(0.24, 8, 6), side < 0 ? LAMP_RED : LAMP_GREEN, lamp.x, y + TOTEM.h + 0.12, lamp.z, 0));
  }

  const gulls = [[PORT.stageEnd - 0.15, PORT.stageHalf - 0.12, PORT.stageY + 1.18, 0.9], [PORT.quay - 0.1, -half + 1.6, top + 0.22, -0.5]] as const;
  place(gulls.map(([u, v, y, turn]) => gullPerched().scale(1.25, 1.25, 1.25).rotateY(turn).translate(v, y, u)), false, true);
  // Bollards on the landing for the boat's ropes, and on the quay front.
  const bollard = (u: number, v: number, y: number): void => {
    part(new CylinderGeometry(0.18, 0.24, 0.46, 8), IRON, u, y + 0.23, v, true);
    part(new CylinderGeometry(0.29, 0.29, 0.1, 8), IRON, u, y + 0.48, v, false);
  };
  for (const side of [-1, 1]) {
    bollard(PORT.stageEnd - 0.35, side * BOLLARD, PORT.stageY);
    bollard(PORT.quay - 0.75, side * (half - 0.75), top);
  }

  if (h.kind === 'walled') {
    const wall = wallParts(h.radius, beast);
    place(wall.solid, true);
    place(wall.trim, false);
    glow.push(...wall.glow.map((g) => g.rotateY(h.yaw).translate(h.x, 0, h.z)));
  } else place(lighthouseParts().map((g) => g.translate(LIGHTS[h.kind as keyof typeof LIGHTS].v, LIGHT_FOOT, LIGHTS[h.kind as keyof typeof LIGHTS].u)), false);
  // Breakwater: faceted boulders from the beach round to the lighthouse rock.
  const rocks = h.kind === 'walled' ? [] : breakwater(h.radius, h.kind);
  rocks.forEach((b, k) => {
    const g = new IcosahedronGeometry(b.r, 0).scale(1, k === rocks.length - 1 ? 0.55 : 0.75, 1).rotateY(rand() * 6).rotateX((rand() - 0.5) * 0.4);
    part(g, k % 3 === 1 ? p.stoneDark : p.rock, b.u, WATER_Y + b.r * 0.22, b.v, false);
  });
  for (let k = 0; k + 1 < rocks.length; k++) {
    const a = rocks[k]!;
    const b = rocks[k + 1]!;
    part(new IcosahedronGeometry(0.8 + rand() * 0.3, 0).rotateY(rand() * 6), p.rock, (a.u + b.u) / 2, WATER_Y - 0.1, (a.v + b.v) / 2 - 0.4, false);
  }

  // The gate at the quay's root: two posts, the upturned boat over them, the name board under it.
  const { u: gate, half: post } = ARCH;
  const beam = ARCH.beam + (board ? 0 : TALL);
  for (const side of [-1, 1]) {
    part(new CylinderGeometry(0.22, 0.27, beam + 0.2, 7), p.woodDark, gate, top + (beam + 0.2) / 2, side * post, true);
    part(new CylinderGeometry(0.42, 0.5, 0.36, 7), p.stone, gate, top + 0.18, side * post, true);
  }
  part(new BoxGeometry(post * 2 + 0.9, 0.28, 0.4), p.woodDark, gate, top + beam, 0, false);
  if (board) {
    const b = ARCH.board;
    part(new BoxGeometry(b.w + 0.16, b.h + 0.16, 0.1), p.woodDark, gate, top + b.y, 0, false);
    for (const side of [-1, 1]) part(new BoxGeometry(0.05, beam - b.y - b.h / 2, 0.05), ROPE, gate, top + (beam + b.y + b.h / 2) / 2, side * (b.w / 2 - 0.3), false);
  }
  place(gateParts(post, top + beam + 0.35, LAMP_RED, p).map((g) => g.translate(0, 0, gate)), false);

  // Life on the quay: lanterns on the stair's newels, cargo on one wing, a rowboat in the lee of the pier.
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
  for (const side of [-1, 1]) planter(part, p, -0.9, side * (half - 1.1), top, rand);
  if (small) {
    hopStand(part, at, glow, p, top, rand);
    const row = at(PORT.berth, PORT.finger + 4.4);
    life.push({ kind: 'boat', id: 'pirate/boat-row-small', x: row.x, y: WATER_Y - 0.15, z: row.z, yaw: h.yaw + 0.25, height: 1.1 });
  } else {
    // The boat's pier: a lamp on its head for the way in at night, a coil of its rope at the foot.
    put('town/lantern', PIER_HEAD.u + 0.7, PIER_HEAD.v + 0.7, PORT.stageY, 2.7, true);
    for (const [r, y] of [[0.42, 0.08], [0.4, 0.2], [0.36, 0.32]] as const) part(new TorusGeometry(r, 0.075, 5, 12).rotateX(Math.PI / 2), ROPE, PIER_HEAD.u - 0.5, PORT.stageY + y, PIER_HEAD.v + 1.1, false);
  }
  if (market) {
    put('town/stall-red', 1.0, half - 2.4, top, 2.6, true, -Math.PI / 2);
    put('town/cart', 2.6, 4.0, top, 1.3, true, 0.4);
  }
  if (h.big) {
    const f = at(PORT.quay - 0.9, half - 2.2);
    life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: f.x, y: top, z: f.z, yaw: h.yaw, height: 3.4 });
  }

  const centre = at(h.reach / 2, -2);
  return { district: { island: { x: centre.x, z: centre.z, radius: h.reach / 2 + 10 }, placements, terrain, glow, blockers: [] }, life };
}

/** The landing's mooring bollards: metres either side of the slip. */
export const BOLLARD = 2.8;
/** How much higher (m) a gate without a board stands: the name on the gateway behind it shows through. */
const TALL = 1.6;

type PortPart = (g: BufferGeometry, c: number, u: number, y: number, v: number, solid: boolean, yaw?: number) => void;

/**
 * The rainbow keeper's hop stand: a plank floor, a counter with a rainbow front and a cream top, a little lamp on it, and a
 * rainbow on a post with a cloud at each foot; his own umbrella is its roof.
 */
function hopStand(part: PortPart, at: (u: number, v: number) => { x: number; z: number }, glow: BufferGeometry[], p: LookPalette, top: number, rand: () => number): void {
  const { u, rise } = STAND;
  // The floor and counter reach out past the keeper (his umbrella's side), clear of the arch post on the inner side.
  const v = STAND.floor;
  const boards = 6;
  const wide = 2.15;
  const long = 1.9;
  for (let k = 0; k < boards; k++) {
    part(new BoxGeometry(wide / boards - 0.04, rise, 1.9), rand() < 0.35 ? p.woodDark : p.wood, u + 0.15, top + rise / 2, v - wide / 2 + (k + 0.5) * (wide / boards), true);
  }
  const floor = top + rise;
  const front = u + 0.85;
  part(new BoxGeometry(long, 1.0, 0.5), p.wood, front, floor + 0.5, v, true);
  part(new BoxGeometry(long + 0.04, 0.12, 0.54), p.woodDark, front, floor + 0.06, v, false);
  RAINBOW.forEach((c, k) => part(new BoxGeometry(long / RAINBOW.length - 0.02, 0.78, 0.04), c, front + 0.26, floor + 0.55, v - long / 2 + (k + 0.5) * (long / RAINBOW.length), false));
  part(new BoxGeometry(long + 0.04, 0.08, 0.54), p.trim, front, floor + 1.04, v, false);
  part(new BoxGeometry(0.05, 0.3, 0.05), IRON, front, floor + 1.23, v + 0.7, false);
  const lamp = at(front, v + 0.7);
  glow.push(paintPlace(new SphereGeometry(0.1, 8, 6), LAMP_WARM, lamp.x, floor + 1.42, lamp.z, 0));

  // The rainbow on a tall post past the stand's outer end (clear of the umbrella's sweep), over everyone's head, facing the sea.
  const sv = STAND.floor - 1.8;
  const sy = top + HEADROOM + 0.1;
  part(new BoxGeometry(0.14, sy - top, 0.14), p.woodDark, front, (sy + top) / 2, sv, true);
  RAINBOW.forEach((c, k) => part(new TorusGeometry(0.62 - k * 0.07, 0.036, 4, 14, Math.PI), c, front, sy, sv, false));
  for (const side of [-1, 1]) {
    part(new IcosahedronGeometry(0.16, 0).scale(1.3, 0.8, 1), CLOUD, front, sy + 0.04, sv + side * 0.42, false);
    part(new IcosahedronGeometry(0.12, 0).scale(1.2, 0.8, 1), CLOUD, front, sy + 0.02, sv + side * 0.6, false);
  }
}

/** A wooden planter on the quay with a low-poly shrub and a few flowers. */
function planter(part: PortPart, p: LookPalette, u: number, v: number, top: number, rand: () => number): void {
  part(new BoxGeometry(0.9, 0.42, 0.9), p.woodDark, u, top + 0.21, v, true);
  part(new BoxGeometry(0.98, 0.06, 0.98), p.wood, u, top + 0.45, v, false);
  part(new IcosahedronGeometry(0.46, 0).scale(1, 0.8, 1).rotateY(rand() * 6), p.leaves[0] ?? p.grass, u, top + 0.75, v, false);
  for (const [du, dv, c] of [[0.2, 0.18, RAINBOW[0]], [-0.15, 0.25, RAINBOW[2]], [0.05, -0.28, RAINBOW[6]]] as const) {
    part(new IcosahedronGeometry(0.09, 0), c, u + du, top + 1.02, v + dv, false);
  }
}
