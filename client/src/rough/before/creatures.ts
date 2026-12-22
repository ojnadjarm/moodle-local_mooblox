import { BoxGeometry, BufferAttribute, ConeGeometry, CylinderGeometry, SphereGeometry, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintPlace } from '../../world/dressing';
import { sceneryGeometry } from '../../world/scenery';

/** Low-poly sea life and finds in the kit's box style, with the kid avatars' face (square ink eyes, a highlight, rosy cheeks). */

const INK = 0x2b2f3a;
const WHITE = 0xffffff;
const ROSE = 0xff8a9a;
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

/** Eyes on both flanks at (±x, y, z), looking sideways like a fish's, with a cheek below each. */
function sideEyes(x: number, y: number, z: number, eye: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    out.push(box(0.012, eye * 1.15, eye, INK, s * (x + 0.006), y, z));
    out.push(box(0.008, eye * 0.38, eye * 0.38, WHITE, s * (x + 0.014), y + eye * 0.25, z + eye * 0.2));
    out.push(box(0.006, eye * 0.4, eye * 0.8, ROSE, s * (x + 0.003), y - eye * 0.9, z - eye * 0.2));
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

/** A fish 1 m long (scale by species size), nose to +z, belly at y 0. */
export function fishGeometry(species: FishLook): BufferGeometry {
  const p = [box(0.26, 0.42, 0.62, species.body, 0, 0.24, 0.05), box(0.2, 0.3, 0.2, species.body, 0, 0.22, 0.42)];
  p.push(box(0.27, 0.43, 0.07, species.stripe, 0, 0.24, 0.12), box(0.27, 0.43, 0.07, species.stripe, 0, 0.24, -0.12));
  p.push(box(0.04, 0.42, 0.22, species.fin, 0, 0.24, -0.38), box(0.04, 0.16, 0.26, species.fin, 0, 0.5, 0.02));
  for (const s of [-1, 1]) p.push(box(0.12, 0.03, 0.14, species.fin, s * 0.16, 0.16, 0.2, s * 0.4));
  p.push(...sideEyes(0.1, 0.3, 0.42, 0.075), box(0.1, 0.03, 0.02, INK, 0, 0.16, 0.525));
  return mergeParts(p);
}

/** Dolphin about 2 m long: blue-grey back, pale belly, beak, dorsal fin, flukes, a smile. */
export function dolphinGeometry(): BufferGeometry {
  const back = 0x6c9fd6;
  const belly = 0xe8f1fb;
  const p = [box(0.5, 0.5, 1.3, back, 0, 0.3, 0), box(0.44, 0.44, 0.45, back, 0, 0.32, 0.8), box(0.2, 0.16, 0.32, back, 0, 0.22, 1.15)];
  p.push(box(0.46, 0.14, 1.2, belly, 0, 0.1, 0.05), box(0.18, 0.06, 0.3, belly, 0, 0.15, 1.15));
  p.push(box(0.36, 0.36, 0.4, back, 0, 0.32, -0.8), box(0.24, 0.24, 0.35, back, 0, 0.34, -1.15));
  p.push(box(0.8, 0.06, 0.28, back, 0, 0.34, -1.4), box(0.06, 0.36, 0.3, back, 0, 0.66, -0.1));
  for (const s of [-1, 1]) p.push(box(0.36, 0.05, 0.2, back, s * 0.38, 0.12, 0.4, s * 0.5));
  p.push(...sideEyes(0.22, 0.42, 0.88, 0.08), box(0.21, 0.03, 0.02, INK, 0, 0.2, 1.31));
  return mergeParts(p);
}

/** Whale about 9 m long: slate-blue back, cream throat grooves, a blowhole, flukes and a friendly face. */
export function whaleGeometry(): BufferGeometry {
  const navy = 0x4d74b0;
  const cream = 0xf4ead2;
  const p = [box(2.4, 2.0, 5.2, navy, 0, 1.0, 0.6), box(2.2, 1.8, 1.8, navy, 0, 1.0, 3.9), box(1.6, 1.4, 2.2, navy, 0, 1.0, -2.8)];
  // A rounded back and a little dorsal hump break the box silhouette.
  p.push(box(1.7, 0.36, 4.6, navy, 0, 2.16, 0.9), box(1.2, 0.24, 2.4, navy, 0, 1.78, -2.6), box(0.36, 0.42, 0.7, navy, 0, 2.4, -1.4));
  p.push(box(1.0, 0.9, 1.8, navy, 0, 1.05, -4.6), box(3.4, 0.22, 1.1, navy, 0, 1.1, -5.6));
  for (let i = 0; i < 4; i++) p.push(box(2.0 - i * 0.1, 0.08, 4.2, cream, 0, 0.02 + i * 0.12, 1.8 - i * 0.05));
  p.push(box(0.4, 0.2, 0.4, INK, 0, 2.0, 3.6));
  for (const s of [-1, 1]) p.push(box(1.6, 0.16, 0.7, navy, s * 1.6, 0.4, 2.4, s * 0.6));
  p.push(...sideEyes(1.1, 1.35, 4.2, 0.28));
  return mergeParts(p);
}

/** Sea turtle about 1.2 m: green shell with darker plates, head and four flippers. */
export function turtleGeometry(): BufferGeometry {
  const shell = 0x5aa84a;
  const plate = 0x3f7f37;
  const skin = 0x9ed27a;
  const p = [box(0.9, 0.28, 1.0, shell, 0, 0.18, 0), box(0.6, 0.14, 0.7, plate, 0, 0.36, 0), box(0.3, 0.06, 0.3, shell, 0, 0.45, 0)];
  p.push(box(0.3, 0.24, 0.3, skin, 0, 0.22, 0.62));
  for (const s of [-1, 1]) {
    p.push(box(0.5, 0.05, 0.22, skin, s * 0.6, 0.12, 0.25, s * 0.5), box(0.3, 0.05, 0.16, skin, s * 0.45, 0.1, -0.4, -s * 0.4));
  }
  p.push(...sideEyes(0.15, 0.28, 0.68, 0.06));
  return mergeParts(p);
}

/** Gull body (white, grey back, yellow beak), nose to +z; wings are `gullWings`. */
export function gullBody(): BufferGeometry {
  return mergeParts([
    box(0.22, 0.22, 0.6, WHITE, 0, 0, 0),
    box(0.2, 0.2, 0.2, WHITE, 0, 0.08, 0.36),
    box(0.06, 0.05, 0.16, GOLD, 0, 0.06, 0.52),
    box(0.16, 0.04, 0.24, 0xb8c3cf, 0, 0.1, -0.38),
    ...sideEyes(0.1, 0.13, 0.4, 0.04),
  ]);
}

/** One gull wing from the shoulder (x 0) out to side `s` (flap by rolling it). */
export function gullWing(s: 1 | -1): BufferGeometry {
  return mergeParts([box(0.72, 0.03, 0.24, 0xd6dee6, s * 0.36, 0, 0.02), box(0.18, 0.035, 0.2, INK, s * 0.8, 0, 0)]);
}

/** Treasure chest: wood with gold bands and lock, lid ajar with a glint inside. */
export function chestGeometry(): BufferGeometry {
  const p = [box(0.9, 0.5, 0.6, WOOD, 0, 0.25, 0), box(0.94, 0.08, 0.64, GOLD, 0, 0.5, 0), box(0.92, 0.22, 0.62, 0xb07a48, 0, 0.66, -0.06)];
  for (const x of [-0.3, 0.3]) p.push(box(0.08, 0.74, 0.66, GOLD, x, 0.38, -0.01));
  p.push(box(0.14, 0.16, 0.04, GOLD, 0, 0.42, 0.32), box(0.6, 0.06, 0.3, 0xfff2a0, 0, 0.56, 0.1));
  return mergeParts(p);
}

/** Message bottle lying on the water: sea-glass body, cork, a rolled note inside. */
export function bottleGeometry(): BufferGeometry {
  const glass = 0x8fd6e8;
  const p = [
    paintPlace(new CylinderGeometry(0.16, 0.16, 0.56, 8).rotateX(Math.PI / 2), glass, 0, 0.16, 0, 0),
    paintPlace(new CylinderGeometry(0.07, 0.12, 0.16, 8).rotateX(Math.PI / 2), glass, 0, 0.16, 0.36, 0),
    paintPlace(new CylinderGeometry(0.06, 0.06, 0.1, 6).rotateX(Math.PI / 2), 0xc48a52, 0, 0.16, 0.48, 0),
    paintPlace(new CylinderGeometry(0.07, 0.07, 0.36, 6).rotateX(Math.PI / 2), 0xfff8e0, 0, 0.17, -0.02, 0),
    box(0.04, 0.12, 0.04, 0xe23d2b, 0, 0.17, 0.16),
  ];
  return mergeParts(p);
}

/** Flying fish 0.9 m long, nose to +z: blue back, silver belly, two wide wing fins and a forked tail. */
export function flyingFishGeometry(): BufferGeometry {
  const back = 0x2f6fc0;
  const wing = 0xb6e4ff;
  const p = [box(0.18, 0.12, 0.7, back, 0, 0.2, 0), box(0.16, 0.08, 0.62, 0xdfe9f2, 0, 0.11, 0), box(0.16, 0.16, 0.16, back, 0, 0.17, 0.42)];
  for (const s of [-1, 1]) p.push(box(0.42, 0.02, 0.24, wing, s * 0.28, 0.21, 0.12, s * 0.25), box(0.04, 0.16, 0.2, back, s * 0.05, 0.12, -0.44, s * 0.4));
  p.push(...sideEyes(0.08, 0.2, 0.42, 0.06));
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

/** A small lighthouse tower: red and white bands, gallery, lamp room; `lampY` is the lamp's height. */
export const LIGHTHOUSE = { lampY: 6.6 } as const;
export function lighthouseParts(): BufferGeometry[] {
  const p: BufferGeometry[] = [paintPlace(new CylinderGeometry(1.7, 2.0, 0.8, 10), 0x9aa3ad, 0, 0.4, 0, 0)];
  for (let i = 0; i < 5; i++) p.push(paintPlace(new CylinderGeometry(1.15 - i * 0.08, 1.23 - i * 0.08, 1.0, 10), i % 2 ? WHITE : 0xe23d2b, 0, 1.3 + i, 0, 0));
  p.push(paintPlace(new CylinderGeometry(1.3, 1.3, 0.16, 10), INK, 0, 5.85, 0, 0));
  p.push(paintPlace(new CylinderGeometry(0.62, 0.62, 0.9, 8, 1, true), 0xe8f4ff, 0, 6.4, 0, 0));
  p.push(paintPlace(new ConeGeometry(0.85, 0.8, 8), 0xe23d2b, 0, 7.25, 0, 0), paintPlace(new SphereGeometry(0.14, 6, 4), GOLD, 0, 7.7, 0, 0));
  return p;
}
