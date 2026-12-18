import { BufferAttribute, BufferGeometry, CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UI_FONT } from '../ui/style';
import { CREST } from './rainbow-arch-art';

/** The course name over a rainbow arch's clouds: its canvas atlas, its geometry and how its shader colours it. */

/** What a name shows: open, finished (the gold cups on the crest are its mark) or locked by a path (grey, padlock). */
export type ArchState = 'open' | 'locked' | 'done';

/** The three designs looked at (T2760): a cloth ribbon banner, arched 3D letters, letters puffed out of cloud. */
export type NameDesign = 'ribbon' | 'letters' | 'cloud';

/** The name panel (m): width, height (the cell's shape), its middle over the water, its face's z, how far it leans back to a viewer below. */
export const NAME = { w: 36, h: 11.25, y: CREST + 6.4, z: 5.9, lean: 0.12 } as const;
/** Pixels of one name cell (the panel's shape). */
export const CELL = { w: 1024, h: 320 } as const;
/** The letters' depth (m) and the slices it is drawn as (each an alpha-tested copy of the face). */
export const DEPTH = { m: 1.1, slices: 12 } as const;

/** The glint crossing a name's cream faces: seconds between glints, seconds to cross, its width (share of the name) and strength. */
const GLINT = { every: 7, cross: 1.4, width: 0.07, strength: 0.75 } as const;

/** One colour family: the cream face, the ink outline and the ink depth (near, far); a locked name greyed. */
export const INK = '#26305a';
const FACE = { open: ['#fffdf6', '#f6e6c4'], done: ['#fffdf6', '#f6e6c4'], locked: ['#e4e7ec', '#c3c8d1'] } as const;
const SIDE = { near: [0.2, 0.24, 0.42], far: [0.09, 0.11, 0.22] } as const;
const CLOUD_SIDE = { near: [0.8, 0.85, 0.93], far: [0.66, 0.72, 0.84] } as const;
const RIBBON = { cloth: '#fbf1dc', shade: '#e2cfa6', tail: [0.83, 0.74, 0.56], tailFar: [0.7, 0.6, 0.43] } as const;

/** The design shown: `?archname=a|b|c` on a dev page (T2760 stills), else the arched letters. */
export function nameDesign(): NameDesign {
  const pick = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('archname');
  return pick === 'a' ? 'ribbon' : pick === 'c' ? 'cloud' : 'letters';
}

/**
 * The name geometry facing +z, leant back to a viewer below: `letters`/`cloud` are the face plus slices behind it (attribute
 * `layer`, 0 face to 1 back); `ribbon` is a cloth strip bent along an arc with folded tails (`layer` 2 marks a tail).
 */
export function nameGeometry(design: NameDesign = 'letters'): BufferGeometry {
  if (design === 'ribbon') return ribbonGeometry();
  const n = design === 'cloud' ? 5 : DEPTH.slices;
  const parts: BufferGeometry[] = [];
  for (let k = 0; k <= n; k++) {
    const g = new PlaneGeometry(NAME.w, NAME.h).translate(0, 0, -(k / n) * DEPTH.m);
    g.setAttribute('layer', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(k / n), 1));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged.rotateX(NAME.lean).translate(0, NAME.y, NAME.z);
}

