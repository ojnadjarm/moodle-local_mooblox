import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, PlaneGeometry, SRGBColorSpace, type IUniform } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { litCloud, type Puff } from '../sea/weather-art';
import { UI_FONT } from '../ui/style';
import { THEMES, type ThemeId } from '../world/landmarks/themes';
import { CAMPUS } from '../world/look';
import { SKY_GLSL, SKY_UNIFORMS } from '../world/sky';
import { trophyModel } from '../world/trophy-cup';
import { ARCH, INNER_R } from './rainbow-arch-plan';

/** The look of a course's rainbow arch: bands, the cloud bank on its crest, gold cups, the name standing over the clouds. */

/** Band colours, outside in (the sea squall's rainbow). */
export const BANDS = [0xff4b4b, 0xff9a3c, 0xffe14d, 0x5fd35f, 0x4ba3ff, 0xa774f0] as const;
/** Arc segments over the half circle: low-poly, still round at a glance. */
const SEGMENTS = 22;
/** Height of the crest over the water (m), and the cloud bank's floor and top round it. */
export const CREST = ARCH.r - ARCH.sink;
const CLOUD = { base: CREST - 3.0, top: CREST + 5.0 } as const;
/** The name panel (m): width, height (the 4:1 cell), its middle over the water, how far it leans back to a viewer below. */
export const NAME = { w: 36, h: 9, y: CREST + 6.0, z: 4.2, lean: 0.12 } as const;
/** Gold cups of a finished course, sitting in the cloud either side of the name. */
export const CUPS = 2;
const CUP = { scale: 4.8, x: 7.2, y: CREST - 0.6, z: 2.6 } as const;
/** Pixels of one name cell (4:1, as the panel). */
const CELL = { w: 1024, h: 256 } as const;

const THEME_ORDER: readonly ThemeId[] = ['library', 'science', 'sports', 'arts', 'harbour'];
/** The colour of the course at site-order position i (the pad colours, in the same order). */
export const courseColour = (i: number): number => THEMES[THEME_ORDER[i % THEME_ORDER.length]!].accent;

/** What a name shows: open (white letters, the course colour round them), finished (gold) or locked by a path (grey, padlock). */
export type ArchState = 'open' | 'locked' | 'done';

/** Tags every vertex of `g` with `part` (0 band, 1 cup), keeping only position, normal and colour. */
function tag(g: BufferGeometry, part: number): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const key of Object.keys(flat.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') flat.deleteAttribute(key);
  flat.setAttribute('part', new BufferAttribute(new Float32Array(flat.getAttribute('position').count).fill(part), 1));
  return flat;
}

/**
 * The arch facing +z, its feet in the water: six flat bands round a half circle centred `ARCH.sink` m under the water line
 * (y 0), with the red rim outside and the violet rim inside; plus two gold cups on the crest (`part` 1, shown when finished).
 */
export function archGeometry(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const h = ARCH.depth / 2;
  const cy = -ARCH.sink;
  const at = (r: number, a: number, z: number): [number, number, number] => [Math.cos(a) * r, cy + Math.sin(a) * r, z];
  const quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], colour: Color): void => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) col.push(colour.r, colour.g, colour.b);
  };
  const c = new Color();
  for (let j = 0; j < SEGMENTS; j++) {
    const a0 = (j / SEGMENTS) * Math.PI;
    const a1 = ((j + 1) / SEGMENTS) * Math.PI;
    BANDS.forEach((hex, k) => {
      c.setHex(hex);
      const ro = ARCH.r - k * ARCH.band;
      const ri = ro - ARCH.band;
      quad(at(ro, a0, h), at(ro, a1, h), at(ri, a1, h), at(ri, a0, h), c);
      quad(at(ri, a0, -h), at(ri, a1, -h), at(ro, a1, -h), at(ro, a0, -h), c);
    });
    quad(at(ARCH.r, a0, h), at(ARCH.r, a0, -h), at(ARCH.r, a1, -h), at(ARCH.r, a1, h), c.setHex(BANDS[0]));
    quad(at(INNER_R, a0, -h), at(INNER_R, a0, h), at(INNER_R, a1, h), at(INNER_R, a1, -h), c.setHex(BANDS[BANDS.length - 1]!));
  }
  const bands = new BufferGeometry();
  bands.setAttribute('position', new Float32BufferAttribute(pos, 3));
  bands.setAttribute('color', new Float32BufferAttribute(col, 3));
  bands.computeVertexNormals();
  const cups = [-1, 1].flatMap((side) => trophyModel('gold').parts.map((g) => g.clone().scale(CUP.scale, CUP.scale, CUP.scale).translate(side * CUP.x, CUP.y, CUP.z)));
  const parts = [tag(bands, 0), ...cups.map((g) => tag(g, 1))];
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** The cloud bank resting on the crest, about 24 m wide, wrapping the arch's thickness; lit once like the weather clouds. */
export function cloudBankGeometry(): BufferGeometry {
  const puffs: Puff[] = [
    [0, CREST + 1.5, 0, 4.4, 1.25, 0.74, 0.9],
    [-5.3, CREST + 0.5, 0.4, 3.5, 1.2, 0.72, 0.95],
    [5.2, CREST + 0.6, -0.3, 3.6, 1.2, 0.72, 0.95],
    [-9.2, CREST - 1.1, 0.1, 2.6, 1.25, 0.7, 0.95],
    [9.3, CREST - 1.0, 0.2, 2.7, 1.25, 0.7, 0.95],
    [2.1, CREST + 3.0, -0.7, 2.8, 1.15, 0.78, 0.9],
    [-2.6, CREST + 2.6, 0.9, 2.6, 1.15, 0.78, 0.9],
  ];
  const low = new Color(CAMPUS.sky.cloudShade).lerp(new Color(CAMPUS.sky.cloudLit), 0.75).getHex();
  return litCloud(puffs, { base: CLOUD.base, top: CLOUD.top, low, high: CAMPUS.sky.cloudLit });
}

