import { BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, Path, Shape, TubeGeometry, Vector3 } from 'three';
import { seededRandom } from '../random';

/** Art-bible colours the activity props are painted in (ART-BIBLE.md palette). */
export const PropColour = {
  cream: 0xf4e6cc,
  creamShade: 0xd2bc9a,
  wood: 0xb97a4a,
  woodShade: 0x8a5636,
  teal: 0x2fa39a,
  tealShade: 0x1f7a78,
  coral: 0xf07a5f,
  sun: 0xf6c445,
  rock: 0xc7bbc9,
  rockShade: 0x8e86a3,
  iron: 0x3b3f4c,
  page: 0xfffaf0,
  screen: 0x24467e,
  glass: 0xbfe6f0,
  red: 0xe5484d,
  green: 0x5db761,
  sky: 0x7dbdeb,
  blue: 0x2f7fe0,
  orange: 0xff9a3c,
  purple: 0x8e5ad8,
  pink: 0xff8fb8,
  peach: 0xffc9b5,
  dark: 0x2b2f3a,
  /** Writing on paper. */
  ink: 0x5d5675,
  /** The pale end of sawn wood. */
  sawn: 0xdcae80,
  rope: 0xe2d2ae,
  /** Field stone, the warm one. */
  stone: 0xb59f86,
  brassShade: 0xc8922e,
  /** Whatever burns or shines (lamps, bulbs, flames' hearts, lit windows) wears this one colour, so that a night can find it. */
  lamp: 0xffd890,
} as const;

/** A w x h panel `d` thick facing +z, centred on the origin: rounded corners of radius `r` and a soft bevelled edge. */
export function roundedPanel(w: number, h: number, d: number, r: number, bevel = 0.03): BufferGeometry {
  const iw = w / 2 - bevel;
  const ih = h / 2 - bevel;
  const k = Math.min(r, iw, ih);
  const s = new Shape();
  s.moveTo(-iw + k, -ih);
  s.lineTo(iw - k, -ih);
  s.absarc(iw - k, -ih + k, k, -Math.PI / 2, 0, false);
  s.lineTo(iw, ih - k);
  s.absarc(iw - k, ih - k, k, 0, Math.PI / 2, false);
  s.lineTo(-iw + k, ih);
  s.absarc(-iw + k, ih - k, k, Math.PI / 2, Math.PI, false);
  s.lineTo(-iw, -ih + k);
  s.absarc(-iw + k, -ih + k, k, Math.PI, Math.PI * 1.5, false);
  return extrude(s, d, bevel);
}

function extrude(s: Shape, d: number, bevel: number): BufferGeometry {
  const depth = Math.max(0.001, d - 2 * bevel);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 2 });
  g.deleteAttribute('uv');
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A flat shape `d` thick, facing +z, centred on z. */
export function solid(s: Shape | Shape[], d: number, curve = 5): BufferGeometry {
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: curve });
  g.deleteAttribute('uv');
  return g.translate(0, 0, -d / 2);
}

/** The polygon through `points`, `d` thick. */
export function poly(points: readonly (readonly [number, number])[], d: number): BufferGeometry {
  const s = new Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return solid(s, d);
}

/** A star of radius `r`. */
export function star(r: number, d: number, points = 5, inner = 0.45): BufferGeometry {
  return poly(Array.from({ length: points * 2 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 ? r * inner : r;
    return [Math.cos(a) * k, Math.sin(a) * k] as const;
  }), d);
}

/** A fat arrow along +x, `len` long, its tail at the origin. */
export const arrow = (len: number, h: number, d: number): BufferGeometry =>
  poly([[0, -h * 0.3], [len - h * 0.6, -h * 0.3], [len - h * 0.6, -h * 0.62], [len, 0], [len - h * 0.6, h * 0.62], [len - h * 0.6, h * 0.3], [0, h * 0.3]], d);

