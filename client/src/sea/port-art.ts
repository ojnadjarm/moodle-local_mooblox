import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { DECK_Y, paintPlace, WATER_Y, type District, type LifeSpot, type Placement, type TerrainPart } from '../world/dressing';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight } from '../world/stair';
import { RAINBOW } from '../travel/keeper';
import { gullPerched } from '../rough/animals';
import { gateParts, quayParts } from '../rough/land';
import { breakwater, PORT, portPoint, quayHalf, STAND, type Harbour } from './ports';

/** Arch over the quay's root: post spread, beam height, the name board's size and centre height (its frame clears `HEADROOM`). */
export const ARCH = { half: 1.9, beam: 5.0, board: { w: 3.1, h: 0.66, y: 4.35 } } as const;
/** Least height (m) of anything overhead on a walk: the tallest avatar (head top 2.7, wizard hat 0.9) and a margin. */
export const HEADROOM = 3.9;
const IRON = 0x2f3440;
const ROPE = 0xd9c38f;
const LAMP_RED = 0xff5a4a;
const LAMP_GREEN = 0x58e07a;
const LAMP_WARM = 0xffd27a;
const CLOUD = 0xf7f4ee;
const PLANK_GAP = 0.05;

/** What a port adds to its island: the district parts, its life (a moored rowboat, pennants) and the name boards' spots. */
export interface PortArt {
  readonly district: District;
  readonly life: LifeSpot[];
}

/**
 * A port in the Mooblox low-poly style: a cut-stone quay with cream coping and an arch carrying the island's name and an
 * anchor, a stair down to a plank landing stage, two finger piers with the slip between them (red and green lamps on the
 * tips), pilings, bollards, cargo, lamp posts, planters, a bench, the keeper's hop stand on the right wing, a boulder
 * breakwater out to the lighthouse rock. The plaza port is wider, with a fish stall, a cart and a tall flag. Without `board` the
 * arch hangs no name board (the course main island's name is on its gateway).
 */
