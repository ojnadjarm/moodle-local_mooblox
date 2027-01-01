import { BoxGeometry, BufferAttribute, CylinderGeometry, OctahedronGeometry, SphereGeometry, BufferGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dolphin, gullBody as gull, gullWing as wing, turtle, whale } from '../world/animals';
import { paintPlace } from '../world/dressing';
import { facet } from '../world/landmarks/shapes';
import { block, loft, plate, skin, type Paint } from '../world/loft';
import { sceneryGeometry } from '../world/scenery';

/** Low-poly sea life and finds in the kit's box style, with the kid avatars' face (square ink eyes, a highlight, rosy cheeks). */

const INK = 0x2b2f3a;
const WHITE = 0xffffff;
const GOLD = 0xf6c445;
const WOOD = 0x9a6233;

const box = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, yaw = 0): BufferGeometry => paintPlace(new BoxGeometry(w, h, d), c, x, y, z, yaw);

/** Merges painted parts for the scenery materials (sway, surface and colour on every part). */
export function mergeParts(parts: readonly BufferGeometry[]): BufferGeometry {
  const ready = parts.map((p) => {
    const g = sceneryGeometry(p);
    if (!g.getAttribute('surface')) g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
    return g;
  });
  return ready.length ? mergeGeometries(ready)! : new BufferGeometry();
}

/** Eyes on both flanks at (±x, y, z), looking sideways like a fish's. */
function sideEyes(x: number, y: number, z: number, eye: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(box(0.012, eye * 1.15, eye, INK, s * (x + 0.006), y, z));
    out.push(box(0.008, eye * 0.38, eye * 0.38, WHITE, s * (x + 0.014), y + eye * 0.25, z + eye * 0.2));
  }
  return out;
}

/** Fish species: name, body, fin and stripe colours, size (m). */
export const FISH = [
  { id: 'sunny', name: 'Sunny Sprat', body: 0xf5cd30, fin: 0x1e88e5, stripe: 0xfff3b0, size: 0.6 },
  { id: 'coral', name: 'Stripy Snapper', body: 0xff7a2e, fin: 0xffffff, stripe: 0xffffff, size: 0.7 },
  { id: 'berry', name: 'Berry Puffer', body: 0xc46ae0, fin: 0xff9ad0, stripe: 0xf3d6ff, size: 0.55 },
  { id: 'mint', name: 'Mint Mackerel', body: 0x3fc9b0, fin: 0x1e6fb0, stripe: 0xd8fff6, size: 0.8 },
] as const;

/** A fish's colours. */
export interface FishLook {
  readonly body: number;
  readonly fin: number;
  readonly stripe: number;
}

/** A fish 1 m long (scale by species size), nose to +z, belly at y 0: a deep body, its stripes in the scales, fins that fold. */
export function fishGeometry(species: FishLook): BufferGeometry {
  const scales: Paint = (p, n) => (Math.abs(Math.abs(p.z) - 0.11) < 0.045 && n.y > -0.7 ? species.stripe : n.y < -0.5 ? species.stripe : species.body);
  const body = [[-0.36, 0.03, 0.07], [-0.16, 0.1, 0.16], [-0.06, 0.12, 0.2], [0.06, 0.13, 0.21], [0.16, 0.125, 0.2], [0.36, 0.1, 0.15], [0.5, 0.05, 0.07]];
  const p = [loft(body.map(([z, w, h]) => ({ z: z!, y: 0.24, w: w!, h: h!, c: 0.55 })), scales)];
  p.push(plate([[0, 0.24, -0.32], [0, 0.5, -0.54], [0, 0.27, -0.46], [0, 0.02, -0.54]], 0.03, species.fin), plate([[0, 0.42, 0.2], [0, 0.6, -0.08], [0, 0.4, -0.16]], 0.03, species.fin));
  for (const s of [-1, 1]) p.push(plate([[s * 0.11, 0.2, 0.2], [s * 0.3, 0.1, 0.02], [s * 0.12, 0.13, 0.06]], 0.025, species.fin));
  p.push(...sideEyes(0.092, 0.3, 0.37, 0.085));
  return mergeParts(p);
}