/** The question mark `h` high, standing on y = 0; `inset` draws the same mark that much slimmer (its inlaid face). */
export function question(h: number, d: number, inset = 0): BufferGeometry[] {
  const s = new Shape();
  const [cx, cy, R, r, w] = [0, 0.7, 0.3 - inset, 0.13 + inset, 0.085 - inset];
  s.absarc(cx, cy, R, Math.PI, -Math.PI * 0.32, true);
  s.lineTo(w, 0.4);
  s.lineTo(w, 0.27 + inset);
  s.lineTo(-w, 0.27 + inset);
  s.lineTo(-w, 0.47);
  s.lineTo(Math.cos(-Math.PI * 0.3) * r, cy + Math.sin(-Math.PI * 0.3) * r);
  s.absarc(cx, cy, r, -Math.PI * 0.3, Math.PI, false);
  s.closePath();
  const dot = new Shape();
  dot.absarc(0, 0.1, 0.1 - inset, 0, Math.PI * 2, false);
  return [solid(s, d / h, 7).scale(h, h, h), solid(dot, d / h, 5).scale(h, h, h)];
}

/** Letters A, B and C about 1 high, centred. */
export function letter(c: 'A' | 'B' | 'C', h: number, d: number): BufferGeometry {
  const s = new Shape();
  if (c === 'A') {
    [[-0.42, -0.5], [-0.2, -0.5], [-0.13, -0.27], [0.13, -0.27], [0.2, -0.5], [0.42, -0.5], [0.13, 0.5], [-0.13, 0.5]].forEach(([x, y], i) => (i ? s.lineTo(x!, y!) : s.moveTo(x!, y!)));
    const hole = new Path();
    [[-0.075, -0.08], [0.075, -0.08], [0, 0.22]].forEach(([x, y], i) => (i ? hole.lineTo(x!, y!) : hole.moveTo(x!, y!)));
    s.holes.push(hole);
  } else if (c === 'B') {
    s.moveTo(-0.35, -0.5);
    s.lineTo(0.05, -0.5);
    s.absarc(0.07, -0.21, 0.29, -Math.PI / 2, Math.PI * 0.42, false);
    s.absarc(0.04, 0.25, 0.25, -Math.PI * 0.3, Math.PI / 2, false);
    s.lineTo(-0.35, 0.5);
    for (const [y, r] of [[-0.21, 0.1], [0.25, 0.085]] as const) {
      const hole = new Path();
      hole.moveTo(-0.13, y - r);
      hole.lineTo(0.04, y - r);
      hole.absarc(0.04, y, r, -Math.PI / 2, Math.PI / 2, false);
      hole.lineTo(-0.13, y + r);
      s.holes.push(hole);
    }
  } else {
    s.absarc(0.05, 0, 0.5, Math.PI * 0.27, Math.PI * 1.73, false);
    s.absarc(0.05, 0, 0.27, Math.PI * 1.73, Math.PI * 0.27, true);
  }
  s.closePath();
  return solid(s, d / h, 6).scale(h, h, h);
}

/** A jigsaw piece `a` wide centred on the origin; each side (top, right, bottom, left) flat 0, knob 1 or socket -1. */
export function jigsaw(a: number, sides: readonly [number, number, number, number], d: number): BufferGeometry {
  const s = new Shape();
  const k = a * 0.17;
  const h = a / 2;
  s.moveTo(-h, h);
  // Clockwise from the top left; `out` is the side's outward normal.
  const corners = [[-h, h], [h, h], [h, -h], [-h, -h], [-h, h]] as const;
  const outs = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
  sides.forEach((side, i) => {
    const [ax, ay] = corners[i]!;
    const [bx, by] = corners[i + 1]!;
    const [ox, oy] = outs[i]!;
    if (side) {
      const cx = (ax + bx) / 2 + ox * side * k * 0.75;
      const cy = (ay + by) / 2 + oy * side * k * 0.75;
      const base = Math.atan2(oy * side, ox * side);
      const from = base + Math.PI * 0.75 * side;
      s.absarc(cx, cy, k, from, from - Math.PI * 1.5 * side, side > 0);
    }
    s.lineTo(bx, by);
  });
  return solid(s, d, 5);
}

/** A sheet of paper w x h with a folded top right corner of `f`. */
export const sheet = (w: number, h: number, d: number, f: number): BufferGeometry =>
  poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2 - f], [w / 2 - f, h / 2], [-w / 2, h / 2]], d);

