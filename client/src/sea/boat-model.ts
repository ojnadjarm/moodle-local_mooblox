import { BufferAttribute, BufferGeometry, Color } from 'three';
import { block, join, limb, loft, plate, tag } from '../world/loft';
import { Surface } from '../world/surfaces';
import { bunting, lanterns, petBed } from './boat-extras';
import { fox } from './boat-showpieces';
import { chimney } from './boat-puffs';
import { shownPattern, type BoatFront, type BoatLook, type BoatType, type SailPattern } from './boat-look';
import { bench, BOAT, CREAM, flat, INK, LAMP, merged, planked, Role, ROPE, timberTo, WOOD, WOOD_DARK, type Add, type BoatPart, type Frames, type P3, type Part, type Timber } from './boat-planks';
import { OTHER_PLANS, type BoatPlan, type Masthead, type Print } from './boat-types';

export { BOAT, hullCap } from './boat-planks';

/** Today's hull. */
export const FRAMES: Frames = [
  [-3.0, 0.07, 1.12, 0.1], [-2.6, 0.46, 0.92, -0.2], [-2.0, 0.84, 0.74, -0.42], [-1.2, 1.07, 0.64, -0.55], [-0.2, 1.15, BOAT.rim, -0.6],
  [0.8, 1.09, 0.64, -0.58], [1.6, 0.87, 0.74, -0.48], [2.3, 0.53, 0.94, -0.3], [2.8, 0.22, 1.16, -0.08], [3.05, 0.06, 1.32, 0.1],
];

/** How far the wing swings out from the centreline (rad): clear of the kid, and the cloth shows from behind. */
const SWING = 0.55;

/** The first boat: a small clinker-built hull under a dragon's wing. */
const sailboat: BoatPlan = {
  frames: FRAMES,
  hull(add, timber) {
    planked(add, FRAMES);
    for (const [z, w] of [[-1.9, 1.3], [-0.55, 1.95], [0.1, 1.98], [1.2, 1.7], [1.8, 1.2]] as const) timber(block(w, 0.03, 0.05, WOOD, 0, BOAT.deck + 0.015, z));
    bench(timber, 1.95, 0.6);
    // The steering oar on the right with its tiller to the kid's hand.
    timber(limb([[1.02, 1.12, -1.95, 0.05], [1.28, 0.1, -2.35, 0.06]], WOOD_DARK, 5), limb([[1.02, 1.08, -1.95, 0.04], [0.42, 0.98, -1.75, 0.045]], WOOD_DARK, 5));
    add(Role.trim, plate([[1.25, 0.32, -2.12], [1.22, 0.32, -2.48], [1.42, -0.6, -2.78], [1.44, -0.65, -2.2]], 0.07, 0xffffff));
    // A coil of rope and the kid's sea chest by the mast.
    add(Role.fixed, limb([[0, BOAT.deck, 1.75, 0.2], [0, BOAT.deck + 0.14, 1.75, 0.2]], ROPE, 7), block(0.59, 0.1, 0.4, LAMP, -0.5, BOAT.deck + 0.37, 0.95));
    timber(block(0.55, 0.32, 0.36, WOOD_DARK, -0.5, BOAT.deck + 0.16, 0.95));
    timber(limb([[0, BOAT.deck, BOAT.mastZ, 0.1], [0, BOAT.mast, BOAT.mastZ, 0.065]], WOOD, 6));
  },
  sail: wing,
  print: { dir: [-Math.sin(SWING), -Math.cos(SWING)], from: 0.12, w: 2.35, top: 3.75 },
  fold: 'mast',
  puff: { at: [-0.45, 1.75, -2.1], pipe: BOAT.deck },
  pet: [0.5, BOAT.deck, 1.05],
  lanterns: [[0.86, 0.84, 1.6], [-0.86, 0.84, 1.6], [0.58, 0.96, -2.4], [-0.58, 0.96, -2.4]],
  bunting: [[[0.05, 4.75, 0.6], [1.06, 0.76, 1.15]], [[-0.05, 4.75, 0.6], [-1.06, 0.76, 1.15]]],
};

