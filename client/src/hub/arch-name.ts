import { BufferAttribute, BufferGeometry, CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UI_FONT } from '../ui/style';
import { bankTop, CREST } from './rainbow-arch-art';

/**
 * The course name over a rainbow arch's clouds as arched 3D letters: cream faces with an ink outline bent along arcs that
 * echo the rainbow, an ink depth behind them, a glint now and then. Its canvas atlas, geometry and shader colouring.
 */

/** What a name shows: open, finished (the gold cups on the crest are its mark) or locked by a path (grey, padlock). */
export type ArchState = 'open' | 'locked' | 'done';

/** The pill over a name: its words, and whether it marks the path's Next course (orange) or a later one (pale). */
export interface ArchPill {
  readonly text: string;
  readonly next: boolean;
}

/** The name panel (m): width, height (the cell's shape), its middle over the water, its face's z, how far it leans back to a viewer below. */
export const NAME = { w: 36, h: 11.25, y: CREST + 9.2, z: 5.9, lean: 0.12 } as const;
/** Pixels of one name cell (the panel's shape). */
export const CELL = { w: 1024, h: 320 } as const;
/** Clearance (m) every letter keeps over the cloud bank and its cups, and the cell's inner margin (px). */
const CLEAR = { gap: 0.35, pad: 6 } as const;
/** The letters' depth (m) and the slices it is drawn as (each an alpha-tested copy of the face). */
const DEPTH = { m: 1.1, slices: 12 } as const;

/** The glint crossing a name's cream faces: seconds between glints, seconds to cross, its width (share of the name) and strength. */
const GLINT = { every: 7, cross: 1.4, width: 0.07, strength: 0.75 } as const;

/** The Next / Later pill over a name (px): its height, the gap under it, its font size. */
const PILL = { h: 104, gap: 12, size: 74 } as const;

/** One colour family: the cream face, the ink outline and the ink depth (near, far); a locked name greyed. */
const INK = '#26305a';
const FACE = { open: ['#fffdf6', '#f6e6c4'], done: ['#fffdf6', '#f6e6c4'], locked: ['#e4e7ec', '#c3c8d1'] } as const;
const SIDE = { near: [0.2, 0.24, 0.42], far: [0.09, 0.11, 0.22] } as const;