/** A tube through points (cables, paper clips, handles). */
export const tube = (points: readonly (readonly [number, number, number])[], r: number, steps = 30, sides = 6): BufferGeometry =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', 0.35), steps, r, sides);

/** A globe of radius r: the sea, land standing out of it with a sandy coast and a few peaks, ice at the poles. */
export function globe(r: number, sea: number, land: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 3);
  const rand = seededRandom(5);
  const lumps = Array.from({ length: 9 }, () => ({ v: new Vector3(rand() - 0.5, (rand() - 0.5) * 0.9, rand() - 0.35).normalize(), k: 0.84 + rand() * 0.1 }));
  const from = g.getAttribute('position');
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const tri = (a: Vector3, b: Vector3, d: Vector3, hex: number, k = 1): void => {
    c.set(hex).multiplyScalar(k);
    for (const p of [a, b, d]) pos.push(p.x, p.y, p.z), col.push(c.r, c.g, c.b);
  };
  const m = new Vector3();
  for (let t = 0; t < from.count; t += 3) {
    const v = [0, 1, 2].map((i) => new Vector3().fromBufferAttribute(from, t + i));
    m.copy(v[0]!).add(v[1]!).add(v[2]!).normalize();
    const ice = Math.abs(m.y) > 0.9;
    if (!ice && !lumps.some((l) => l.v.dot(m) > l.k)) {
      tri(v[0]!.multiplyScalar(r), v[1]!.multiplyScalar(r), v[2]!.multiplyScalar(r), sea, 0.94 + ((t / 3) % 3) * 0.05);
      continue;
    }
    // Each piece of land is a low block: its walls are the coast.
    const top = v.map((p) => p.clone().multiplyScalar(r * 1.035));
    const foot = v.map((p) => p.clone().multiplyScalar(r * 0.995));
    tri(top[0]!, top[1]!, top[2]!, ice ? PropColour.page : land, 0.86 + ((t / 3) % 4) * 0.08);
    for (let i = 0; i < 3; i++) {
      const mid = foot[i]!.clone().add(foot[(i + 1) % 3]!).normalize();
      const over = mid.multiplyScalar(2).sub(m).normalize();
      if (lumps.some((l) => l.v.dot(over) > l.k) || Math.abs(over.y) > 0.9) continue;
      const j = (i + 1) % 3;
      tri(foot[i]!, foot[j]!, top[j]!, ice ? PropColour.glass : 0xf0d79a);
      tri(foot[i]!, top[j]!, top[i]!, ice ? PropColour.glass : 0xf0d79a);
    }
  }
  g.dispose();
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

export const ball = (r: number, detail = 1): BufferGeometry => new IcosahedronGeometry(r, detail);

export const rod = (r: number, h: number, sides = 8): BufferGeometry => new CylinderGeometry(r, r, h, sides);

/** A tick `s` across, `d` thick. */
export const tick = (s: number, d: number): BufferGeometry =>
  poly([[-0.5, 0.02], [-0.32, 0.2], [-0.13, 0.01], [0.32, 0.46], [0.5, 0.28], [-0.13, -0.35]].map(([x, y]) => [x! * s, y! * s] as const), d);

/** A heart about `s` across, `d` thick. */
export function heart(s: number, d: number): BufferGeometry {
  const h = new Shape();
  h.moveTo(0, -0.5 * s);
  h.bezierCurveTo(-0.75 * s, 0, -0.5 * s, 0.6 * s, 0, 0.25 * s);
  h.bezierCurveTo(0.5 * s, 0.6 * s, 0.75 * s, 0, 0, -0.5 * s);
  return solid(h, d, 6);
}

/** A folded sheet of paper: one triangle in space, `d` thick. */
export function slab(v: readonly (readonly [number, number, number])[], d: number): BufferGeometry {
  const at = (i: number, s: number): number[] => [v[i]![0], v[i]![1] + (s * d) / 2, v[i]![2]];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([[0, 1, 2], [2, 1, 0]].flatMap((f) => [1, -1].flatMap((s) => f.flatMap((i) => at(i, s)))), 3));
  g.computeVertexNormals();
  return g;
}