export function portArt(h: Harbour, p: LookPalette, board = true): PortArt {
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
  const half = quayHalf(h.big);
  const top = DECK_Y;
  const foot = WATER_Y - 0.6;

  // Quay: the stone block out over the cliff, paving on top, masonry courses on its face, cream coping round its edge.
  const back = -1.2;
  if (h.big) part(new BoxGeometry(half * 2, top - foot, PORT.quay - back), p.stone, (PORT.quay + back) / 2, (top + foot) / 2, 0, true);
  else for (const geometry of quayParts(at, h.yaw, half, back, PORT.quay, p)) terrain.push({ geometry, solid: true, detail: false });
  part(new BoxGeometry(half * 2 - 0.5, 0.04, PORT.quay - back - 0.4), p.path[1] ?? p.trim, (PORT.quay + back) / 2 - 0.1, top + 0.02, 0, false);
  for (const [k, y] of h.big ? [WATER_Y + 0.35, WATER_Y + 1.25, WATER_Y + 2.15].entries() : []) {
    part(new BoxGeometry(half * 2 + 0.06, 0.07, 0.08), k % 2 ? p.stoneDark : p.rock, PORT.quay + 0.01, y, 0, false);
  }
  if (h.big) part(new BoxGeometry(half * 2 + 0.08, 0.5, 0.1), p.stoneDark, PORT.quay + 0.02, WATER_Y + 0.15, 0, false);
  const stairHalf = 1.3;
  for (const side of [-1, 1]) {
    const len = half - stairHalf;
    part(new BoxGeometry(len, 0.18, 0.42), p.trim, PORT.quay - 0.15, top + 0.09, side * (stairHalf + len / 2), true);
    part(new BoxGeometry(0.42, 0.18, PORT.quay - back), p.trim, (PORT.quay + back) / 2, top + 0.09, side * (half - 0.15), true);
  }

  // Stair down to the landing stage, in the quay's stone.
  const s = at(PORT.quay, 0);
  const stair = makeStair(s.x, s.z, h.yaw, PORT.stageY, top, stairHalf * 2 - 0.2);
  terrain.push({ geometry: stairFlight(stair, { tread: p.trim, riser: p.stone, side: p.stoneDark }), solid: true, detail: false });

  // Landing stage and finger piers: planks across, pilings into the water.
  const plank = (u0: number, u1: number, v0: number, v1: number): void => {
    const n = Math.max(1, Math.round((u1 - u0) / 0.42));
    const d = (u1 - u0) / n;
    for (let k = 0; k < n; k++) {
      const shade = rand() < 0.3 ? p.woodDark : p.wood;
      part(new BoxGeometry(v1 - v0, 0.22, d - PLANK_GAP), shade, u0 + d * (k + 0.5), PORT.stageY - 0.11, (v0 + v1) / 2, true);
    }
  };
  const stageHalf = PORT.finger + 0.6;
  plank(stair.run + PORT.quay - 0.3, PORT.stageEnd, -stageHalf, stageHalf);
  for (const side of [-1, 1]) plank(PORT.stageEnd, PORT.tip, side * PORT.finger - 0.6, side * PORT.finger + 0.6);
  const pile = (u: number, v: number, up: number): void => {
    part(new CylinderGeometry(0.17, 0.21, PORT.stageY + up - (WATER_Y - 1.2), 7), p.woodDark, u, (PORT.stageY + up + WATER_Y - 1.2) / 2, v, true);
  };
  for (const side of [-1, 1]) {
    pile(stair.run + PORT.quay, side * stageHalf, -0.2);
    pile(PORT.stageEnd, side * stageHalf, 0.55);
    for (let u = PORT.stageEnd + 2.1; u < PORT.tip - 0.5; u += 2.1) {
      pile(u, side * (PORT.finger + 0.66), -0.2);
      pile(u, side * (PORT.finger - 0.66), -0.2);
    }
    // Tall mooring posts at the tips with a rope wrap and a coloured lamp: red on the left, green on the right.
    pile(PORT.tip - 0.3, side * PORT.finger, 1.0);
    part(new CylinderGeometry(0.23, 0.23, 0.16, 7), ROPE, PORT.tip - 0.3, PORT.stageY + 0.55, side * PORT.finger, false);
    const lamp = at(PORT.tip - 0.3, side * PORT.finger);
    glow.push(paintPlace(new SphereGeometry(0.2, 8, 6), side < 0 ? LAMP_RED : LAMP_GREEN, lamp.x, PORT.stageY + 1.15, lamp.z, 0));
  }
  for (const [u, v, y, turn] of h.big ? [] : [[PORT.stageEnd, stageHalf, PORT.stageY + 0.55, 0.9], [PORT.quay - 0.15, -half + 0.4, top + 0.2, -0.5]] as const) {
    const q = at(u, v);
    terrain.push({ geometry: gullPerched().scale(1.25, 1.25, 1.25).rotateY(h.yaw + turn).translate(q.x, y, q.z), solid: false, detail: true });
  }
  // Bollards on the stage for the boat's ropes, and on the quay front.
  const bollard = (u: number, v: number, y: number): void => {
    part(new CylinderGeometry(0.15, 0.2, 0.42, 8), IRON, u, y + 0.21, v, true);
    part(new CylinderGeometry(0.24, 0.24, 0.08, 8), IRON, u, y + 0.44, v, false);
  };
  for (const side of [-1, 1]) {
    bollard(PORT.stageEnd - 0.35, side * 1.9, PORT.stageY);
    bollard(PORT.quay - 0.5, side * (half - 0.5), top);
  }

  // Breakwater: faceted boulders from the beach round to the lighthouse rock.
  const rocks = breakwater(h.radius);
  rocks.forEach((b, k) => {
    const g = new IcosahedronGeometry(b.r, 0).scale(1, k === rocks.length - 1 ? 0.55 : 0.75, 1).rotateY(rand() * 6).rotateX((rand() - 0.5) * 0.4);
    part(g, k % 3 === 1 ? p.stoneDark : p.rock, b.u, WATER_Y + b.r * 0.22, b.v, false);
  });
  for (let k = 0; k + 1 < rocks.length; k++) {
    const a = rocks[k]!;
    const b = rocks[k + 1]!;
    part(new IcosahedronGeometry(0.8 + rand() * 0.3, 0).rotateY(rand() * 6), p.rock, (a.u + b.u) / 2, WATER_Y - 0.1, (a.v + b.v) / 2 - 0.4, false);
  }

  // The arch at the quay's root: two posts, a beam with a little gable, the name board below it and an anchor on top.
  const archU = 0.15;
  for (const side of [-1, 1]) {
    part(new BoxGeometry(0.32, ARCH.beam + 0.2, 0.32), p.woodDark, archU, top + (ARCH.beam + 0.2) / 2, side * ARCH.half, true);
    part(new BoxGeometry(0.48, 0.24, 0.48), p.stone, archU, top + 0.12, side * ARCH.half, true);
    for (const y of board ? [ARCH.board.y + ARCH.board.h / 2 + 0.02, ARCH.board.y - ARCH.board.h / 2 - 0.02] : []) {
      part(new BoxGeometry(0.04, 0.04, 0.04), ROPE, archU, top + y, side * (ARCH.board.w / 2 - 0.2), false);
    }
  }
  part(new BoxGeometry(ARCH.half * 2 + 0.9, 0.28, 0.4), p.woodDark, archU, top + ARCH.beam, 0, false);
  if (h.big) part(new CylinderGeometry(0.34, 0.34, ARCH.half * 2 + 1.1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), p.wood, archU, top + ARCH.beam + 0.31, 0, false);
  if (board) part(new BoxGeometry(ARCH.board.w + 0.16, ARCH.board.h + 0.16, 0.1), p.woodDark, archU, top + ARCH.board.y, 0, false);
  for (const side of board ? [-1, 1] : []) part(new BoxGeometry(0.03, ARCH.beam - ARCH.board.y - ARCH.board.h / 2, 0.03), ROPE, archU, top + (ARCH.beam + ARCH.board.y + ARCH.board.h / 2) / 2, side * (ARCH.board.w / 2 - 0.2), false);
  if (h.big) anchor(part, archU, top + ARCH.beam + 1.0);
  else {
    const o = at(archU, 0);
    for (const g of gateParts(ARCH.half, top + ARCH.beam + 0.35, LAMP_RED, p)) terrain.push({ geometry: g.rotateY(h.yaw).translate(o.x, 0, o.z), solid: false, detail: false });
  }

  // Life on the quay: lamp posts at the front corners, cargo on the left, a rowboat in the lee of the breakwater.
  const put = (id: string, u: number, v: number, y: number, height: number, solid: boolean, yaw = 0): void => {
    const q = at(u, v);
    placements.push({ id, x: q.x, y, z: q.z, yaw: h.yaw + yaw, height, solid, detail: !solid });
  };
  for (const side of [-1, 1]) put('town/lantern', PORT.quay - 0.55, side * (stairHalf + 0.55), top, 2.5, true);
  // Cargo on the right wing (the plaza's on the left, its stall on the right), the keeper's stand on the left.
  const cargo = h.big ? -1 : 1;
  put('pirate/barrel', 0.9, cargo * (half - 1.0), top, 0.95, true, rand());
  put('pirate/barrel', 1.6, cargo * (half - 1.1), top, 0.95, true, rand());
  put('pirate/crate', 2.3, cargo * (half - 1.0), top, 0.8, true, 0.2);
  put('pirate/crate', 2.3, cargo * (half - 1.0), top + 0.8, 0.6, false, 0.7);
  if (!h.big) put('town/stall-bench', 2.1, 3.0, top, 0.9, true, Math.PI / 2);
  for (const side of [-1, 1]) planter(part, p, -0.5, side * (half - 0.7), top, rand);
  hopStand(part, at, glow, p, top, rand);
  const row = at(PORT.berth, PORT.finger + 3.2);
  life.push({ kind: 'boat', id: 'pirate/boat-row-small', x: row.x, y: WATER_Y - 0.15, z: row.z, yaw: h.yaw + 0.25, height: 1.1 });
  if (h.big) {
    put('town/stall-red', 1.0, half - 2.4, top, 2.6, true, -Math.PI / 2);
    put('town/cart', 2.5, 2.9, top, 1.3, true, 0.4);
    put('pirate/barrel', 0.6, -half + 1.0, top, 0.95, true, rand());
    const f = at(PORT.quay - 0.7, half - 2.2);
    life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: f.x, y: top, z: f.z, yaw: h.yaw, height: 3.4 });
  }
  const pennant = at(PORT.tip - 0.3, PORT.finger);
  life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: pennant.x, y: PORT.stageY + 1.35, z: pennant.z, yaw: h.yaw, height: 1.1 });

  const centre = at(PORT.light.u / 2, -2);
  return { district: { island: { x: centre.x, z: centre.z, radius: PORT.light.u / 2 + 10 }, placements, terrain, glow, blockers: [] }, life };
}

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

/** An iron anchor standing on the arch's beam: ring, stock, shank, curved arms with flukes. */
function anchor(part: PortPart, u: number, y: number): void {
  part(new TorusGeometry(0.13, 0.04, 4, 8), IRON, u, y + 0.62, 0, false);
  part(new BoxGeometry(0.62, 0.08, 0.08), IRON, u, y + 0.42, 0, false);
  part(new BoxGeometry(0.1, 0.8, 0.1), IRON, u, y + 0.08, 0, false);
  part(new TorusGeometry(0.34, 0.06, 4, 10, Math.PI).rotateZ(Math.PI), IRON, u, y - 0.08, 0, false);
  for (const side of [-1, 1]) part(new ConeGeometry(0.1, 0.24, 4).rotateZ(-side * 0.6), IRON, u, y - 0.02, side * 0.36, false);
}