/** The name geometry facing +z, leant back to a viewer below: the face plus slices behind it (attribute `layer`, 0 face to 1 back). */
export function nameGeometry(): BufferGeometry {
  const n = DEPTH.slices;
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

/** The glsl colouring a name fragment from its atlas texel `tex`, its `vLayer`, `vLocal` (uv in the cell) and `archTime` (sets diffuseColor). */
export function nameColour(): string {
  const v = (c: readonly number[]): string => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`;
  return `float depth = gl_FrontFacing ? vLayer : 1.0 - vLayer;
float sweep = fract(archTime / ${GLINT.every.toFixed(1)} + (vCell.x + vCell.y) * 3.7) * ${(GLINT.every / GLINT.cross).toFixed(2)} - 0.2;
float glint = smoothstep(${GLINT.width.toFixed(2)}, 0.0, abs(vLocal.x + vLocal.y * 0.35 - sweep)) * smoothstep(0.55, 0.85, dot(tex.rgb, vec3(0.33)));
diffuseColor.rgb = depth < 0.001 ? mix(tex.rgb, vec3(1.0), glint * ${GLINT.strength.toFixed(2)}) : mix(${v(SIDE.near)}, ${v(SIDE.far)}, depth);
diffuseColor.a = tex.a;`;
}

/** The names: one cell per standing arch on one canvas. */
export class NameAtlas {
  readonly texture: CanvasTexture;
  readonly cells: number;
  /** A narrow (portrait) view gets narrower names: two lines sooner. */
  narrow = false;
  private readonly cols: number;
  private readonly rows: number;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(cells: number) {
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

  /** Paints `name` into cell i, a locked one grey behind a padlock, `pill` (Next, Later) over it when given. */
  paint(i: number, name: string, state: ArchState, pill: ArchPill | null = null): void {
    const c = this.ctx;
    c.save();
    c.translate((i % this.cols) * CELL.w, Math.floor(i / this.cols) * CELL.h);
    c.clearRect(0, 0, CELL.w, CELL.h);
    letters(c, name, state, this.narrow, pill);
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
function fitName(c: CanvasRenderingContext2D, text: string, width: number, big: number): Fit {
  const wide = (s: number, t: string): number => {
    c.font = `900 ${s}px ${UI_FONT}`;
    return c.measureText(t).width + s * 0.36;
  };
  for (let s = big; s >= big * 0.7; s -= 4) if (wide(s, text) <= width) return { text: [text], size: s };
  const words = text.split(/\s+/).filter(Boolean);
  for (let s = Math.round(big * 0.7); s >= big * 0.32; s -= 4) {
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

/** Where a name's lines go in its cell (px): font size, the top line's middle, line step and the top line's arc radius; `widths` measured at `size`. */
export interface NameLayout {
  readonly size: number;
  readonly top: number;
  readonly line: number;
  readonly r0: number;
}

/**
 * Lays out lines of `widths` (px at `size`, centred `shift` px right of the cell's middle) as low as they go with every letter
 * over the cloud bank and cups and inside the cell: more lines stand taller; smaller only when the cell's top is reached.
 */
export function nameLayout(widths: readonly number[], size: number, shift = 0, reserve = 0): NameLayout {
  const px = NAME.h / CELL.h;
  // The cell row (px) at height y (m) on the leant panel.
  const row = (y: number): number => (NAME.h / 2 - (y - NAME.y) / Math.cos(NAME.lean)) / px;
  for (let s = size; ; s -= 4) {
    const w = widths.map((x) => (x * s) / size);
    const line = s * 0.98;
    const half = s * 0.58;
    const block = (w.length - 1) * line;
    // Every line bends on one circle's arcs (centre below), the top line's sized to the widest line: they nest like the bands.
    const r0 = Math.max(Math.max(...w) * 1.15, 700 + block);
    let top = Infinity;
    w.forEach((wk, k) => {
      const r = r0 - k * line;
      for (let i = 0; i <= 32; i++) {
        const u = (i / 32 - 0.5) * wk;
        const low = k * line + r - Math.sqrt(r * r - u * u) + half;
        top = Math.min(top, CELL.h - CLEAR.pad - low, row(bankTop((u + shift) * px) + CLEAR.gap) - low);
      }
    });
    if (top - half >= CLEAR.pad + reserve || s <= 40) return { size: s, top, line, r0 };
  }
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
function letters(c: CanvasRenderingContext2D, name: string, state: ArchState, narrow: boolean, pill: ArchPill | null): void {
  const lock = state === 'locked' ? 120 : 0;
  const width = (narrow ? CELL.w * 0.62 : CELL.w - 80) - lock;
  const fit = fitName(c, name, width, 168);
  c.font = `900 ${fit.size}px ${UI_FONT}`;
  const { size, top, line, r0 } = nameLayout(fit.text.map((t) => c.measureText(t).width), fit.size, lock / 2, pill ? PILL.h + PILL.gap : 0);
  c.font = `900 ${size}px ${UI_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const x = CELL.w / 2 + lock / 2;
  const block = (fit.text.length - 1) * line;
  const outline = size * 0.16;
  const grad = c.createLinearGradient(0, top - size / 2, 0, top + block + size / 2);
  grad.addColorStop(0, FACE[state][0]);
  grad.addColorStop(1, FACE[state][1]);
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
  if (pill) badge(c, pill, x, Math.max(CLEAR.pad + PILL.h / 2, top - size * 0.58 - PILL.gap - PILL.h / 2));
}

/** A rounded pill with `text` centred on (x, y): orange for the path's Next course, pale for a later one. */
function badge(c: CanvasRenderingContext2D, { text, next }: ArchPill, x: number, y: number): void {
  c.font = `900 ${PILL.size}px ${UI_FONT}`;
  const w = c.measureText(text).width + PILL.h * 0.9;
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(x - w / 2 - 6, y - PILL.h / 2 - 6, w + 12, PILL.h + 12, PILL.h / 2 + 6);
  c.fill();
  c.fillStyle = next ? '#ff8a1e' : '#dfe7f1';
  c.beginPath();
  c.roundRect(x - w / 2, y - PILL.h / 2, w, PILL.h, PILL.h / 2);
  c.fill();
  c.fillStyle = next ? '#ffffff' : INK;
  c.fillText(text, x, y + 2);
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
