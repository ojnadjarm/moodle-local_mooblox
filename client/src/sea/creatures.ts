import { BoxGeometry, BufferAttribute, CylinderGeometry, SphereGeometry, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintPlace } from '../world/dressing';
import { sceneryGeometry } from '../world/scenery';
import * as rough from '../rough/animals';
import { lightParts } from '../rough/land';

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
  return mergeParts([rough.dolphin()]);
}

/** Whale about 9 m long: slate-blue back, cream throat grooves, a blowhole, flukes and a friendly face. */
export function whaleGeometry(): BufferGeometry {
  return mergeParts([rough.whale()]);
}

/** Sea turtle about 1.2 m: green shell with darker plates, head and four flippers. */
export function turtleGeometry(): BufferGeometry {
  return mergeParts([rough.turtle()]);
}

/** Gull body (white, grey back, yellow beak), nose to +z; wings are `gullWings`. */
export function gullBody(): BufferGeometry {
  return mergeParts([rough.gullBody()]);
}

/** One gull wing from the shoulder (x 0) out to side `s` (flap by rolling it). */
export function gullWing(s: 1 | -1): BufferGeometry {
  return mergeParts([rough.gullWing(s)]);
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
  return lightParts();
}
