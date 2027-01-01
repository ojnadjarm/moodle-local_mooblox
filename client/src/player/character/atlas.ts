import { DEFAULT_BOAT, FLAG_COLOURS, FLAG_H, FLAG_W } from '../../sea/boat-look';
import { OPTIONS } from './catalog';

/** Width and height of the shared face atlas, in pixels. */
export const ATLAS_W = 1024;
export const ATLAS_H = 512;

/** Pixel rectangle of a tile: x, y (top-left origin), width, height. */
export type TileRect = readonly [number, number, number, number];

/** Clear pixels between tiles, so that a small picture shows nothing of its neighbour. */
const GAP = 4;

/** The tile of the child's own drawing: `DOT` pixels for each of the flag's. */
const DOT = 6;
const DRAWING_W = FLAG_W * DOT;
const DRAWING_H = FLAG_H * DOT;
const NUMBERS = OPTIONS.print.filter((p) => /^n\d/.test(p));

/** Tiles in rows, left to right, those of one size together. */
function layout(): Record<string, TileRect> {
  const tiles: Record<string, TileRect> = {};
  let [x, y, row] = [0, 0, 0];
  const place = (ids: readonly string[], w: number, h: number): void => {
    for (const id of ids) {
      if (x + w > ATLAS_W || h > row) [x, y, row] = [0, y + row + (row && GAP), h];
      tiles[id] = [x, y, w, h];
      x += w + GAP;
    }
  };
  const named = (kind: string, shapes: readonly string[]) => shapes.filter((s) => s !== 'none').map((s) => `${kind}-${s}`);
  place(['blush', ...named('mouth', OPTIONS.mouth)], 64, 32);
  place(named('brow', OPTIONS.brows), 64, 26);
  place(['solid', 'star', ...named('eye', OPTIONS.eyes), ...named('hl', OPTIONS.eyes)], 64, 64);
  place(named('glasses', OPTIONS.glasses), 192, 72);
  place(NUMBERS, 56, 72);
  place(['drawing'], DRAWING_W, DRAWING_H);
  place(['freckles', ...named('paint', OPTIONS.paint)], 192, 80);
  return tiles;
}

/** Every tile of the atlas by id (`solid`, `star`, `blush`, `eye-<shape>`, `hl-<shape>`, `brow-*`, `mouth-*`, `glasses-*`, `freckles`, `paint-*`, `n1`.. and `drawing`). */
export const TILES: Readonly<Record<string, TileRect>> = layout();

/** UV rectangle [u0, v0, u1, v1] of a tile for a flipY texture (v up). */
export function tileUv(id: string): readonly [number, number, number, number] {
  const [x, y, w, h] = TILES[id] ?? TILES['solid']!;
  return [x / ATLAS_W, 1 - (y + h) / ATLAS_H, (x + w) / ATLAS_W, 1 - y / ATLAS_H];
}

const DARK = '#151515';
const LIP = '#6b2424';
const TONGUE = '#ee7d8a';
const FRECKLES = [[22, 34], [40, 48], [54, 30], [34, 18], [66, 50], [18, 56], [84, 36], [108, 38], [126, 50], [138, 30], [152, 48], [158, 18], [170, 34], [174, 56]] as const;

/** Paints the atlas: white masks (tinted by vertex colour) and coloured mouths. */
export function paintAtlas(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
  for (const [id, [x, y, w, h]] of Object.entries(TILES)) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    const [kind, shape = ''] = id.split(/-(.*)/s) as [string, string?];
    if (kind === 'solid') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    } else if (kind === 'star') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      star(ctx, 32, 34, 31);
      ctx.fill();
    } else if (kind === 'blush') ellipse(ctx, 32, 16, 29, 13, '#fff');
    else if (kind === 'eye') eye(ctx, shape);
    else if (kind === 'hl') highlight(ctx, shape);
    else if (kind === 'brow') brow(ctx, shape);
    else if (kind === 'mouth') mouth(ctx, shape);
    else if (kind === 'glasses') glasses(ctx, shape);
    else if (kind === 'freckles') for (const [fx, fy] of FRECKLES) ellipse(ctx, fx, fy, 4.6, 4.6, '#fff');
    else if (kind === 'paint') facePaint(ctx, shape);
    else if (NUMBERS.includes(kind)) number(ctx, kind.slice(1));
    ctx.restore();
  }
  paintDrawing(ctx, DEFAULT_BOAT.flag);
}

/** A five-pointed star as the path to fill. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A line through points with round ends, bent towards its middle ones. */
function line(ctx: CanvasRenderingContext2D, width: number, colour: string, x0: number, y0: number, xm: number, ym: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(xm, ym, x1, y1);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.strokeStyle = colour;
  ctx.stroke();
}