/** The sea's animals ready for the scenery materials. */
export const dolphinGeometry = (): BufferGeometry => mergeParts([dolphin()]);
export const whaleGeometry = (): BufferGeometry => mergeParts([whale()]);
export const turtleGeometry = (): BufferGeometry => mergeParts([turtle()]);
/** A gull's body, and one wing from the shoulder (x 0) out to side `s` (flap by rolling it). */
export const gullBody = (): BufferGeometry => mergeParts([gull()]);
export const gullWing = (s: 1 | -1): BufferGeometry => mergeParts([wing(s)]);

/** Treasure chest 0.9 m wide: an arched lid ajar over its gold, bound in brass. */
export function chestGeometry(): BufferGeometry {
  const arch = (x: number, w: number, out: number): Vector3[] => [[-0.3, 0], [-0.3, 0.1], [-0.2, 0.22], [0, 0.28], [0.2, 0.22], [0.3, 0.1], [0.3, 0]].map(([z, y]) => new Vector3(x + w, y! * (1 + out * 2), z! * (1 + out)));
  const planks: Paint = (_, n) => (n.y > 0.8 || Math.abs(n.y) < 0.4 ? 0xa86c3a : 0xc08450);
  const lid = [skin([arch(0, -0.45, 0), arch(0, 0.45, 0)], planks), ...[-0.3, 0.3].map((x) => skin([arch(x, -0.05, 0.08), arch(x, 0.05, 0.08)], GOLD)), block(0.14, 0.17, 0.05, GOLD, 0, 0.02, 0.33)];
  const coins = [[-0.24, 0.46, 0.12, 0.1], [0.02, 0.47, 0.13, 0.12], [0.26, 0.46, 0.1, 0.1]].map(([x, y, z, r], i) => facet(new OctahedronGeometry(r), i === 1 ? 0x4fd0e0 : 0xffe27a, x, y, z));
  return mergeParts([
    block(0.9, 0.24, 0.6, WOOD, 0, 0.12, 0, 0.94), block(0.9, 0.2, 0.6, 0xa86c3a, 0, 0.34, 0), block(0.95, 0.06, 0.65, GOLD, 0, 0.44, 0),
    ...[-0.3, 0.3].map((x) => block(0.1, 0.43, 0.66, GOLD, x, 0.215, 0, 0.94)),
    ...coins, block(0.8, 0.04, 0.5, 0xf0b93a, 0, 0.46, 0),
    ...lid.map((g) => g.translate(0, 0, 0.3).rotateX(-0.32).translate(0, 0.47, -0.3)),
  ]);
}

/** Message bottle lying on the water: sea glass with a rolled letter showing through, its ribbon, and a cork. */
export function bottleGeometry(): BufferGeometry {
  const ring = (r: number, z: number): Vector3[] => Array.from({ length: 6 }, (_, i) => new Vector3(Math.cos(i * 1.047) * r, 0.16 + Math.sin(i * 1.047) * r, z));
  const glass: Paint = (p, n) => (p.z > 0.4 ? 0xc48a52 : p.z < -0.19 || p.z > 0.1 ? (n.y > 0.5 ? 0xc9f0f2 : 0x77c7d6) : Math.abs(p.z + 0.05) < 0.03 ? 0xe23d2b : n.y > -0.2 ? 0xfff3d2 : 0x9ad8de);
  return mergeParts([skin([[0.1, -0.3], [0.16, -0.24], [0.16, -0.18], [0.16, -0.08], [0.16, -0.02], [0.16, 0.09], [0.13, 0.17], [0.06, 0.25], [0.055, 0.36], [0.08, 0.37], [0.08, 0.41], [0.05, 0.41], [0.055, 0.5]].map(([r, z]) => ring(r!, z!)), glass)]);
}