export const PLANS: Readonly<Record<BoatType, BoatPlan>> = { sailboat, ...OTHER_PLANS };

/** Parts of one mesh, and how to add to them. */
function gather(): { parts: Part[]; add: Add; timber: Timber } {
  const parts: Part[] = [];
  const add: Add = (role, ...g) => void parts.push(...g.map((x) => ({ g: x, role })));
  return { parts, add, timber: timberTo(add) };
}

/** The kid's boat without its sails, facing +z, waterline at y 0; the panes of its lanterns apart, for they glow. */
export function boatGeometry(look: Pick<BoatLook, 'type' | 'front' | 'lanterns' | 'bunting' | 'petbed' | 'puffs'>): BoatPart & { readonly panes: BufferGeometry | null } {
  const plan = PLANS[look.type];
  const [boat, glow] = [gather(), gather()];
  plan.hull(boat.add, boat.timber, glow.add);
  const front = plan.front === undefined ? { y: 0, z: 0, stern: true } : plan.front;
  if (front) FRONT_ART[look.front]((role, ...g) => boat.add(role, ...g.map((x) => x.translate(0, front.y, front.z))), front.stern ? boat.add : () => undefined);
  // The mast's golden knob.
  const { x = 0, y, z } = mastOf(look.type);
  boat.add(Role.fixed, limb([[x, y - 0.02, z, 0.09], [x, y + 0.08, z, 0.14], [x, y + 0.2, z, 0.03]], LAMP, 6));
  if (look.puffs) chimney(boat.add, plan.puff);
  if (look.lanterns) lanterns(boat.add, glow.add, plan);
  if (look.bunting) bunting(boat.add, plan, look.front);
  if (look.petbed) petBed(boat.add, plan.pet);
  return { ...merged(boat.parts), panes: glow.parts.length ? merged(glow.parts).geometry : null };
}

/** The top of the pole a boat's flag flies from. */
export const mastOf = (type: BoatType): Masthead => PLANS[type].mast ?? { y: BOAT.mast, z: BOAT.mastZ };

/** The top of its bow, where a gull sits. */
export function crownOf({ type, front }: Pick<BoatLook, 'type' | 'front'>): { readonly z: number; readonly y: number } {
  const { front: at, crown } = PLANS[type];
  return crown ?? { z: CROWN[front].z + (at?.z ?? 0), y: CROWN[front].y + (at?.y ?? 0) };
}

/** What moves on a boat of `type`, each in its own space. */
export function moverGeometries(type: BoatType): readonly BoatPart[] {
  return (PLANS[type].movers ?? []).map((m) => {
    const { parts, add } = gather();
    m.build(add);
    return merged(parts);
  });
}

/** Whether the mainsail wears a picture rather than painted panels. */
export const printed = (look: BoatLook): boolean => ['checks', 'drawing'].includes(shownPattern(look));

/** The sails, round the mast (x and z 0 there) so they fold against it; with `print` the mainsail's cloth is apart, with uv for a picture. */
export function sailGeometry(type: BoatType, print: boolean): BoatPart & { readonly print: BufferGeometry | null } {
  const plan = PLANS[type];
  const [rest, main] = [gather(), gather()];
  plan.sail(print ? main.add : rest.add, rest.add, rest.timber);
  const part = rest.parts.length ? merged(rest.parts) : { geometry: new BufferGeometry(), roles: new Uint8Array() };
  part.geometry.translate(0, 0, -BOAT.mastZ);
  part.geometry.userData['yards'] = yardsOf(rest.parts);
  if (!print) return { ...part, print: null };
  const cloth = join(main.parts.map((p) => p.g)).translate(0, 0, -BOAT.mastZ);
  cloth.userData['yards'] = yardsOf(main.parts);
  return { ...part, print: withPicture(cloth, plan.print) };
}

