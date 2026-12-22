import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import type { Activity } from '../../domain/types';
import { Palette, PurposeColor } from '../palette';
import { PropColour } from './prop-shapes';
import type { FrameBudget } from '../../perf/frame-budget';
import type { SignPainter } from './prop';

/** Width over height of every name sign. */
export const SIGN_ASPECT = 3;

const H = 192;
const W = H * SIGN_ASPECT;
const PAD = 18;
/** Pixels across a plugin's coin. */
const COIN = 256;
const FONT = '"Nunito", "Fredoka", "Trebuchet MS", system-ui, sans-serif';

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

interface Sign {
  readonly a: Activity;
  readonly texture: CanvasTexture;
  painted: boolean;
  queued: boolean;
  /** Bumped on every release: an icon that loads after one is not drawn. */
  gen: number;
}

/** Paints name signs (icon tile + activity name) on 2D canvases; `lazy` signs hold pixels only while wanted (painted in budget slices). */
export class CanvasSignPainter implements SignPainter {
  private readonly signs = new Map<Texture, Sign>();
  private readonly queue: Sign[] = [];
  private readonly icons = new Map<string, Promise<HTMLCanvasElement>>();
  private readonly coins = new Map<string, Texture>();

  constructor(
    private readonly changed: () => void,
    private readonly lazy = false,
  ) {}

  paint(a: Activity): Texture {
    const canvas = document.createElement('canvas');
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    const sign: Sign = { a, texture, painted: false, queued: false, gen: 0 };
    this.signs.set(texture, sign);
    blank(canvas);
    if (!this.lazy) this.draw(sign);
    return texture;
  }

  coin(a: Activity, colour: number): Texture {
    const key = `${a.iconUrl}|${colour}`;
    const known = this.coins.get(key);
    if (known) return known;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = COIN;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    this.coins.set(key, texture);
    const draw = (icon: HTMLCanvasElement | null): void => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = css(colour);
      ctx.fillRect(0, 0, COIN, COIN);
      // The shape twice, dark then white: it stands off the coin.
      for (const [d, dark] of [[COIN * 0.02, true], [0, false]] as const) {
        ctx.globalAlpha = dark ? 0.3 : 1;
        if (icon) ctx.drawImage(dark ? tinted(icon, '#000000') : icon, (COIN - icon.width) / 2 + d, (COIN - icon.height) / 2 + d);
        else starPath(ctx, COIN / 2 + d, COIN / 2 + d, COIN * 0.28, dark ? '#000000' : '#ffffff');
      }
      ctx.globalAlpha = 1;
      texture.needsUpdate = true;
      this.changed();
    };
    draw(null);
    if (a.iconUrl) this.icon(a.iconUrl, COIN * 0.6).then(draw, () => undefined);
    return texture;
  }

  want(texture: Texture): void {
    const sign = this.signs.get(texture);
    if (!sign || sign.painted || sign.queued) return;
    sign.queued = true;
    this.queue.push(sign);
  }

  release(texture: Texture): void {
    const sign = this.signs.get(texture);
    if (!this.lazy || !sign) return;
    sign.queued = false;
    if (!sign.painted) return;
    sign.painted = false;
    sign.gen++;
    blank(sign.texture.image as HTMLCanvasElement);
    sign.texture.dispose();
  }

  forget(texture: Texture): void {
    const sign = this.signs.get(texture);
    if (!sign) return;
    sign.queued = false;
    sign.gen++;
    this.signs.delete(texture);
    texture.dispose();
  }

  /** Signs wanted and not painted yet. */
  get pending(): number {
    return this.queue.filter((s) => s.queued).length;
  }

  /** Paints wanted signs while the budget lasts; true when one was painted. */
  step(budget: FrameBudget): boolean {
    let any = false;
    budget.run(() => {
      let sign = this.queue.shift();
      while (sign && !sign.queued) sign = this.queue.shift();
      if (sign) {
        sign.queued = false;
        this.draw(sign);
        any = true;
      }
      return this.queue.length === 0;
    });
    return any;
  }

  private draw(sign: Sign): void {
    const { a, texture } = sign;
    const canvas = texture.image as HTMLCanvasElement;
    // A board drawn while blank was uploaded at 1 x 1: free it so the full size is allocated.
    texture.dispose();
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const tile = H - PAD * 2;
    const color = css(PurposeColor[a.purpose] ?? Palette.pink);
    ctx.fillStyle = css(Palette.white);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = color;
    roundRect(ctx, PAD, PAD, tile, tile, 26);
    ctx.fill();
    ctx.fillStyle = css(Palette.ink);
    text(ctx, a.name, PAD * 2 + tile, W - PAD * 2 - tile, H);
    texture.needsUpdate = true;
    sign.painted = true;
    if (a.iconUrl) {
      const inset = tile * 0.2;
      const gen = sign.gen;
      this.icon(a.iconUrl, tile - inset * 2).then(
        (icon) => {
          if (sign.gen !== gen || !sign.painted) return;
          ctx.drawImage(icon, PAD + inset, PAD + inset);
          texture.needsUpdate = true;
          this.changed();
        },
        () => undefined,
      );
    }
  }

  /** The white icon for `url`, loaded once per size and sign painter. */
  private icon(url: string, size: number): Promise<HTMLCanvasElement> {
    const key = `${url}|${size}`;
    let icon = this.icons.get(key);
    if (!icon) {
      icon = new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(whiteIcon(img, size));
        img.onerror = reject;
        img.src = url;
      });
      this.icons.set(key, icon);
    }
    return icon;
  }
}