function eye(ctx: CanvasRenderingContext2D, shape: string): void {
  if (shape === 'dots') return ellipse(ctx, 32, 34, 15, 19, '#fff');
  if (shape === 'lash') {
    ellipse(ctx, 31, 37, 24, 24, '#fff');
    ellipse(ctx, 31, 38, 12, 13, DARK);
    line(ctx, 7, DARK, 6, 30, 26, 0, 54, 24);
    line(ctx, 6, DARK, 50, 20, 56, 19, 61, 11);
    return line(ctx, 5, DARK, 42, 14, 46, 11, 48, 5);
  }
  if (shape === 'almond' || shape === 'cat') {
    const [top, tail] = shape === 'cat' ? [-2, 14] : [10, 26];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(4, 38);
    ctx.quadraticCurveTo(28, top, 60, tail);
    ctx.quadraticCurveTo(48, 60, 28, 56);
    ctx.quadraticCurveTo(12, 54, 4, 38);
    ctx.clip();
    ellipse(ctx, 32, 32, 32, 32, '#fff');
    ellipse(ctx, 32, 36, shape === 'cat' ? 6 : 13, shape === 'cat' ? 19 : 14, DARK);
    ctx.restore();
    return line(ctx, 7, DARK, 5, 37, 28, top + 2, 59, tail);
  }
  if (shape === 'happy' || shape === 'wink') {
    ctx.beginPath();
    ctx.arc(32, 42, 18, Math.PI * 1.1, Math.PI * 1.9);
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.strokeStyle = DARK;
    ctx.stroke();
    return;
  }
  const [rx, ry, pr] = shape === 'tall' ? [19, 28, 11] : shape === 'wide' ? [28, 19, 11] : shape === 'sparkle' ? [29, 29, 13] : [26, 26, 12];
  if (shape === 'sleepy') {
    ctx.beginPath();
    ctx.rect(0, 28, 64, 36);
    ctx.clip();
  }
  ellipse(ctx, 32, 32, rx, ry, '#fff');
  ellipse(ctx, 32, 33, pr, Math.round((pr * ry) / rx), DARK);
  if (shape === 'sleepy') {
    ctx.fillStyle = DARK;
    ctx.fillRect(4, 28, 56, 6);
  }
}

function highlight(ctx: CanvasRenderingContext2D, shape: string): void {
  const dots: Record<string, [number, number, number][]> = {
    round: [[41, 22, 7]],
    tall: [[38, 16, 6]],
    wide: [[44, 25, 6]],
    sleepy: [[41, 40, 5]],
    sparkle: [[41, 21, 8], [23, 43, 4]],
    lash: [[40, 29, 7], [23, 47, 4]],
    almond: [[41, 31, 6]],
    cat: [[43, 27, 6]],
    dots: [[37, 25, 5]],
  };
  for (const [x, y, r] of dots[shape] ?? []) ellipse(ctx, x, y, r, r, '#fff');
}

function brow(ctx: CanvasRenderingContext2D, shape: string): void {
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (shape === 'arched') {
    ctx.moveTo(8, 20);
    ctx.quadraticCurveTo(30, 0, 56, 16);
    ctx.lineWidth = 7;
    ctx.stroke();
  } else if (shape === 'straight') {
    ctx.fillRect(8, 9, 48, 8);
  } else if (shape === 'bold') {
    ctx.moveTo(6, 8);
    ctx.lineTo(58, 4);
    ctx.lineTo(58, 18);
    ctx.lineTo(6, 22);
    ctx.fill();
  } else {
    ctx.moveTo(10, 16);
    ctx.quadraticCurveTo(32, 7, 54, 15);
    ctx.lineWidth = 6;
    ctx.stroke();
  }
}