/** The height of the yard each vertex hangs from, NaN for what does not hang. */
const yardsOf = (parts: readonly Part[]): Float32Array =>
  Float32Array.from(parts.flatMap(({ g }) => new Array<number>(g.getAttribute('position').count).fill((g.userData['yard'] as number | undefined) ?? NaN)));

/** Lays a picture over flat triangles, the right way round from whichever side a triangle is seen. */
function withPicture(g: BufferGeometry, { dir, from, w, top }: Print): BufferGeometry {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) * dir[0] + p.getZ(i) * dir[1] - from) / w;
    uv[i * 2] = dir[0] * n.getZ(i) - dir[1] * n.getX(i) > 0 ? u : 1 - u;
    uv[i * 2 + 1] = 1 - (top - p.getY(i)) / (w * 0.75);
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

/** The dragon the hull is: neck and head at the bow, wide awake; at the stern the tail, curled aside, carrying the lantern. */
function dragon(add: Add, stern: Add): void {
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
  stern(Role.hull, limb([[0, -0.1, -2.72, 0.16], [0, 0.6, -3.02, 0.24], [-0.1, 1.2, -3.3, 0.21], [-0.45, 1.72, -3.46, 0.17], [-0.92, 1.95, -3.32, 0.13], [-1.16, 1.86, -3.04, 0.09]], 0xffffff, 6));
  stern(Role.trim, plate([[-1.0, 1.98, -3.2], [-1.5, 2.36, -3.0], [-1.56, 1.9, -2.72], [-1.2, 1.78, -2.95]], 0.08, 0xffffff), ...([[-0.02, 1.0, -3.42], [-0.3, 1.62, -3.6]] as const).map(([x, h, d]) => plate([[x, h - 0.2, d + 0.06], [x - 0.04, h + 0.16, d - 0.24], [x - 0.02, h + 0.2, d + 0.08]], 0.08, 0xffffff)));
  stern(Role.fixed, limb([[-1.16, 1.84, -2.98, 0.02], [-1.16, 1.56, -2.98, 0.02]], INK, 4), block(0.24, 0.28, 0.24, LAMP, -1.16, 1.38, -2.98), block(0.3, 0.06, 0.3, INK, -1.16, 1.55, -2.98, 1.1), block(0.28, 0.05, 0.28, INK, -1.16, 1.22, -2.98));
}

/** A bare bow and stern: the stem and the sternpost run up into a carved curl. */
function plain(add: Add, stern: Add): void {
  const curl = (z: number, y: number, r: number, out: 1 | -1): [number, number, number, number][] =>
    Array.from({ length: 8 }, (_, i) => {
      const [a, k] = [Math.PI * (1.05 - i * 0.24), r * (1 - i * 0.1)];
      return [0, y + Math.sin(a) * k, z + out * Math.cos(a) * k, 0.12 - i * 0.008];
    });
  add(Role.hull, tag(limb([[0, -0.15, 2.72, 0.14], [0, 0.6, 3.04, 0.18], [0, 1.2, 3.2, 0.16], [0, 1.68, 3.26, 0.13]], 0xffffff, 6), Surface.wood));
  stern(Role.hull, tag(limb([[0, -0.1, -2.72, 0.13], [0, 0.6, -3.02, 0.17], [0, 1.1, -3.14, 0.14], [0, 1.4, -3.18, 0.11]], 0xffffff, 6), Surface.wood));
  add(Role.trim, limb(curl(3.6, 1.76, 0.36, 1), 0xffffff, 6), block(0.36, 0.14, 0.36, 0xffffff, 0, 1.3, 3.22));
  stern(Role.trim, limb(curl(-3.44, 1.46, 0.27, -1), 0xffffff, 6), block(0.32, 0.12, 0.32, 0xffffff, 0, 1.12, -3.13));
}

