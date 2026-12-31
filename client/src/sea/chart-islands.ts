import { seededRandom } from '../world/random';
import { asleep, INK, mix } from './chart-ink';
import type { Pt } from './chart-plan';

/** An island as drawn: centre, top radius (px), seed, woken, the home plaza; `port` is the bearing of its port on the canvas. */
export interface DrawnIsland {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly seed: number;
  readonly awake: boolean;
  readonly home: boolean;
  readonly port: number;
  /** Its coast where it is not round, in radii off its middle, and where on it the plaza lies. */
  readonly shape?: readonly Pt[];
  readonly heart?: Pt;
}

/** Light from the upper left, as the HUD icons. */
const LIGHT = { x: -0.55, y: -0.83 };

/** The island's top outline on the unit circle: `n` corners, nearly round like the world's island discs. */
export function rim(seed: number, n = 14): Pt[] {
  const rand = seededRandom(seed * 7919 + 17);
  const turn = rand() * Math.PI * 2;
  return Array.from({ length: n }, (_, i) => {
    const a = turn + ((i + (rand() - 0.5) * 0.35) / n) * Math.PI * 2;
    const r = 0.95 + rand() * 0.08;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
}

const cliffOf = (r: number, u: number): number => Math.max(3.5 * u, r * 0.17);

function path(ctx: CanvasRenderingContext2D, pts: readonly Pt[], cx: number, cy: number, s: number): void {
  ctx.beginPath();
  pts.forEach((p, k) => (k ? ctx.lineTo(cx + p.x * s, cy + p.y * s) : ctx.moveTo(cx + p.x * s, cy + p.y * s)));
  ctx.closePath();
}

/** The water round every island: a dotted depth line and two stepped turquoise shallows, all bands merged across islands. */
export function drawShallows(ctx: CanvasRenderingContext2D, list: readonly DrawnIsland[], u: number): void {
  for (const d of list) {
    path(ctx, rim(d.seed + 101, 18), d.x, d.y + cliffOf(d.r, u), d.r * (d.shape ? 1.45 : 1.78));
    ctx.setLineDash([2 * u, 4 * u]);
    ctx.strokeStyle = 'rgba(46, 116, 140, 0.32)';
    ctx.lineWidth = 1.1 * u;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const [s, fill] of [
    [1.52, 'rgba(196, 236, 236, 0.75)'],
    [1.28, INK.shallow],
  ] as const) {
    ctx.fillStyle = fill;
    for (const d of list) {
      path(ctx, d.shape ?? rim(d.seed + 57, 16), d.x, d.y + cliffOf(d.r, u), d.r * (d.shape ? 1 : s));
      ctx.fill();
      if (!d.shape) continue;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = fill;
      ctx.lineWidth = d.r * (s - 1);
      ctx.stroke();
    }
  }
}

/** One island as a low-poly diorama, as seen from the boat (beach, cliff, lawn, trees), grey while asleep. */
export function drawIsland(ctx: CanvasRenderingContext2D, d: DrawnIsland, u: number): void {
  const c = d.awake ? (h: string) => h : (h: string) => mix(asleep(h), '#f1ebdd', 0.28);
  const pts = d.shape ?? rim(d.seed);
  const heart = { x: d.x + (d.heart?.x ?? 0) * d.r, y: d.y + (d.heart?.y ?? 0) * d.r };
  const { x: cx, y: cy, r } = d;
  const ch = cliffOf(r, u);

  // Beach at the waterline, with its wet edge.
  path(ctx, pts, cx, cy + ch * 1.05, r * (d.shape ? 1 : 1.12));
  ctx.fillStyle = c('#f2d68a');
  ctx.fill();
  ctx.strokeStyle = c('#dcb768');
  ctx.lineWidth = u;
  ctx.stroke();

  // Cliff band: every face that looks south, shaded by how it turns to the light, dirt over dark dirt.
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length]!;
    const nx = q.y - p.y;
    const ny = -(q.x - p.x);
    if (ny <= 0) return;
    const b = 0.5 - 0.5 * (nx / Math.hypot(nx, ny));
    const quad = (y0: number, y1: number): void => {
      ctx.beginPath();
      ctx.moveTo(cx + p.x * r, cy + p.y * r + y0);
      ctx.lineTo(cx + q.x * r, cy + q.y * r + y0);
      ctx.lineTo(cx + q.x * r, cy + q.y * r + y1);
      ctx.lineTo(cx + p.x * r, cy + p.y * r + y1);
      ctx.closePath();
    };
    quad(-0.5, ch * 0.45);
    ctx.fillStyle = c(mix('#74492a', '#a87040', b));
    ctx.fill();
    quad(ch * 0.44, ch);
    ctx.fillStyle = c(mix('#4f321d', '#76502f', b));
    ctx.fill();
  });

  // Lawn: a flat top in two rings of low-poly facets, a touch lighter toward the light.
  const jitter = seededRandom(d.seed * 13 + 3);
  const inner = pts.map((p, k) => {
    const q = pts[(k + 1) % pts.length]!;
    const s = 0.52 + jitter() * 0.12;
    return { x: ((p.x + q.x) / 2) * s, y: ((p.y + q.y) / 2) * s };
  });
  const facet = (a: Pt, b: Pt, e: Pt): void => {
    const mx = (a.x + b.x + e.x) / 3;
    const my = (a.y + b.y + e.y) / 3;
    const tone = 0.55 + 0.32 * (mx * LIGHT.x + my * LIGHT.y) + (jitter() - 0.5) * 0.14;
    ctx.beginPath();
    ctx.moveTo(cx + a.x * r, cy + a.y * r);
    ctx.lineTo(cx + b.x * r, cy + b.y * r);
    ctx.lineTo(cx + e.x * r, cy + e.y * r);
    ctx.closePath();
    const fill = c(mix('#4f9a45', '#8fdc76', tone));
    ctx.fillStyle = fill;
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.6;
    ctx.fill();
    ctx.stroke();
  };
  if (d.shape) {
    // A coast of its own is no fan of facets: the same facets on a grid, cut to it.
    ctx.save();
    path(ctx, pts, cx, cy, r);
    ctx.clip();
    const n = 7;
    const at = Array.from({ length: (n + 1) ** 2 }, (_, k) => ({ x: ((k % (n + 1)) * 2.2) / n - 1.1 + (jitter() - 0.5) * 0.14, y: (Math.floor(k / (n + 1)) * 2.2) / n - 1.1 + (jitter() - 0.5) * 0.14 }));
    for (let k = 0; k < n * n; k++) {
      const [a, b] = [Math.floor(k / n) * (n + 1) + (k % n), (Math.floor(k / n) + 1) * (n + 1) + (k % n)];
      facet(at[a]!, at[a + 1]!, at[b]!);
      facet(at[a + 1]!, at[b + 1]!, at[b]!);
    }
    ctx.restore();
  } else pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length]!;
    const i0 = inner[(k + pts.length - 1) % pts.length]!;
    const i1 = inner[k]!;
    facet(p, q, i1);
    facet(p, i1, i0);
    facet({ x: 0, y: 0 }, i0, i1);
  });
  path(ctx, pts, cx, cy, r);
  ctx.strokeStyle = c('#b4ea98');
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.2 * u;
  ctx.stroke();
  ctx.globalAlpha = 1;

  const plaza = d.shape ? r * 0.6 : r;
  if (d.home) homePlaza(ctx, heart.x, heart.y, plaza, u, c);
  for (const t of trees(d, u)) tree(ctx, t, c, d.awake ? 0.22 : 0.07);
  if (d.home) timekeeper(ctx, heart.x + plaza * 0.06, heart.y - plaza * 0.02, Math.max(4 * u, plaza * 0.11), c);
}

