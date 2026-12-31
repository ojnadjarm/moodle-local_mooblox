import { CatmullRomCurve3, IcosahedronGeometry, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { beastHead, type BeastKind } from '../world/beasts';
import { DECK_Y, WATER_Y, type LifeSpot, type Placement } from '../world/dressing';
import { facet } from '../world/landmarks/shapes';
import { block, join, limb, plate, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { Surface } from '../world/surfaces';
import { PORT, portPoint, type Harbour } from './ports';

/** ROUGH: the big harbour round every port. Port space: x to the right (`v`), y up, z out to sea (`u`). */
export const BIG = { walk: 17.2, walkIn: 7.2, pier: 15.6, pierHalf: 1.6, pierEnd: 30, tower: { u: 41, v: 11.5 } } as const;

const ROPE = 0xd9c38f;
const FLAGS = [0xf07a5f, 0xf6c445, 0x2fa39a, 0xfdf6e6, 0x2f7fe0] as const;
const STONE = [0xe6d3b2, 0xd9c3a0, 0xeedfc2] as const;
const wood = (g: BufferGeometry): BufferGeometry => tag(g, Surface.wood);
const stone = (g: BufferGeometry): BufferGeometry => tag(g, Surface.rock);

/** `g` turned to look along (dx, dz) and set down at (x, y, z). */
export const put = (g: BufferGeometry, x: number, y: number, z: number, dx = 0, dz = 1): BufferGeometry => g.rotateY(Math.atan2(dx, dz)).translate(x, y, z);

/** The string over the mouth: a flag per activity of the island, in colour once it is done. */
function progressFlags(a: readonly [number, number, number], b: readonly [number, number, number], sag: number, done: number, total: number): BufferGeometry[] {
  const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] - sag * 4 * t * (1 - t), a[2]];
  const out = [limb(Array.from({ length: 11 }, (_, i) => [...at(i / 10), 0.06] as const), ROPE, 4)];
  for (let k = 0; k < total; k++) {
    const [p, q] = [at((k + 0.22) / total), at((k + 0.78) / total)];
    const low = Math.min(p[1], q[1]) - 1.7;
    out.push(plate([p, q, [q[0], low, q[2]], [(p[0] + q[0]) / 2, low + 0.5, p[2]], [p[0], low, p[2]]], 0.07, k < done ? FLAGS[k % 3 === 2 ? 4 : k % 3]! : 0xf4e6cc));
  }
  return out;
}

/** A plank floor from z0 to z1 between x0 and x1 at `y`, on piles. */
export function deck(p: LookPalette, x0: number, x1: number, z0: number, z1: number, y: number, along: 'x' | 'z' = 'z'): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const [w, d] = [x1 - x0, z1 - z0];
  const n = Math.round((along === 'z' ? d : w) / 0.6);
  for (let k = 0; k < n; k++) {
    const tone = [p.wood, 0xc99a62, p.wood, 0xa8743f][(k * 7) % 4]!;
    const t = (k + 0.5) / n;
    out.push(wood(along === 'z' ? block(w, 0.2, d / n - 0.06, tone, (x0 + x1) / 2, y - 0.1, z0 + d * t) : block(w / n - 0.06, 0.2, d, tone, x0 + w * t, y - 0.1, (z0 + z1) / 2)));
  }
  out.push(wood(block(w - 0.1, 0.1, d - 0.1, p.woodDark, (x0 + x1) / 2, y - 0.24, (z0 + z1) / 2)));
  for (const x of [x0 + 0.2, x1 - 0.2]) for (let z = z0 + 0.3; z < z1; z += 4.2) out.push(wood(limb([[x, WATER_Y - 1.2, z, 0.26], [x, y + 0.75, z, 0.2]], p.woodDark, 6)));
  return out;
}

/** A market stall: counter with goods, four posts and a striped awning; its front to +z. */
export function stall(p: LookPalette, colour: number, goods: readonly number[]): BufferGeometry {
  const parts: BufferGeometry[] = [wood(block(2.6, 0.95, 0.9, p.wood, 0, 0.48, 0.5)), wood(block(2.8, 0.12, 1.1, p.woodDark, 0, 1.0, 0.5))];
  for (const x of [-1.35, 1.35]) for (const [z, h] of [[-0.9, 3.1], [1.1, 2.35]] as const) parts.push(wood(limb([[x, 0, z, 0.08], [x, h, z, 0.08]], p.woodDark, 5)));
  for (let k = 0; k < 6; k++) {
    const x0 = -1.65 + k * 0.55;
    parts.push(plate([[x0, 3.2, -1.1], [x0 + 0.55, 3.2, -1.1], [x0 + 0.55, 2.35, 1.5], [x0, 2.35, 1.5]], 0.1, k % 2 ? 0xfdf6e6 : colour), plate([[x0, 2.4, 1.5], [x0 + 0.55, 2.4, 1.5], [x0 + 0.27, 1.95, 1.55]], 0.08, k % 2 ? 0xfdf6e6 : colour));
  }
  Array.from({ length: 8 }, (_, k) => goods[k % goods.length]!).forEach((c, k) => parts.push(facet(new IcosahedronGeometry(0.24, 0), c, -1 + (k % 5) * 0.5, 1.25, 0.35 + Math.floor(k / 5) * 0.35)));
  return join(parts);
}