/** The name panel over the clouds and stood in front of them (a second line never hides behind one), facing +z, leant to a viewer below. */
export function nameGeometry(): BufferGeometry {
  return new PlaneGeometry(NAME.w, NAME.h).rotateX(NAME.lean).translate(0, NAME.y, NAME.z);
}

/** Tints an instanced material towards the sky behind it by distance, up to `most` (horizon things stand past the clear bubble, unfogged). */
export function skyTint(shader: { uniforms: Record<string, IUniform>; vertexShader: string; fragmentShader: string }, most: number): void {
  Object.assign(shader.uniforms, SKY_UNIFORMS);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${SKY_GLSL}`)
    .replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
vec3 toSpot = vSpot - cameraPosition;
float horizon = smoothstep(40.0, 420.0, length(toSpot.xz)) * ${most.toFixed(2)};
gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, horizon);`,
    );
}

/** Letter colours per state: fill top and bottom, the ring round the letters (the course colour when open) and the ink outline. */
const INK = '#26305a';
const LOOKS = {
  open: { top: '#ffffff', bottom: '#fff1d6' },
  done: { top: '#fff6b0', bottom: '#ffc21a', ring: '#e08a00' },
  locked: { top: '#eef0f3', bottom: '#c9ced6', ring: '#8a93a3' },
} as const;

/** The names: one 4:1 cell per standing arch on one canvas, big chunky letters with a coloured ring and an ink outline. */
export class NameAtlas {
  readonly texture: CanvasTexture;
  readonly cells: number;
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

  /** Paints `name` into cell i: open letters ringed in `colour`, finished gold, locked grey behind a padlock. */
  paint(i: number, name: string, state: ArchState, colour: number): void {
    const c = this.ctx;
    c.save();
    c.translate((i % this.cols) * CELL.w, Math.floor(i / this.cols) * CELL.h);
    c.clearRect(0, 0, CELL.w, CELL.h);
    const look = LOOKS[state];
    const ring = 'ring' in look ? look.ring : `#${new Color(colour).getHexString()}`;
    const lock = state === 'locked' ? 120 : 0;
    const fit = fitName(c, name, CELL.w - 72 - lock);
    c.font = `900 ${fit.size}px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const line = fit.size * 1.02;
    const x = CELL.w / 2 + lock / 2;
    const ys = fit.text.map((_, k) => CELL.h / 2 + (k - (fit.text.length - 1) / 2) * line);
    const fill = c.createLinearGradient(0, ys[0]! - fit.size / 2, 0, ys[ys.length - 1]! + fit.size / 2);
    fill.addColorStop(0, look.top);
    fill.addColorStop(1, look.bottom);
    // A drop of ink under the letters, the ink outline, the coloured ring, then the letters.
    const outline = fit.size * 0.36;
    const drop = fit.size * 0.08;
    fit.text.forEach((t, k) => {
      c.strokeStyle = INK;
      c.lineWidth = outline;
      c.strokeText(t, x, ys[k]! + drop);
      c.strokeText(t, x, ys[k]!);
      c.strokeStyle = ring;
      c.lineWidth = outline * 0.55;
      c.strokeText(t, x, ys[k]!);
      c.fillStyle = fill;
      c.fillText(t, x, ys[k]!);
    });
    if (lock) padlock(c, x - c.measureText(fit.text[0]!).width / 2 - outline / 2 - 64, CELL.h / 2, 46);
    c.restore();
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** One line as big as fits `width` (down to 70 % of the biggest), else two smaller lines, an ellipsis as the last resort. */
function fitName(c: CanvasRenderingContext2D, text: string, width: number): { text: string[]; size: number } {
  const wide = (s: number, t: string): number => {
    c.font = `900 ${s}px ${UI_FONT}`;
    return c.measureText(t).width + s * 0.36;
  };
  for (let s = 150; s >= 106; s -= 4) if (wide(s, text) <= width) return { text: [text], size: s };
  const words = text.split(/\s+/).filter(Boolean);
  for (let s = 104; s >= 64; s -= 4) {
    for (let k = words.length - 1; k > 0; k--) {
      const a = words.slice(0, k).join(' ');
      const b = words.slice(k).join(' ');
      if (wide(s, a) <= width && wide(s, b) <= width) return { text: [a, b], size: s };
    }
  }
  let cut = text;
  while (cut.length > 1 && wide(64, `${cut}…`) > width) cut = cut.slice(0, -1);
  return { text: [`${cut}…`], size: 64 };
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
