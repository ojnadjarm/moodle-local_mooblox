import { UI_FONT } from '../ui/style';
import { drawIcon } from './sea-icons';

/** The chart's colours: HUD ink and orange, the world's palette, paper and sea. */
export const INK = {
  ink: '#2b2f3a',
  inkSoft: '#575c69',
  halo: '#faf4e4',
  paper: '#f6ead0',
  paperEdge: '#e6cf9c',
  rule: '#5a4a36',
  sea: '#b9e3e9',
  seaDeep: '#9fd2df',
  shallow: '#d3f1ea',
  next: '#c4501b',
  route: '#ef6c1f',
  you: '#1e88e5',
  red: '#e23d2b',
  redDark: '#a8281c',
  gold: '#f6c445',
} as const;

/** Text sizes (CSS px) and the chart unit for a chart of `w` × `h` CSS px; sizes keep a floor so a phone reads them. */
export interface ChartType {
  readonly unit: number;
  readonly name: number;
  readonly next: number;
  readonly title: number;
  readonly legend: number;
  readonly pip: number;
}

export function chartType(w: number, h: number): ChartType {
  const unit = Math.max(0.75, Math.min(1.9, Math.min(w, h) / 560));
  return {
    unit,
    name: Math.max(13, 15 * unit),
    next: Math.max(14, 16 * unit),
    title: Math.max(19, 21 * unit),
    legend: Math.max(12, 12.5 * unit),
    pip: Math.max(8, 8.5 * unit),
  };
}

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** Every text the chart draws: its colour, what it sits on and which size it uses. */
export const TEXT_PAIRS: readonly { readonly what: string; readonly fg: string; readonly bg: string; readonly size: Exclude<keyof ChartType, 'unit'> }[] = [
  { what: 'island name', fg: INK.ink, bg: INK.halo, size: 'name' },
  { what: 'sleeping island name', fg: INK.inkSoft, bg: INK.halo, size: 'name' },
  { what: 'next port pill', fg: '#ffffff', bg: INK.next, size: 'next' },
  { what: 'title ribbon', fg: '#ffffff', bg: INK.red, size: 'title' },
  { what: 'legend', fg: INK.ink, bg: INK.paper, size: 'legend' },
];

/** The grey a sleeping island shows in the world (island-wake: luminance × 0.8 + 0.12). */
export function asleep(hex: string): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const g = Math.round(Math.min(1, (0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!) * 0.8 + 0.12) * 255);
  return `#${g.toString(16).padStart(2, '0').repeat(3)}`;
}

/** Mixes two `#rrggbb` colours, `t` 0..1. */
export function mix(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  let out = '#';
  for (const i of [1, 3, 5]) out += Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0');
  return out;
}

export const font = (px: number, weight = 900): string => `${weight} ${Math.round(px)}px ${UI_FONT}`;

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
}

/** An island's label as measured: its box (px) and how to draw it. */
export interface Label {
  readonly w: number;
  readonly h: number;
  draw(x: number, y: number): void;
}

/** An island's name and chart-piece pips in chart lettering; the next port gets the HUD's orange pill (device px). */
export function islandLabel(
  ctx: CanvasRenderingContext2D,
  isl: { readonly name: string; readonly awake: boolean; readonly found: number; readonly total: number },
  next: boolean,
  t: ChartType,
  dpr: number,
): Label {
  const u = t.unit * dpr;
  const size = (next ? t.next : t.name) * dpr;
  ctx.font = font(size);
  const tw = ctx.measureText(isl.name).width;
  const n = Math.min(isl.total, 8);
  const pip = t.pip * dpr;
  const pipsW = n ? n * pip * 1.45 + pip * 0.5 : 0;
  const pipsH = n ? pip * 1.7 : 0;
  if (next) {
    const icon = size * 1.15;
    const padX = 10 * u;
    const w = Math.max(tw + icon + 4 * u, pipsW) + padX * 2;
    const h = size * 1.6 + (n ? pipsH - 2 * u : 0) + 4 * u;
    return {
      w,
      h,
      draw(x, y) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 40, 80, 0.3)';
        ctx.shadowBlur = 6 * u;
        ctx.shadowOffsetY = 2 * u;
        roundRect(ctx, x, y, w, h, Math.min(h / 2, size));
        ctx.fillStyle = INK.next;
        ctx.fill();
        ctx.restore();
        roundRect(ctx, x, y, w, h, Math.min(h / 2, size));
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.5 * u;
        ctx.stroke();
        const lineY = y + 2 * u + size * 0.8;
        const left = x + w / 2 - (tw + icon + 4 * u) / 2;
        drawIcon(ctx, 'pennant', left + icon / 2, lineY, icon, '#fff');
        ctx.font = font(size);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0, 30, 60, 0.35)';
        ctx.fillText(isl.name, left + icon + 4 * u, lineY + 1.2 * u);
        ctx.fillStyle = '#fff';
        ctx.fillText(isl.name, left + icon + 4 * u, lineY);
        if (n) pips(ctx, x + w / 2, y + h - pipsH / 2 - 3 * u, n, isl.found, pip, true);
      },
    };
  }
  const halo = 4 * u;
  const w = Math.max(tw, pipsW) + halo * 2;
  const h = size * 1.25 + pipsH + halo;
  return {
    w,
    h,
    draw(x, y) {
      const cx = x + w / 2;
      const ty = y + halo / 2 + size * 0.62;
      ctx.font = font(size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK.halo;
      ctx.lineWidth = halo * 1.4;
      ctx.globalAlpha = 0.94;
      ctx.strokeText(isl.name, cx, ty);
      ctx.globalAlpha = 1;
      ctx.fillStyle = isl.awake ? INK.ink : INK.inkSoft;
      ctx.fillText(isl.name, cx, ty);
      if (n) {
        const py = y + h - pipsH / 2 - halo / 2;
        roundRect(ctx, cx - pipsW / 2, py - pipsH / 2, pipsW, pipsH, pipsH / 2);
        ctx.fillStyle = 'rgba(250, 244, 228, 0.9)';
        ctx.fill();
        pips(ctx, cx, py, n, isl.found, pip, false);
      }
    },
  };
}

/** A row of `n` chart-piece diamonds centred at (x, y), the first `found` filled. */
function pips(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, found: number, size: number, onOrange: boolean): void {
  const step = size * 1.45;
  const x0 = x - ((n - 1) * step) / 2;
  for (let k = 0; k < n; k++) {
    const px = x0 + k * step;
    const r = size / 2;
    ctx.beginPath();
    ctx.moveTo(px, y - r);
    ctx.lineTo(px + r * 0.8, y);
    ctx.lineTo(px, y + r);
    ctx.lineTo(px - r * 0.8, y);
    ctx.closePath();
    const got = k < found;
    ctx.fillStyle = got ? INK.gold : onOrange ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.6)';
    ctx.fill();
    ctx.strokeStyle = onOrange ? '#fff' : got ? '#9a6b1f' : 'rgba(87, 92, 105, 0.75)';
    ctx.lineWidth = Math.max(1, size * 0.14);
    ctx.stroke();
    if (got) {
      ctx.beginPath();
      ctx.moveTo(px, y - r);
      ctx.lineTo(px + r * 0.8, y);
      ctx.lineTo(px, y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();
    }
  }
}