function mouth(ctx: CanvasRenderingContext2D, shape: string): void {
  ctx.lineCap = 'round';
  if (shape === 'grin' || shape === 'gap' || shape === 'braces' || shape === 'fangs') {
    ctx.beginPath();
    ctx.moveTo(8, 6);
    ctx.lineTo(56, 6);
    ctx.quadraticCurveTo(54, 30, 32, 30);
    ctx.quadraticCurveTo(10, 30, 8, 6);
    ctx.fillStyle = LIP;
    ctx.fill();
    ctx.fillStyle = '#fff';
    if (shape === 'grin') ctx.fillRect(12, 6, 40, 7);
    else if (shape === 'gap') {
      ctx.fillRect(12, 6, 16, 10);
      ctx.fillRect(36, 6, 16, 10);
    } else if (shape === 'braces') {
      ctx.fillRect(11, 6, 42, 14);
      ctx.fillStyle = '#4f86b8';
      ctx.fillRect(11, 11, 42, 3);
      for (let i = 0; i < 4; i++) ctx.fillRect(14 + i * 10.4, 9, 6, 7);
    } else {
      for (const x of [14, 40]) {
        ctx.beginPath();
        ctx.moveTo(x, 6);
        ctx.lineTo(x + 10, 6);
        ctx.lineTo(x + 5, 22);
        ctx.fill();
      }
    }
  } else if (shape === 'tongue') {
    ellipse(ctx, 38, 17, 10, 13, TONGUE);
    ctx.fillStyle = LIP;
    ctx.fillRect(12, 5, 40, 7);
  } else if (shape === 'smirk') {
    line(ctx, 7, LIP, 14, 20, 40, 24, 52, 8);
  } else if (shape === 'open') {
    ellipse(ctx, 32, 16, 11, 13, LIP);
    ellipse(ctx, 32, 23, 8, 5, TONGUE);
  } else if (shape === 'flat') {
    ctx.fillStyle = LIP;
    ctx.fillRect(18, 13, 28, 6);
  } else {
    ctx.beginPath();
    ctx.arc(32, 2, 22, Math.PI * 0.2, Math.PI * 0.8);
    ctx.lineWidth = 6;
    ctx.strokeStyle = LIP;
    ctx.stroke();
  }
}