/** A ribbon banner: the cell mapped on a strip bent down at its ends, and a folded swallowtail behind each end. */
function ribbonGeometry(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const layer: number[] = [];
  const SEG = 14;
  const w = NAME.w * 0.86;
  const h = NAME.h * 0.56;
  const sag = 2.2;
  const at = (u: number, v: number): [number, number, number] => {
    const x = (u - 0.5) * w;
    const bend = sag * (2 * (u - 0.5)) ** 2;
    return [x, (v - 0.5) * h - bend, -Math.abs(u - 0.5) * 1.6];
  };
  const push = (p: [number, number, number], u: number, v: number, l: number): void => {
    pos.push(...p);
    uv.push(u, v);
    layer.push(l);
  };
  for (let i = 0; i < SEG; i++) {
    const u0 = i / SEG;
    const u1 = (i + 1) / SEG;
    for (const [u, v] of [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]] as const) push(at(u, v), u, v, 0);
  }
  for (const side of [-1, 1]) {
    const e = side < 0 ? 0 : 1;
    const top = at(e, 1);
    const bot = at(e, 0);
    const back = (p: [number, number, number], dx: number, dy: number, dz: number): [number, number, number] => [p[0] + side * dx, p[1] + dy, p[2] + dz];
    const a = back(top, -1.4, -0.6, -0.5);
    const b = back(bot, -1.4, -0.6, -0.5);
    const tipT = back(top, 3.2, -1.6, -1.2);
    const tipB = back(bot, 3.2, -1.6, -1.2);
    const notch = back([(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, top[2]], 1.9, -1.6, -1.2);
    for (const p of [a, b, notch, a, notch, tipT, b, tipB, notch]) push(p, 0, 0, 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('layer', new BufferAttribute(new Float32Array(layer), 1));
  return g.rotateX(NAME.lean).translate(0, NAME.y - 1.2, NAME.z);
}

/** The glsl colouring a name fragment from its atlas texel `tex`, its `vLayer`, `vLocal` (uv in the cell) and `archTime` (sets diffuseColor). */
export function nameColour(design: NameDesign): string {
  const v = (c: readonly number[]): string => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`;
  if (design === 'ribbon') {
    return `diffuseColor.rgb = vLayer > 1.5 ? mix(${v(RIBBON.tail)}, ${v(RIBBON.tailFar)}, 0.5) : tex.rgb;
diffuseColor.a = vLayer > 1.5 ? 1.0 : tex.a;`;
  }
  const side = design === 'cloud' ? CLOUD_SIDE : SIDE;
  return `float depth = gl_FrontFacing ? vLayer : 1.0 - vLayer;
float sweep = fract(archTime / ${GLINT.every.toFixed(1)} + (vCell.x + vCell.y) * 3.7) * ${(GLINT.every / GLINT.cross).toFixed(2)} - 0.2;
float glint = smoothstep(${GLINT.width.toFixed(2)}, 0.0, abs(vLocal.x + vLocal.y * 0.35 - sweep)) * smoothstep(0.55, 0.85, dot(tex.rgb, vec3(0.33)));
diffuseColor.rgb = depth < 0.001 ? mix(tex.rgb, vec3(1.0), glint * ${GLINT.strength.toFixed(2)}) : mix(${v(side.near)}, ${v(side.far)}, depth);
diffuseColor.a = tex.a;`;
}

/** The names: one cell per standing arch on one canvas, painted in the chosen design. */
export class NameAtlas {
  readonly texture: CanvasTexture;
  readonly cells: number;
  /** A narrow (portrait) view gets narrower names: two lines sooner. */
  narrow = false;
  private readonly cols: number;
  private readonly rows: number;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    cells: number,
    readonly design: NameDesign = 'letters',
  ) {
    this.cells = Math.max(1, cells);
    this.cols = this.cells > 4 ? 2 : 1;
    this.rows = Math.ceil(this.cells / this.cols);
    const canvas = document.createElement('canvas');
    canvas.width = CELL.w * this.cols;
    canvas.height = CELL.h * this.rows;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** Uv rectangle [u0, v0, u1, v1] of cell i (canvas y runs down, uv v up). */
  uv(i: number): readonly [number, number, number, number] {
    const x = (i % this.cols) / this.cols;
    const y = Math.floor(i / this.cols) / this.rows;
    return [x, 1 - y - 1 / this.rows, x + 1 / this.cols, 1 - y];
  }

  /** Paints `name` into cell i, a locked one grey behind a padlock. */
  paint(i: number, name: string, state: ArchState): void {
    const c = this.ctx;
    c.save();
    c.translate((i % this.cols) * CELL.w, Math.floor(i / this.cols) * CELL.h);
    c.clearRect(0, 0, CELL.w, CELL.h);
    if (this.design === 'ribbon') ribbon(c, name, state, this.narrow);
    else if (this.design === 'cloud') cloud(c, name, state, this.narrow);
    else letters(c, name, state, this.narrow);
    c.restore();
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** Fitted lines: their text and font size. */
interface Fit {
  readonly text: string[];
  readonly size: number;
}

/** One line as big as fits `width` (from `big` down to 70 %), else two smaller lines, an ellipsis as the last resort. */
function fitName(c: CanvasRenderingContext2D, text: string, width: number, big: number, pad = 0.36): Fit {
  const wide = (s: number, t: string): number => {
    c.font = `900 ${s}px ${UI_FONT}`;
    return c.measureText(t).width + s * pad;
  };
  for (let s = big; s >= big * 0.7; s -= 4) if (wide(s, text) <= width) return { text: [text], size: s };
  const words = text.split(/\s+/).filter(Boolean);
  for (let s = Math.round(big * 0.7); s >= big * 0.42; s -= 4) {
    for (let k = words.length - 1; k > 0; k--) {
      const a = words.slice(0, k).join(' ');
      const b = words.slice(k).join(' ');
      if (wide(s, a) <= width && wide(s, b) <= width) return { text: [a, b], size: s };
    }
  }
  const small = Math.round(big * 0.42);
  let cut = text;
  while (cut.length > 1 && wide(small, `${cut}…`) > width) cut = cut.slice(0, -1);
  return { text: [`${cut}…`], size: small };
}

/** Draws `text` centred on x along a circle of radius `r` (px) whose top is at y (a frown; r 0 straight), each glyph turned to it. */
function arcText(c: CanvasRenderingContext2D, text: string, x: number, y: number, r: number, draw: (g: string, gx: number, gy: number) => void): void {
  const total = c.measureText(text).width;
  const glyphs = [...text];
  let run = '';
  for (const g of glyphs) {
    const left = c.measureText(run).width;
    const w = c.measureText(run + g).width - left;
    run += g;
    const mid = left + w / 2 - total / 2;
    if (!r) {
      draw(g, x + mid, y);
      continue;
    }
    const a = mid / r;
    c.save();
    c.translate(x + Math.sin(a) * r, y + r - Math.cos(a) * r);
    c.rotate(a);
    draw(g, 0, 0);
    c.restore();
  }
}

/** Arched letters: cream faces with a thin ink outline, each line bent along an arc echoing the rainbow under it. */
function letters(c: CanvasRenderingContext2D, name: string, state: ArchState, narrow: boolean): void {
  const lock = state === 'locked' ? 120 : 0;
  const width = (narrow ? CELL.w * 0.62 : CELL.w - 80) - lock;
  const fit = fitName(c, name, width, 168);
  c.font = `900 ${fit.size}px ${UI_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const line = fit.size * 0.98;
  const x = CELL.w / 2 + lock / 2;
  const block = (fit.text.length - 1) * line;
  const top = CELL.h / 2 - block / 2 - fit.size * 0.08;
  const outline = fit.size * 0.16;
  const grad = c.createLinearGradient(0, top - fit.size / 2, 0, top + block + fit.size / 2);
  grad.addColorStop(0, FACE[state][0]);
  grad.addColorStop(1, FACE[state][1]);
  // Every line bends on one circle's arcs (centre below), the top line's sized to the widest line: they nest like the bands.
  const r0 = Math.max(Math.max(...fit.text.map((t) => c.measureText(t).width)) * 1.15, 700 + block);
  const lines = fit.text.map((t, k) => ({ t, y: top + k * line, r: r0 - k * line }));
  c.strokeStyle = INK;
  c.lineWidth = outline;
  for (const l of lines) arcText(c, l.t, x, l.y, l.r, (g, gx, gy) => c.strokeText(g, gx, gy));
  c.fillStyle = grad;
  for (const l of lines) arcText(c, l.t, x, l.y, l.r, (g, gx, gy) => c.fillText(g, gx, gy));
  if (lock) {
    const a = -(c.measureText(fit.text[0]!).width / 2 + outline / 2 + 64) / r0;
    padlock(c, x + Math.sin(a) * r0, top + r0 - Math.cos(a) * r0, 46);
  }
}

/** A ribbon banner: cream cloth with a stitched border, the name in ink. */
function ribbon(c: CanvasRenderingContext2D, name: string, state: ArchState, narrow: boolean): void {
  c.fillStyle = RIBBON.cloth;
  c.fillRect(0, 0, CELL.w, CELL.h);
  c.fillStyle = RIBBON.shade;
  c.fillRect(0, 0, CELL.w, 22);
  c.fillRect(0, CELL.h - 22, CELL.w, 22);
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.setLineDash([18, 12]);
  c.strokeRect(-10, 36, CELL.w + 20, CELL.h - 72);
  c.setLineDash([]);
  const fit = fitName(c, name, (narrow ? CELL.w * 0.62 : CELL.w - 120) - (state === 'locked' ? 120 : 0), 150, 0.1);
  c.font = `900 ${fit.size}px ${UI_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = state === 'locked' ? '#7d8594' : INK;
  const line = fit.size * 1.0;
  fit.text.forEach((t, k) => c.fillText(t, CELL.w / 2, CELL.h / 2 + (k - (fit.text.length - 1) / 2) * line + fit.size * 0.04));
}

/** Cloud letters: the name puffed out of cloud, faceted puffs lit from above, a blue-grey shade under them. */
function cloud(c: CanvasRenderingContext2D, name: string, state: ArchState, narrow: boolean): void {
  const fit = fitName(c, name, (narrow ? CELL.w * 0.62 : CELL.w - 110) - (state === 'locked' ? 120 : 0), 160, 0.5);
  const mask = document.createElement('canvas');
  mask.width = CELL.w;
  mask.height = CELL.h;
  const m = mask.getContext('2d', { willReadFrequently: true })!;
  m.font = `900 ${fit.size}px ${UI_FONT}`;
  m.textAlign = 'center';
  m.textBaseline = 'middle';
  m.fillStyle = '#fff';
  const line = fit.size * 1.05;
  fit.text.forEach((t, k) => m.fillText(t, CELL.w / 2, CELL.h / 2 + (k - (fit.text.length - 1) / 2) * line));
  const data = m.getImageData(0, 0, CELL.w, CELL.h).data;
  const step = Math.max(7, Math.round(fit.size * 0.07));
  const pts: [number, number][] = [];
  for (let y = 0; y < CELL.h; y += step) for (let x = 0; x < CELL.w; x += step) if (data[(y * CELL.w + x) * 4 + 3]! > 128) pts.push([x, y]);
  const r = fit.size * 0.13;
  const puff = (x: number, y: number, rr: number, fill: string, k: number): void => {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + k;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  };
  const grey = state === 'locked';
  pts.forEach(([x, y], k) => puff(x, y + r * 0.45, r * 1.15, grey ? '#9aa3b2' : '#a9b8d3', k));
  pts.forEach(([x, y], k) => puff(x, y, r, grey ? '#d4d8de' : '#e9eef8', k));
  pts.forEach(([x, y], k) => puff(x - r * 0.2, y - r * 0.3, r * 0.72, grey ? '#eceef1' : '#ffffff', k));
}

/** A chunky padlock centred on (x, y), `r` half its body width. */
function padlock(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = r * 0.5;
  c.beginPath();
  c.arc(x, y - r * 0.35, r * 0.62, Math.PI, 0);
  c.stroke();
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(x - r - 8, y - r * 0.4 - 8, 2 * r + 16, 1.7 * r + 16, 16);
  c.fill();
  c.fillStyle = '#c9ced6';
  c.beginPath();
  c.roundRect(x - r, y - r * 0.4, 2 * r, 1.7 * r, 10);
  c.fill();
  c.fillStyle = INK;
  c.beginPath();
  c.arc(x, y + r * 0.35, r * 0.22, 0, Math.PI * 2);
  c.fill();
}