/** A 1 x 1 white board: an unpainted sign holds no pixels. */
function blank(canvas: HTMLCanvasElement): void {
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = css(Palette.white);
  ctx.fillRect(0, 0, 1, 1);
}

/** An icon that fills more of its square than this, or with more of its pixels off its mean colour, is a picture and not a shape. */
const PICTURE = { filled: 0.8, mixed: 0.2 } as const;

/** The icon's shape filled white, so it reads on any tile colour; a picture keeps its colours, on a cream disc. */
function whiteIcon(img: HTMLImageElement, size: number): HTMLCanvasElement {
  size = Math.round(size);
  const draw = (share: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    // Cached for every sign: a CPU canvas keeps its pixels when the GPU process resets.
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    if (share < 1) {
      ctx.fillStyle = css(PropColour.page);
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // An svg without a size of its own reports 0 x 0 in some browsers.
    const [w, h] = [img.naturalWidth || 1, img.naturalHeight || 1];
    const k = (size * share) / Math.max(w, h);
    ctx.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
    return [c, ctx];
  };
  const [icon, ctx] = draw(1);
  return isPicture(ctx.getImageData(0, 0, size, size).data) ? draw(0.68)[0] : tinted(icon, '#ffffff');
}

/** Whether rgba pixels are a picture: nearly all filled, or of several colours. */
export function isPicture(data: ArrayLike<number>): boolean {
  const solid: number[] = [];
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 200) continue;
    solid.push(i);
    for (const k of [0, 1, 2]) mean[k]! += data[i + k]!;
  }
  const mixed = solid.filter((i) => [0, 1, 2].some((k) => Math.abs(data[i + k]! - mean[k]! / solid.length) > 50)).length;
  return solid.length > (PICTURE.filled * data.length) / 4 || mixed > PICTURE.mixed * solid.length;
}

/** The same shape in one colour. */
function tinted(icon: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = icon.width;
  c.height = icon.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(icon, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** A star, for a plugin that ships no icon. */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1));
  }
  ctx.fill();
}

/** Up to two lines of bold text, shrunk then cut with an ellipsis to fit. */
function text(ctx: CanvasRenderingContext2D, value: string, x: number, width: number, height: number): void {
  let size = 64;
  let lines: string[] = [];
  for (; ; size -= 6) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = wrap(ctx, value, width);
    if (lines.length <= 2 || size <= 40) {
      break;
    }
  }
  const cut = lines.length > 2;
  lines = lines.slice(0, 2);
  const last = lines.length - 1;
  if (cut) {
    lines[last] += '…';
  }
  while (ctx.measureText(lines[last]!).width > width && lines[last]!.length > 1) {
    lines[last] = `${lines[last]!.slice(0, -2)}…`;
  }
  ctx.textBaseline = 'middle';
  const lineH = size * 1.1;
  const top = height / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, i) => ctx.fillText(line, x, top + i * lineH));
}

function wrap(ctx: CanvasRenderingContext2D, value: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