function glasses(ctx: CanvasRenderingContext2D, shape: string): void {
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  if (shape === 'sport') {
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(96, 14);
    ctx.lineTo(160, 7);
    ctx.quadraticCurveTo(182, 8, 176, 36);
    ctx.quadraticCurveTo(170, 66, 138, 65);
    ctx.quadraticCurveTo(112, 64, 96, 44);
    ctx.quadraticCurveTo(80, 64, 54, 65);
    ctx.quadraticCurveTo(22, 66, 16, 36);
    ctx.quadraticCurveTo(10, 8, 32, 7);
    ctx.closePath();
    ctx.stroke();
    ctx.fillRect(0, 24, 16, 20);
    ctx.fillRect(176, 24, 16, 20);
    return;
  }
  for (const cx of [52, 140]) {
    const out = cx < 96 ? -1 : 1;
    ctx.beginPath();
    if (shape === 'cateye') {
      ctx.moveTo(cx - out * 26, 22);
      ctx.quadraticCurveTo(cx + out * 6, 18, cx + out * 36, 7);
      ctx.quadraticCurveTo(cx + out * 34, 62, cx, 62);
      ctx.quadraticCurveTo(cx - out * 28, 60, cx - out * 26, 22);
      ctx.closePath();
    } else if (shape === 'hearts') {
      ctx.moveTo(cx, 66);
      ctx.bezierCurveTo(cx - 52, 34, cx - 26, -8, cx, 18);
      ctx.bezierCurveTo(cx + 26, -8, cx + 52, 34, cx, 66);
      ctx.closePath();
    } else if (shape === 'square') {
      ctx.roundRect(cx - 29, 9, 58, 54, 8);
    } else if (shape === 'stars') {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 15 : 33;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(cx + Math.cos(a) * r, 39 + Math.sin(a) * r);
      }
      ctx.closePath();
    } else {
      ctx.arc(cx, 36, 28, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
  ctx.fillRect(78, 31, 36, 7);
  ctx.fillRect(0, 33, 24, 6);
  ctx.fillRect(168, 33, 24, 6);
}

/** Paint over both cheeks and the nose (192 x 80); the mask leaves the eyes to be drawn on top. */
function facePaint(ctx: CanvasRenderingContext2D, shape: string): void {
  ctx.fillStyle = '#fff';
  if (shape === 'whiskers') {
    for (const s of [-1, 1]) for (const [y, to] of [[26, 16], [42, 41], [58, 66]] as const) line(ctx, 6, '#fff', 96 + s * 44, y, 96 + s * 66, (y + to) / 2 - 3, 96 + s * 90, to);
    return;
  }
  ctx.beginPath();
  if (shape === 'starry') {
    star(ctx, 162, 42, 27);
    star(ctx, 124, 62, 12);
    star(ctx, 34, 52, 14);
  } else if (shape === 'band') ctx.roundRect(4, 28, 184, 22, 5);
  else if (shape === 'mask') {
    ctx.moveTo(96, 14);
    ctx.quadraticCurveTo(140, -6, 190, 6);
    ctx.quadraticCurveTo(184, 74, 146, 74);
    ctx.quadraticCurveTo(112, 74, 96, 54);
    ctx.quadraticCurveTo(80, 74, 46, 74);
    ctx.quadraticCurveTo(8, 74, 2, 6);
    ctx.quadraticCurveTo(52, -6, 96, 14);
  } else {
    for (const s of [-1, 1]) {
      if (shape === 'bars') for (const y of [22, 44]) ctx.roundRect(96 + s * 70 - 22, y, 44, 13, 3);
      else [[34, 34], [54, 42], [74, 34]].forEach(([x, y], i) => {
        ctx.moveTo(96 + s * x! + 8, y!);
        ctx.arc(96 + s * x!, y!, i === 1 ? 8 : 6.5, 0, Math.PI * 2);
      });
    }
  }
  ctx.fill();
}

/** Strokes of the digits on a grid of 2 x 4, cut-cornered like a team shirt's. */
const DIGITS: Readonly<Record<string, readonly (readonly (readonly [number, number])[])[]>> = {
  0: [[[0, 0], [2, 0], [2, 4], [0, 4], [0, 0], [2, 0]]],
  1: [[[0.2, 0.9], [1.1, 0], [1.1, 4]], [[0.2, 4], [2, 4]]],
  2: [[[0, 1], [0, 0], [2, 0], [2, 1.7], [0, 3.1], [0, 4], [2.2, 4]]],
  3: [[[0, 0], [2, 0], [2, 4], [0, 4]], [[0.6, 2], [2, 2]]],
  4: [[[0, 0], [0, 2.4], [2.2, 2.4]], [[1.7, 0], [1.7, 4.3]]],
  5: [[[2, 0], [0, 0], [0, 1.8], [2, 1.8], [2, 4], [0, 4]]],
  6: [[[2, 0], [0, 0], [0, 4], [2, 4], [2, 1.9], [0, 1.9]]],
  7: [[[-0.1, 0], [2, 0], [0.8, 4.3]]],
  8: [[[0, 0], [2, 0], [2, 4], [0, 4], [0, 0], [2, 0]], [[0, 2], [2, 2]]],
  9: [[[2, 2.1], [0, 2.1], [0, 0], [2, 0], [2, 4], [0, 4]]],
};

function number(ctx: CanvasRenderingContext2D, digits: string): void {
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'bevel';
  const each = 56 / digits.length;
  ctx.lineWidth = digits.length > 1 ? 9 : 13;
  const pad = ctx.lineWidth / 2 + 1;
  [...digits].forEach((d, i) => {
    for (const stroke of DIGITS[d]!) {
      ctx.beginPath();
      for (const [x, y] of stroke) ctx.lineTo(i * each + pad + (x / 2) * (each - pad * 2), 8 + (y / 4) * 56);
      ctx.stroke();
    }
  });
}

/** Paints the child's flag drawing as a print; a plain ground round it is left out, so that the cloth shows there. An empty flag gives the first star. */
export function paintDrawing(ctx: CanvasRenderingContext2D, drawn: Uint8Array): void {
  const [x0, y0, w, h] = TILES['drawing']!;
  const flag = drawn.some((c) => c !== drawn[0]) ? drawn : DEFAULT_BOAT.flag;
  const ground = groundOf(flag);
  ctx.clearRect(x0, y0, w, h);
  flag.forEach((c, i) => {
    if (ground.has(i)) return;
    ctx.fillStyle = `#${FLAG_COLOURS[c]!.toString(16).padStart(6, '0')}`;
    ctx.fillRect(x0 + (i % FLAG_W) * DOT, y0 + Math.floor(i / FLAG_W) * DOT, DOT, DOT);
  });
}

/** How much of the edge one colour takes to be the ground of a drawing: a stray dot there changes nothing. */
const GROUND = 0.8;

/** The pixels of the colour that runs along the edge of a drawing; none when several colours share the edge. */
export function groundOf(flag: Uint8Array): ReadonlySet<number> {
  const onEdge = (i: number): boolean => i < FLAG_W || i >= FLAG_W * (FLAG_H - 1) || i % FLAG_W === 0 || i % FLAG_W === FLAG_W - 1;
  const edge = [...flag.keys()].filter(onEdge);
  const colour = FLAG_COLOURS.findIndex((_, c) => edge.filter((i) => flag[i] === c).length >= edge.length * GROUND);
  if (colour < 0) return new Set();
  const ground = new Set(edge.filter((i) => flag[i] === colour));
  for (const i of ground) {
    const [x, y] = [i % FLAG_W, Math.floor(i / FLAG_W)];
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      if (nx >= 0 && ny >= 0 && nx < FLAG_W && ny < FLAG_H && flag[ny * FLAG_W + nx] === colour) ground.add(ny * FLAG_W + nx);
    }
  }
  return ground;
}