/** The top of each front: metres ahead of the middle, over the water. */
const CROWN: Readonly<Record<BoatFront, { readonly z: number; readonly y: number }>> = { dragon: { z: BOAT.bow, y: BOAT.crown }, plain: { z: 3.6, y: 2.2 }, fox: { z: 3.4, y: 2.55 } };

const FRONT_ART: Readonly<Record<BoatFront, (add: Add, stern: Add) => void>> = { dragon, plain, fox };

/** The wrist on the mast the wing's fingers spread from, and their tips: [metres aft of the mast, height]. */
const WRIST = 4.45;
const TIPS = [[2.15, 5.45], [3.1, 4.05], [3.2, 2.55], [2.65, 1.2], [0.06, 1.2]] as const;

/** The role of each panel of the wing, top down: stripes colour the second and the last, half the top two. */
const PANELS = [Role.half, Role.both, Role.sail, Role.stripe] as const;
/** Whether a sail panel of `role` wears the trim colour under `pattern`. */
function inTrim(role: number, pattern: SailPattern): boolean {
  return pattern !== 'plain' && (role === Role.both || role === (pattern === 'half' ? Role.half : Role.stripe));
}

/** The mainsail: a dragon's wing, four panels of cloth between five fingers, scalloped along its edge; and the jib, a small wing ahead of the mast. */
function wing(main: Add, add: Add, timber: Timber): void {
  const [s, c] = [Math.sin(SWING), Math.cos(SWING)];
  const at = (aft: number, y: number, belly = 0): P3 => [-aft * s + belly * c, y, BOAT.mastZ - aft * c - belly * s];
  const w = at(0.06, WRIST);
  for (let k = 0; k + 1 < TIPS.length; k++) {
    const [a, b] = [TIPS[k]!, TIPS[k + 1]!];
    const pull = k === 3 ? 0.1 : 0.2;
    const m = [(a[0] + b[0]) / 2 * (1 - pull) + 0.06 * pull, ((a[1] + b[1]) / 2) * (1 - pull) + WRIST * pull] as const;
    const half = (p: readonly [number, number], belly: number): P3 => at((p[0] + 0.06) / 2, (p[1] + WRIST) / 2, belly);
    main(PANELS[k]!, panel(w, half(a, 0), half(m, 0.3), half(b, 0), at(a[0], a[1]), at(m[0], m[1], 0.18), at(b[0], b[1])));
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

/** How bright the hull's deeper shade is. */
const DEEP = 0.62;

/** Recolours the boat's roles in place (one colour upload): hull, sail with its pattern, trim. */
export function paintBoat(g: BufferGeometry, roles: Uint8Array, look: BoatLook): void {
  const colour = g.getAttribute('color') as BufferAttribute;
  const hull = new Color(look.hull);
  const sail = new Color(look.sail);
  const trim = new Color(look.trim);
  const deep = hull.clone().multiplyScalar(DEEP);
  const pattern = printed(look) ? 'plain' : shownPattern(look);
  for (let i = 0; i < roles.length; i++) {
    const r = roles[i]!;
    if (r === Role.fixed) continue;
    const c = r === Role.hull ? hull : r === Role.deep ? deep : r === Role.trim || inTrim(r, pattern) ? trim : sail;
    colour.setXYZ(i, c.r, c.g, c.b);
  }
  colour.needsUpdate = true;
}

/** Height of a flag at the masthead and its width (m). */
export const FLAG_SIZE = { w: 1.25, h: 0.92 } as const;

/** The flag cloth: a grid hanging off the mast top towards -z, uv over the drawing (left edge at the pole). */
export function flagGeometry(mast: Masthead = { y: BOAT.mast, z: BOAT.mastZ }): BufferGeometry {
  const cols = 8;
  const rows = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      pos.push(0, mast.y + 0.1 - (r / rows) * FLAG_SIZE.h, mast.z - 0.08 - (c / cols) * FLAG_SIZE.w);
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
