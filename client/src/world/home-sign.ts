import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UI_FONT } from '../ui/style';
import type { HomeFixture, HomeFixtures } from './dressing';
import { ARCH } from './home-plan';
import { HUT_NAME, KIOSK_NAME } from './home-shops';

/** What the course main island's signs say: the course's name over the gateway, the two shops' names. */
export interface HomeSignText {
  readonly name: string;
  readonly yard: string;
  readonly tailor: string;
}

const W = 1024;
const H = 640;
/** Canvas cells [x, y, w, h]: the gateway's name (its board's shape), the hut's and the kiosk's cards. */
const CELLS = { name: [0, 0, 1024, 368], yard: [0, 384, 512, 226], tailor: [512, 384, 512, 146] } as const;
const NAVY = '#24477a';
const CREAM = '#fff4e0';
const GOLD = '#ffc21a';
const TEAL = '#2fa39a';
const PURPLE = '#8e5ad8';
/** Font sizes (px) the name is tried at, biggest first; at the smallest it takes as many lines as it needs. */
const NAME_SIZES = { big: 124, small: 26, lines: 3 } as const;

/** Lines of `text` no wider than `width` at the context's font; a word wider than a line is broken between letters. */
export function wrapLines(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (c.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    let rest = word;
    while (c.measureText(rest).width > width && rest.length > 1) {
      let k = rest.length - 1;
      while (k > 1 && c.measureText(rest.slice(0, k)).width > width) k--;
      lines.push(rest.slice(0, k));
      rest = rest.slice(k);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/** The biggest size the whole of `text` fits `width` x `height` at: up to three lines, shrinking; never cut. */
export function fitHomeName(c: CanvasRenderingContext2D, text: string, width: number, height: number): { lines: string[]; size: number } {
  for (let size = NAME_SIZES.big; ; size -= 4) {
    c.font = `900 ${size}px ${UI_FONT}`;
    const lines = wrapLines(c, text, width);
    const tall = lines.length * size * 1.08;
    if ((lines.length <= NAME_SIZES.lines && tall <= height) || size <= NAME_SIZES.small) return { lines, size };
  }
}

/** The course main island's signs: one canvas, one merged quad mesh on the gateway's two faces and the shops' fronts. */
export class HomeSigns {
  readonly mesh: Mesh;
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;

  constructor(fixtures: HomeFixtures, ground: (f: HomeFixture) => number, text: HomeSignText) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paint(canvas.getContext('2d')!, text);
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    const { board } = ARCH;
    const on = (g: BufferGeometry, f: HomeFixture): BufferGeometry => g.rotateY(f.yaw).translate(f.x, ground(f), f.z);
    const quads = [
      on(quad(board.w - 0.1, board.h - 0.1, CELLS.name).translate(0, board.y, 0.16), fixtures.arch),
      on(quad(board.w - 0.1, board.h - 0.1, CELLS.name).rotateY(Math.PI).translate(0, board.y, -0.16), fixtures.arch),
      on(quad(HUT_NAME.w, HUT_NAME.h, CELLS.yard).translate(0, HUT_NAME.y, HUT_NAME.z), fixtures.yard),
      on(quad(KIOSK_NAME.w, KIOSK_NAME.h, CELLS.tailor).translate(0, KIOSK_NAME.y, KIOSK_NAME.z), fixtures.tailor),
    ];
    this.mesh = new Mesh(mergeGeometries(quads, false)!, this.material);
    this.mesh.name = 'home-signs';
    for (const g of quads) g.dispose();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

/** A `w` x `h` quad facing +z centred on y 0 (its centre at the given height after translation) showing canvas cell `cell`. */
function quad(w: number, h: number, cell: readonly [number, number, number, number]): BufferGeometry {
  const [x, y, cw, ch] = cell;
  const u0 = x / W;
  const u1 = (x + cw) / W;
  const v0 = 1 - (y + ch) / H;
  const v1 = 1 - y / H;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]), 2));
  return g;
}

function paint(c: CanvasRenderingContext2D, text: HomeSignText): void {
  // The gateway's board: deep blue in a gold line, the name in cream over a soft shadow, a star either side.
  const [nx, ny, nw, nh] = CELLS.name;
  c.fillStyle = NAVY;
  c.fillRect(nx, ny, nw, nh);
  c.strokeStyle = GOLD;
  c.lineWidth = 8;
  c.beginPath();
  c.roundRect(nx + 18, ny + 18, nw - 36, nh - 36, 26);
  c.stroke();
  for (const sx of [nx + 58, nx + nw - 58]) star(c, sx, ny + nh / 2, 22, GOLD);
  const fit = fitHomeName(c, text.name, nw - 170, nh - 70);
  c.font = `900 ${fit.size}px ${UI_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const step = fit.size * 1.08;
  const top = ny + nh / 2 - ((fit.lines.length - 1) * step) / 2;
  fit.lines.forEach((line, k) => {
    c.fillStyle = 'rgba(10, 20, 50, 0.55)';
    c.fillText(line, nx + nw / 2 + 4, top + k * step + 5);
    c.fillStyle = CREAM;
    c.fillText(line, nx + nw / 2, top + k * step);
  });
  card(c, CELLS.yard, text.yard, TEAL);
  card(c, CELLS.tailor, text.tailor, PURPLE);
}

/** A shop's name card: cream board, its trade colour round the edge, the name in ink as big as it fits. */
function card(c: CanvasRenderingContext2D, cell: readonly [number, number, number, number], name: string, edge: string): void {
  const [x, y, w, h] = cell;
  c.fillStyle = edge;
  c.beginPath();
  c.roundRect(x + 4, y + 4, w - 8, h - 8, 22);
  c.fill();
  c.fillStyle = CREAM;
  c.beginPath();
  c.roundRect(x + 16, y + 16, w - 32, h - 32, 14);
  c.fill();
  const fit = fitHomeName(c, name, w - 60, h - 40);
  c.font = `900 ${fit.size}px ${UI_FONT}`;
  c.fillStyle = '#2b2f3a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const step = fit.size * 1.08;
  const top = y + h / 2 - ((fit.lines.length - 1) * step) / 2;
  fit.lines.forEach((line, k) => c.fillText(line, x + w / 2, top + k * step + 2));
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}