/** A tall harbour crane: a stone foot, a mast with a tread wheel, a jib out along +z with a crate on its hook. */
function crane(p: LookPalette): BufferGeometry[] {
  const parts = [wood(limb([[0, 0, 0, 0.5], [0, 9.4, 0, 0.32]], p.woodDark, 7)), wood(limb([[0, 8.4, -2.6, 0.24], [0, 9.2, 0, 0.3], [0, 11.4, 8.4, 0.18]], p.wood, 5)), wood(limb([[0, 4.4, 0.2, 0.18], [0, 10.0, 4.2, 0.16]], p.woodDark, 5))];
  parts.push(limb([[0, 11.3, 8.2, 0.05], [0, 5.4, 8.2, 0.05]], ROPE, 4), limb([[0, 8.4, -2.6, 0.05], [0, 11.4, 8.2, 0.05]], ROPE, 4), stone(block(1.7, 1.5, 1.5, p.stoneDark, 0, 7.5, -2.7)));
  parts.push(wood(block(1.9, 1.7, 1.9, p.wood, 0, 4.1, 8.2)), block(2.0, 0.22, 2.0, 0xf6c445, 0, 4.1, 8.2), plate([[-0.9, 5.0, 8.2], [0.9, 5.0, 8.2], [0, 5.9, 8.2]], 0.06, ROPE));
  const wheel = facet(new TorusGeometry(1.9, 0.22, 5, 16).rotateY(Math.PI / 2), 0xe0844f, 0.95, 2.3, 0);
  parts.push(wood(wheel), ...[0, 1, 2].map((k) => wood(limb([[0.95, 2.3 - Math.sin(k * 1.05) * 1.9, -Math.cos(k * 1.05) * 1.9, 0.1], [0.95, 2.3 + Math.sin(k * 1.05) * 1.9, Math.cos(k * 1.05) * 1.9, 0.1]], p.woodDark, 4))));
  return parts;
}

/** A stone wall of big blocks with a cream coping along `path` ([v, u]), its top `top` high. */
function mole(path: readonly (readonly [number, number])[], top: number, half: number): BufferGeometry[] {
  const curve = new CatmullRomCurve3(path.map(([v, u]) => new Vector3(v, 0, u)));
  const n = Math.round(curve.getLength() / 2.6);
  const pts = curve.getSpacedPoints(n);
  const out: BufferGeometry[] = [];
  const high = top - (WATER_Y - 0.7);
  for (let k = 0; k < n; k++) {
    const [a, b] = [pts[k]!, pts[k + 1]!];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz) + 0.25;
    const at = [(a.x + b.x) / 2, 0, (a.z + b.z) / 2] as const;
    out.push(put(stone(block(half * 2 + 0.7, high, long, STONE[(k * 5) % 3]!, 0, WATER_Y - 0.7 + high / 2, 0, 1.25)), at[0], 0, at[2], dx, dz), put(stone(block(half * 2 + 0.95, 0.3, long - 0.12, 0xf4e6cc, 0, top + 0.1, 0)), at[0], 0, at[2], dx, dz));
  }
  return out;
}

/** One of the pair at the harbour mouth: a round stone tower with the island's beast on it, a lamp in its bowl. */
function guardian(kind: BeastKind, side: number, glow: BufferGeometry[]): BufferGeometry[] {
  const { u, v } = BIG.tower;
  const x = side * v;
  const rings = [[-0.9, 4.3], [0.4, 3.9], [3.6, 3.15], [4.1, 3.7], [4.6, 3.7]] as const;
  const out = rings.slice(1).map(([y, r], i) => stone(limb([[x, WATER_Y + rings[i]![0], u, rings[i]![1]], [x, WATER_Y + y, u, r]], i === 2 || i === 3 ? 0xf4e6cc : STONE[i]!, 10)));
  const top = WATER_Y + 4.6;
  // Shoulders and paws under the head, so it sits on the tower instead of floating.
  const body = 0x4f9483;
  out.push(stone(limb([[x, top - 0.2, u - 0.4, 2.9], [x, top + 1.7, u - 0.3, 2.2], [x, top + 2.6, u, 1.6]], kind === 'dragon' ? body : kind === 'fox' ? 0xc97a4c : kind === 'owl' ? 0x8d7dab : kind === 'bear' ? 0x94705a : 0x6488b8, 8)));
  const head = beastHead(kind);
  const size = kind === 'whale' ? 2.9 : 3.5;
  out.push(put(head.scale(size, size, size), x, top + 3.6, u + 0.7, -side * 0.35, 1));
  const lamp = put(new SphereGeometry(0.62, 8, 6).toNonIndexed(), x - side * 1.3, top + 0.9, u + 3.0);
  out.push(stone(limb([[x - side * 1.3, top - 0.1, u + 3.0, 0.5], [x - side * 1.3, top + 0.45, u + 3.0, 0.9]], 0xf6c445, 8)));
  glow.push(facet(lamp, side < 0 ? 0xff5a4a : 0x58e07a));
  return out;
}

