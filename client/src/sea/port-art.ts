import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { DECK_Y, paintPlace, WATER_Y, type District, type LifeSpot, type Placement, type TerrainPart } from '../world/dressing';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight } from '../world/stair';
import { breakwater, PORT, portPoint, type Harbour } from './ports';

/** Arch over the quay's root: post spread, beam height, the name board's size and centre height (its frame clears `HEADROOM`). */
export const ARCH = { half: 1.9, beam: 5.0, board: { w: 3.1, h: 0.66, y: 4.35 } } as const;
/** Least height (m) of anything overhead on a walk: the tallest avatar (head top 2.7, wizard hat 0.9) and a margin. */
export const HEADROOM = 3.9;
const IRON = 0x2f3440;
const ROPE = 0xd9c38f;
const LAMP_RED = 0xff5a4a;
const LAMP_GREEN = 0x58e07a;
const PLANK_GAP = 0.05;

/** What a port adds to its island: the district parts, its life (a moored rowboat, pennants) and the name boards' spots. */
export interface PortArt {
  readonly district: District;
  readonly life: LifeSpot[];
}

/**
 * A port in the Mooblox low-poly style: a cut-stone quay with cream coping and an arch carrying the island's name and an
 * anchor, a stair down to a plank landing stage, two finger piers with the slip between them (red and green lamps on the
 * tips), pilings, bollards, cargo, lamp posts, a boulder breakwater out to the lighthouse rock. The plaza port is wider,
 * with a fish stall, a cart and a tall flag.
 */
export function portArt(h: Harbour, p: LookPalette): PortArt {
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
  const half = h.big ? 7.5 : 4.5;
  const top = DECK_Y;
  const foot = WATER_Y - 0.6;

  // Quay: the stone block out over the cliff, paving on top, masonry courses on its face, cream coping round its edge.
  const back = -1.2;
  part(new BoxGeometry(half * 2, top - foot, PORT.quay - back), p.stone, (PORT.quay + back) / 2, (top + foot) / 2, 0, true);
  part(new BoxGeometry(half * 2 - 0.5, 0.04, PORT.quay - back - 0.4), p.path[1] ?? p.trim, (PORT.quay + back) / 2 - 0.1, top + 0.02, 0, false);
  for (const [k, y] of [WATER_Y + 0.35, WATER_Y + 1.25, WATER_Y + 2.15].entries()) {
    part(new BoxGeometry(half * 2 + 0.06, 0.07, 0.08), k % 2 ? p.stoneDark : p.rock, PORT.quay + 0.01, y, 0, false);
  }
  part(new BoxGeometry(half * 2 + 0.08, 0.5, 0.1), p.stoneDark, PORT.quay + 0.02, WATER_Y + 0.15, 0, false);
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
    for (const y of [ARCH.board.y + ARCH.board.h / 2 + 0.02, ARCH.board.y - ARCH.board.h / 2 - 0.02]) {
      part(new BoxGeometry(0.04, 0.04, 0.04), ROPE, archU, top + y, side * (ARCH.board.w / 2 - 0.2), false);
    }
  }
  part(new BoxGeometry(ARCH.half * 2 + 0.9, 0.28, 0.4), p.woodDark, archU, top + ARCH.beam, 0, false);
  part(new CylinderGeometry(0.34, 0.34, ARCH.half * 2 + 1.1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), p.wood, archU, top + ARCH.beam + 0.31, 0, false);
  part(new BoxGeometry(ARCH.board.w + 0.16, ARCH.board.h + 0.16, 0.1), p.woodDark, archU, top + ARCH.board.y, 0, false);
  for (const side of [-1, 1]) part(new BoxGeometry(0.03, ARCH.beam - ARCH.board.y - ARCH.board.h / 2, 0.03), ROPE, archU, top + (ARCH.beam + ARCH.board.y + ARCH.board.h / 2) / 2, side * (ARCH.board.w / 2 - 0.2), false);
  anchor(part, archU, top + ARCH.beam + 1.0);

  // Life on the quay: lamp posts at the front corners, cargo on the left, a rowboat in the lee of the breakwater.
  const put = (id: string, u: number, v: number, y: number, height: number, solid: boolean, yaw = 0): void => {
    const q = at(u, v);
    placements.push({ id, x: q.x, y, z: q.z, yaw: h.yaw + yaw, height, solid, detail: !solid });
  };
  for (const side of [-1, 1]) put('town/lantern', PORT.quay - 0.55, side * (stairHalf + 0.55), top, 2.5, true);
  put('pirate/barrel', 0.9, -half + 1.0, top, 0.95, true, rand());
  put('pirate/barrel', 1.6, -half + 1.1, top, 0.95, true, rand());
  put('pirate/crate', 2.3, -half + 1.0, top, 0.8, true, 0.2);
  put('pirate/crate', 2.3, -half + 1.0, top + 0.8, 0.6, false, 0.7);
  put('pirate/barrel', 1.2, half - 1.1, top, 0.95, true, rand());
  const row = at(PORT.berth, PORT.finger + 3.2);
  life.push({ kind: 'boat', id: 'pirate/boat-row-small', x: row.x, y: WATER_Y - 0.15, z: row.z, yaw: h.yaw + 0.25, height: 1.1 });
  if (h.big) {
    put('town/stall-red', 1.0, half - 2.4, top, 2.6, true, -Math.PI / 2);
    put('town/cart', 2.4, -half + 3.4, top, 1.3, true, 0.4);
    put('pirate/barrel', 0.6, -half + 1.0, top, 0.95, true, rand());
    const f = at(PORT.quay - 0.7, -half + 2.2);
    life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: f.x, y: top, z: f.z, yaw: h.yaw, height: 3.4 });
  }
  const pennant = at(PORT.tip - 0.3, PORT.finger);
  life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: pennant.x, y: PORT.stageY + 1.35, z: pennant.z, yaw: h.yaw, height: 1.1 });

  const centre = at(PORT.light.u / 2, -2);
  return { district: { island: { x: centre.x, z: centre.z, radius: PORT.light.u / 2 + 10 }, placements, terrain, glow, blockers: [] }, life };
}

/** An iron anchor standing on the arch's beam: ring, stock, shank, curved arms with flukes. */
function anchor(part: (g: BufferGeometry, c: number, u: number, y: number, v: number, solid: boolean, yaw?: number) => void, u: number, y: number): void {
  part(new TorusGeometry(0.13, 0.04, 4, 8), IRON, u, y + 0.62, 0, false);
  part(new BoxGeometry(0.62, 0.08, 0.08), IRON, u, y + 0.42, 0, false);
  part(new BoxGeometry(0.1, 0.8, 0.1), IRON, u, y + 0.08, 0, false);
  part(new TorusGeometry(0.34, 0.06, 4, 10, Math.PI).rotateZ(Math.PI), IRON, u, y - 0.08, 0, false);
  for (const side of [-1, 1]) part(new ConeGeometry(0.1, 0.24, 4).rotateZ(-side * 0.6), IRON, u, y - 0.02, side * 0.36, false);
}