interface Tree {
  readonly x: number;
  readonly y: number;
  readonly s: number;
  readonly pine: boolean;
}

/** Trees on the lawn, clear of the port side and of Home's plaza, back to front. */
function trees(d: DrawnIsland, u: number): Tree[] {
  const rand = seededRandom(d.seed * 31 + 5);
  const s = Math.max(4 * u, Math.min(12 * u, d.r * 0.16));
  const want = Math.max(4, Math.min(12, Math.round(d.r / (5.5 * u))));
  const out: Tree[] = [];
  for (let tries = 0; tries < 80 && out.length < want; tries++) {
    const a = rand() * Math.PI * 2;
    if (d.shape) {
      const far = Math.sqrt(rand());
      const p = { x: Math.cos(a) * far, y: Math.sin(a) * far };
      const q = { x: d.x + p.x * d.r, y: d.y + p.y * d.r };
      if (!within(d.shape, p, 0.09) || Math.hypot(p.x - d.heart!.x, p.y - d.heart!.y) < 0.27 || out.some((t) => Math.hypot(t.x - q.x, t.y - q.y) < s * 1.5)) continue;
      out.push({ ...q, s: s * (0.85 + rand() * 0.3), pine: rand() < 0.4 });
      continue;
    }
    const dist = (0.25 + Math.sqrt(rand()) * 0.55) * d.r;
    const off = Math.abs(Math.atan2(Math.sin(a - d.port), Math.cos(a - d.port)));
    if (off < 0.75 && dist > d.r * 0.3) continue;
    if (d.home && dist < d.r * 0.42) continue;
    const x = d.x + Math.cos(a) * dist;
    const y = d.y + Math.sin(a) * dist * 0.92;
    if (out.some((t) => Math.hypot(t.x - x, t.y - y) < s * 1.5)) continue;
    out.push({ x, y, s: s * (0.85 + rand() * 0.3), pine: rand() < 0.4 });
  }
  return out.sort((a, b) => a.y - b.y);
}