/** Flying fish 0.9 m long, nose to +z: blue back, silver belly, two wide wing fins and a forked tail. */
export function flyingFishGeometry(): BufferGeometry {
  const back = 0x2f6fc0;
  const wing = 0xb6e4ff;
  const two: Paint = (_, n) => (n.y < 0.1 ? 0xdfe9f2 : back);
  const p = [loft([[-0.42, 0.02, 0.03], [-0.2, 0.07, 0.07], [0.15, 0.1, 0.1], [0.36, 0.085, 0.09], [0.5, 0.035, 0.04]].map(([z, w, h]) => ({ z: z!, y: 0.17, w: w!, h: h!, c: 0.5 })), two)];
  for (const s of [-1, 1]) p.push(plate([[s * 0.08, 0.2, 0.24], [s * 0.42, 0.27, 0.2], [s * 0.56, 0.24, 0.02], [s * 0.34, 0.21, -0.04], [s * 0.08, 0.19, 0.04]], 0.015, (q) => (Math.abs(q.x) > 0.36 ? 0xe8f8ff : wing)));
  p.push(plate([[0, 0.19, -0.38], [0, 0.36, -0.6], [0, 0.16, -0.46], [0, 0.02, -0.56]], 0.025, back), ...sideEyes(0.08, 0.2, 0.37, 0.06));
  return mergeParts(p);
}

/** A sandbar: sand disc, a leaning palm with coconuts, a red crab and a starfish. */
export function sandbarParts(): BufferGeometry[] {
  const sand = 0xf2dca0;
  const trunk = 0xa8743f;
  const leaf = 0x3fae4a;
  const p = [paintPlace(new CylinderGeometry(5.5, 7, 1.2, 14), sand, 0, -0.2, 0, 0), paintPlace(new CylinderGeometry(3.4, 5.5, 0.6, 12), 0xf8e8b8, 0.6, 0.5, 0.3, 0)];
  for (let i = 0; i < 6; i++) p.push(box(0.5, 0.7, 0.5, i % 2 ? trunk : 0x8a5a2e, 0.18 * i, 1.1 + i * 0.68, 0));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    p.push(paintPlace(new BoxGeometry(2.2, 0.08, 0.6).translate(1.1, 0, 0).rotateZ(-0.35), leaf, 1.0, 5.0, 0, a));
  }
  for (const [x, z] of [[1.2, 0.3], [0.9, -0.35], [1.3, -0.2]] as const) p.push(paintPlace(new SphereGeometry(0.22, 6, 4), 0x6b4423, x, 4.7, z, 0));
  p.push(box(0.7, 0.3, 0.5, 0xe23d2b, -2.2, 0.95, 1.6), box(0.1, 0.24, 0.1, 0xe23d2b, -2.4, 1.2, 1.8), box(0.1, 0.24, 0.1, 0xe23d2b, -2.0, 1.2, 1.8));
  p.push(box(0.1, 0.1, 0.06, INK, -2.4, 1.34, 1.83), box(0.1, 0.1, 0.06, INK, -2.0, 1.34, 1.83), box(0.3, 0.18, 0.2, 0xe23d2b, -2.75, 0.95, 1.95), box(0.3, 0.18, 0.2, 0xe23d2b, -1.65, 0.95, 1.95));
  for (let k = 0; k < 5; k++) p.push(paintPlace(new BoxGeometry(0.5, 0.08, 0.14).translate(0.25, 0, 0), 0xff8a5a, 2.4, 0.84, -1.8, (k / 5) * Math.PI * 2));
  return p;
}

/** A rock arch rising from the sea (sky shows through). */
export function archParts(): BufferGeometry[] {
  const a = 0x9aa3ad;
  const b = 0x7d8691;
  return [
    box(2.6, 9, 2.6, a, -3.4, 2.5, 0, 0.2),
    box(2.0, 4, 2.2, b, -3.2, 8.2, 0.2, 0.5),
    box(2.4, 8.5, 2.4, b, 3.4, 2.3, 0.3, -0.3),
    box(1.8, 3.6, 2.0, a, 3.1, 7.6, 0, 0.1),
    box(9.4, 2.0, 2.8, a, 0, 9.6, 0.1, 0.05),
    box(6.0, 1.0, 2.2, 0x6fbf5a, 0, 10.9, 0.1, 0.05),
    box(1.6, 1.2, 1.6, b, 5.6, -0.2, 1.4, 0.7),
  ];
}