/** The big harbour's shapes round port `h`; the lobby has its dragon and its arm of land for walls. */
export function bigHarbour(h: Harbour, p: LookPalette, kind: BeastKind, lobby: boolean): { solid: BufferGeometry; glow: BufferGeometry[]; placements: Placement[]; life: LifeSpot[] } {
  const parts: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  const placements: Placement[] = [];
  const life: LifeSpot[] = [];
  const y = PORT.stageY;
  const model = (id: string, u: number, v: number, at: number, height: number, yaw = 0): void => {
    const q = portPoint(h, u, v);
    placements.push({ id, x: q.x, y: at, z: q.z, yaw: h.yaw + yaw, height, solid: true, detail: false });
  };
  // Boardwalks either side of the landing. Left: the fishing pier (the hub's is the wharf under the wing). Right: the ship and its crane.
  for (const s of [-1, 1]) {
    const [a, b] = [Math.min(s * PORT.stageHalf, s * BIG.walk), Math.max(s * PORT.stageHalf, s * BIG.walk)];
    parts.push(...deck(p, a, b, BIG.walkIn, PORT.stageEnd, y, 'x'));
    if (lobby && s < 0) continue;
    parts.push(...deck(p, s * BIG.pier - BIG.pierHalf, s * BIG.pier + BIG.pierHalf, PORT.stageEnd, BIG.pierEnd, y));
    const [x, u] = [s * (BIG.pier + 1.35), BIG.pierEnd - 0.4];
    parts.push(wood(limb([[x, y, u, 0.13], [x, y + 3.6, u, 0.1]], p.woodDark, 5)));
    glow.push(facet(new SphereGeometry(0.34, 8, 6), 0xffd27a, x, y + 3.75, u));
  }
  if (!lobby) parts.push(put(stall(p, 0x2fa39a, [0x8fb0d8, 0xf07a5f, 0xc4d0e8, 0xf6c445]), -14.8, y, 8.7));
  parts.push(stone(block(4.4, DECK_Y - WATER_Y + 1, 4.4, STONE[0], 12.6, (DECK_Y + WATER_Y - 1) / 2, 5.2, 0.94)), stone(block(4.8, 0.35, 4.8, 0xf4e6cc, 12.6, DECK_Y + 0.1, 5.2)));
  parts.push(...crane(p).map((g) => put(g, 12.6, DECK_Y + 0.2, 5.2, -0.1, 1)));
  model('pirate/ship-small', 21.5, 10.6, WATER_Y - 0.35, 8.4, Math.PI);
  if (!lobby) {
    const v0 = Math.min(17, h.radius * 0.88);
    const u0 = Math.sqrt(h.radius ** 2 - v0 ** 2) - h.radius + 0.5;
    const top = WATER_Y + 1.9;
    parts.push(...mole([[-v0, u0], [-20.6, 6], [-22.4, 17], [-20.4, 28], [-15.8, 36], [-BIG.tower.v - 2, 40]], top, 1.25), ...mole([[21, 9], [22.4, 17], [20.4, 28], [15.8, 36], [BIG.tower.v + 2, 40]], top, 1.25));
    parts.push(stone(limb([[21, WATER_Y - 0.8, 8, 2.9], [21, top + 0.4, 8, 2.3]], STONE[1], 9)), stone(limb([[21, top + 0.4, 8, 2.6], [21, top + 0.75, 8, 2.6]], 0xf4e6cc, 9)));
    for (const s of [-1, 1]) parts.push(...guardian(kind, s, glow));
    const { u, v } = BIG.tower;
    parts.push(...progressFlags([-v + 1.4, 7, u], [v - 1.4, 7, u], 1.3, 4, 7));
  }
  const world = (g: BufferGeometry): BufferGeometry => g.rotateY(h.yaw).translate(h.x, 0, h.z);
  return { solid: world(join(parts)), glow: glow.map((g) => (g.deleteAttribute('surface'), world(g))), placements, life };
}