/** Whether `p` lies inside `shape`, `inset` or more from its corners. */
function within(shape: readonly Pt[], p: Pt, inset: number): boolean {
  let inside = false;
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside;
  });
  return inside && shape.every((a) => Math.hypot(a.x - p.x, a.y - p.y) > inset);
}

function tree(ctx: CanvasRenderingContext2D, t: Tree, c: (h: string) => string, shade: number): void {
  const { x, y, s } = t;
  ctx.fillStyle = `rgba(30, 60, 25, ${shade})`;
  ctx.beginPath();
  ctx.ellipse(x + s * 0.35, y + s * 0.12, s * 0.75, s * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c('#694028');
  ctx.fillRect(x - s * 0.12, y - s * 0.45, s * 0.24, s * 0.5);
  if (t.pine) {
    for (const [base, half, top, k] of [
      [y - s * 0.3, s * 0.62, y - s * 1.45, 0],
      [y - s * 0.95, s * 0.45, y - s * 1.9, 1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, base);
      ctx.lineTo(x - half, base);
      ctx.closePath();
      ctx.fillStyle = c(k ? '#2f8e4c' : '#287f47');
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, base);
      ctx.lineTo(x - half, base);
      ctx.closePath();
      ctx.fillStyle = c('#45ad5c');
      ctx.fill();
    }
    return;
  }
  const cy = y - s * 0.85;
  const hex = (k: number) => ({ x: x + Math.cos((k / 6) * Math.PI * 2 + Math.PI / 6) * s * 0.7, y: cy + Math.sin((k / 6) * Math.PI * 2 + Math.PI / 6) * s * 0.66 });
  ctx.beginPath();
  for (let k = 0; k < 6; k++) (k ? ctx.lineTo : ctx.moveTo).call(ctx, hex(k).x, hex(k).y);
  ctx.closePath();
  ctx.fillStyle = c('#34a853');
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, cy);
  for (const k of [2, 3, 4]) ctx.lineTo(hex(k).x, hex(k).y);
  ctx.closePath();
  ctx.fillStyle = c('#5cc46a');
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(hex(4).x, hex(4).y);
  ctx.lineTo(hex(5).x, hex(5).y);
  ctx.closePath();
  ctx.fillStyle = c('#78d283');
  ctx.fill();
}

/** Home's spawn plaza: terracotta paving in a cream ring. */
function homePlaza(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, c: (h: string) => string): void {
  const pr = r * 0.26;
  ctx.beginPath();
  ctx.ellipse(x, y, pr, pr * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = c('#f1e3c4');
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, pr * 0.78, pr * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = c('#d98a5f');
  ctx.fill();
  ctx.strokeStyle = c('#c0704a');
  ctx.lineWidth = 0.8 * u;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * pr * 0.78, y + Math.sin(a) * pr * 0.72);
    ctx.stroke();
  }
}

/** The hub's Timekeeper: a stone wizard in a teal hat holding his clock, standing up off the paper. */
function timekeeper(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, c: (h: string) => string): void {
  const h = w * 2.7;
  const shape = (fill: string, ...pts: readonly (readonly [number, number])[]): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [px, py] of pts) ctx.lineTo(x + px * w, y - py * h);
    ctx.closePath();
    ctx.fill();
  };
  shape('rgba(30, 60, 25, 0.25)', [-0.6, 0], [0.6, 0], [2.0, -0.18], [1.0, -0.22]);
  // His cloak and head, lit from the left.
  shape(c('#efe9dc'), [-0.62, 0], [0, 0], [0, 1.05], [-0.36, 1.05]);
  shape(c('#c9bfac'), [0, 0], [0.62, 0], [0.36, 1.05], [0, 1.05]);
  // The hat: a wide brim and a bent point.
  shape(c('#38b2a0'), [-0.78, 0.98], [0, 0.92], [0, 1.62], [-0.34, 1.08]);
  shape(c('#22786c'), [0, 0.92], [0.78, 0.98], [0.34, 1.08], [0.42, 1.56], [0, 1.62]);
  ctx.beginPath();
  ctx.arc(x, y - h * 0.56, w * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = c('#c8962e');
  ctx.lineWidth = Math.max(0.8, w * 0.12);
  ctx.stroke();
  ctx.strokeStyle = c('#2b2f3a');
  ctx.lineWidth = Math.max(0.6, w * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.56 - w * 0.28);
  ctx.lineTo(x, y - h * 0.56);
  ctx.lineTo(x + w * 0.2, y - h * 0.56);
  ctx.stroke();
}
