import { seededRandom } from '../world/random';
import { font, INK, roundRect, type ChartType } from './chart-ink';
import type { Box, Pt } from './chart-plan';

/** The paper both chart levels share (T2668): paper, grain, the sea wash, rhumb lines from the rose, wave marks on open water. */
export function paintSheet(ctx: CanvasRenderingContext2D, w: number, h: number, sea: Box, u: number, rose: Pt, land: (x: number, y: number) => boolean, shallows: () => void): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#f9efd8');
  g.addColorStop(1, INK.paperEdge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rand = seededRandom(11);
  ctx.fillStyle = 'rgba(110, 80, 40, 0.05)';
  for (let i = 0; i < (w * h) / 1400; i++) ctx.fillRect(rand() * w, rand() * h, (1 + rand() * 2) * u, u * 0.8);
  const wash = ctx.createLinearGradient(0, sea.y, 0, sea.y + sea.h);
  wash.addColorStop(0, INK.sea);
  wash.addColorStop(1, INK.seaDeep);
  ctx.fillStyle = wash;
  ctx.fillRect(sea.x, sea.y, sea.w, sea.h);
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(sea.w, sea.h) * 0.35, w / 2, h / 2, Math.max(sea.w, sea.h) * 0.72);
  edge.addColorStop(0, 'rgba(40, 110, 150, 0)');
  edge.addColorStop(1, 'rgba(40, 110, 150, 0.14)');
  ctx.fillStyle = edge;
  ctx.fillRect(sea.x, sea.y, sea.w, sea.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(sea.x, sea.y, sea.w, sea.h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(43, 47, 58, 0.075)';
  ctx.lineWidth = 0.9 * u;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(rose.x, rose.y);
    ctx.lineTo(rose.x + Math.cos(a) * (w + h), rose.y + Math.sin(a) * (w + h));
    ctx.stroke();
  }
  // Little wave marks on open water only.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.2 * u;
  ctx.lineCap = 'round';
  for (let i = 0; i < (sea.w * sea.h) / (20000 * u * u); i++) {
    const x = sea.x + 16 * u + rand() * (sea.w - 32 * u);
    const y = sea.y + 16 * u + rand() * (sea.h - 32 * u);
    if (land(x, y)) continue;
    ctx.beginPath();
    ctx.arc(x - 3.5 * u, y, 3.5 * u, Math.PI * 1.15, Math.PI * 1.85);
    ctx.arc(x + 3.5 * u, y, 3.5 * u, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  shallows();
  ctx.restore();
}

/** The neat line: a thin double rule with an alternating scale band and solid corners. */
export function drawNeatline(ctx: CanvasRenderingContext2D, w: number, h: number, m: number, band: number, u: number): void {
  const step = 24 * u;
  ctx.fillStyle = 'rgba(90, 74, 54, 0.3)';
  for (let x = m + band, n = 0; x < w - m - band; x += step, n++) {
    if (n % 2) continue;
    const sw = Math.min(step, w - m - band - x);
    ctx.fillRect(x, m, sw, band);
    ctx.fillRect(x, h - m - band, sw, band);
  }
  for (let y = m + band, n = 0; y < h - m - band; y += step, n++) {
    if (n % 2) continue;
    const sh = Math.min(step, h - m - band - y);
    ctx.fillRect(m, y, band, sh);
    ctx.fillRect(w - m - band, y, band, sh);
  }
  ctx.fillStyle = INK.rule;
  for (const [x, y] of [
    [m, m],
    [w - m - band, m],
    [m, h - m - band],
    [w - m - band, h - m - band],
  ] as const)
    ctx.fillRect(x, y, band, band);
  ctx.strokeStyle = INK.rule;
  ctx.lineWidth = 1.6 * u;
  ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  ctx.lineWidth = 0.9 * u;
  ctx.strokeRect(m + band, m + band, w - 2 * (m + band), h - 2 * (m + band));
}

/** The key in box `b`, one row per (label, icon), drawn with the chart's own marks. */
export function drawLegend(ctx: CanvasRenderingContext2D, b: Box, rows: readonly (readonly [string, (x: number, y: number) => void])[], t: ChartType, dpr: number): void {
  const u = t.unit * dpr;
  const lh = 21 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(60, 40, 20, 0.18)';
  ctx.shadowBlur = 6 * u;
  ctx.shadowOffsetY = 2 * u;
  roundRect(ctx, b.x, b.y, b.w, b.h, 10 * u);
  ctx.fillStyle = 'rgba(250, 244, 228, 0.95)';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, b.x, b.y, b.w, b.h, 10 * u);
  ctx.strokeStyle = 'rgba(90, 74, 54, 0.35)';
  ctx.lineWidth = u;
  ctx.stroke();
  rows.forEach(([label, icon], k) => {
    const y = b.y + 7 * u + lh * (k + 0.5);
    icon(b.x + 19 * u, y);
    ctx.font = font(t.legend * dpr, 800);
    ctx.fillStyle = INK.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, b.x + 36 * u, y);
  });
}

/** The four corners of the sea for a `bw` × `bh` box, bottom first. */
export function corners(sea: Box, bw: number, bh: number, u: number): Box[] {
  const g = 10 * u;
  return [
    { x: sea.x + g, y: sea.y + sea.h - bh - g, w: bw, h: bh },
    { x: sea.x + sea.w - bw - g, y: sea.y + sea.h - bh - g, w: bw, h: bh },
    { x: sea.x + g, y: sea.y + g, w: bw, h: bh },
    { x: sea.x + sea.w - bw - g, y: sea.y + g, w: bw, h: bh },
  ];
}
