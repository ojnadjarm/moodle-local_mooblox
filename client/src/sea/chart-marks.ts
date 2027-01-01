import { font, INK, roundRect } from './chart-ink';
import type { Pt } from './chart-plan';
import { drawIcon } from './sea-icons';

/** Where a drawn port's parts landed: the anchor badge (route end), and its lighthouse or the two towers of its wall. */
export interface DrawnPort {
  readonly badge: Pt;
  readonly badgeR: number;
  readonly lights: readonly Pt[];
  readonly size: number;
  readonly walled: boolean;
}

/** The parts of a port glyph of size `g` at rim point `p`, facing `out` with `right` to its right. */
export function portParts(p: Pt, out: Pt, right: Pt, g: number, u: number, walled = false, light?: Pt | undefined): DrawnPort {
  const at = (o: number, rt: number): Pt => ({ x: p.x + out.x * o + right.x * rt, y: p.y + out.y * o + right.y * rt });
  return { badge: at(g * 0.95, 0), badgeR: Math.max(6.5 * u, g * 0.5), lights: walled ? [at(g * 1.95, -g * 0.8), at(g * 1.95, g * 0.8)] : [light ?? at(g * 1.8, -g * 1.0)], size: g, walled };
}

/**
 * A port: quay, piers, the anchor badge (orange for next), and round it a breakwater on its left with a lighthouse, or a wall with two
 * towers and the island's guardians on them (`lit` null: nobody to wake there); a port whose `light` stands on land has neither.
 */
export function drawPort(ctx: CanvasRenderingContext2D, p: Pt, out: Pt, right: Pt, g: number, u: number, lit: boolean | null, next: boolean, walled = false, light?: Pt | undefined): void {
  const parts = portParts(p, out, right, g, u, walled, light);
  const at = (o: number, rt: number): Pt => ({ x: p.x + out.x * o + right.x * rt, y: p.y + out.y * o + right.y * rt });
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The breakwater or the wall's arms, bowing out from the beach to what stands at their end.
  if (!light) for (const [w, col] of walled ? ([[3.8, '#8d8069'], [2.4, '#e6d3b2']] as const) : ([[3.8, '#6e6d72'], [2.4, '#b8b6b0']] as const)) {
    parts.lights.forEach((h, k) => {
      const side = k ? 1 : -1;
      const s = at(-g * 0.05, side * g * (walled ? 0.95 : 0.8));
      const bend = walled ? at(g * 1.3, side * g * 1.75) : at(g * 0.9, side * g * 1.3);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(bend.x, bend.y, h.x, h.y);
      ctx.strokeStyle = col;
      ctx.lineWidth = w * u;
      ctx.stroke();
    });
  }
  // Quay and piers.
  const q = [at(-g * 0.1, -g * 0.7), at(-g * 0.1, g * 0.7), at(g * 0.32, g * 0.7), at(g * 0.32, -g * 0.7)];
  ctx.beginPath();
  q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
  ctx.closePath();
  ctx.fillStyle = '#ddd8cc';
  ctx.strokeStyle = '#8b8f99';
  ctx.lineWidth = 0.9 * u;
  ctx.fill();
  ctx.stroke();
  for (const side of [-1, 1]) {
    const a = at(g * 0.3, side * g * 0.5);
    const b = at(g * 1.35, side * g * 0.5);
    for (const [w, col] of [
      [2.6, '#4f3a26'],
      [1.4, '#b07a48'],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = col;
      ctx.lineWidth = w * u;
      ctx.stroke();
    }
  }
  for (const h of parts.lights) (walled ? tower : lighthouse)(ctx, h.x, h.y, g, u, lit as boolean);
  // Anchor badge in the slip.
  const { badge, badgeR } = parts;
  ctx.beginPath();
  ctx.arc(badge.x, badge.y, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = next ? INK.route : '#fffaf0';
  ctx.fill();
  ctx.strokeStyle = next ? '#fff' : 'rgba(43, 47, 58, 0.75)';
  ctx.lineWidth = (next ? 2 : 1.2) * u;
  ctx.stroke();
  drawIcon(ctx, 'anchor', badge.x, badge.y + badgeR * 0.04, badgeR * 1.45, next ? '#fff' : undefined);
}

/** A tower of a harbour wall standing at (x, y): a guardian on it, asleep or awake (`lit`). */
export function tower(ctx: CanvasRenderingContext2D, x: number, y: number, g: number, u: number, lit: boolean): void {
  const hgt = Math.max(9 * u, g * 1.05);
  const k = hgt / 10;
  const poly = (colour: string, at: readonly (readonly [number, number])[]): void => {
    ctx.beginPath();
    at.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * k, y - b * k) : ctx.moveTo(x + a * k, y - b * k)));
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  if (lit) {
    const top = y - hgt * 0.7;
    const glow = ctx.createRadialGradient(x, top, 0, x, top, hgt);
    glow.addColorStop(0, 'rgba(255, 206, 90, 0.9)');
    glow.addColorStop(1, 'rgba(255, 206, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - hgt, top - hgt, hgt * 2, hgt * 2);
  }
  poly('#b7a587', [[-3.3, -1], [3.3, -1], [2.8, 4], [-2.8, 4]]);
  poly('#f0e2c4', [[-3.2, 3.4], [3.2, 3.4], [3.2, 4.4], [-3.2, 4.4]]);
  poly('#6f5f8d', [[-3.2, 8], [-3.3, 12], [-0.6, 9.6]]);
  poly('#6f5f8d', [[3.2, 8], [3.3, 12], [0.6, 9.6]]);
  poly('#8d7dab', [[-3.4, 5.4], [-2.4, 4.4], [2.4, 4.4], [3.4, 5.4], [3.4, 9], [2.4, 10], [-2.4, 10], [-3.4, 9]]);
  for (const s of [-1, 1]) {
    if (!lit) {
      poly('#3b3346', [[s * 0.6, 7.3], [s * 2.6, 7.3], [s * 2.6, 6.5], [s * 0.6, 6.5]]);
      continue;
    }
    ctx.beginPath();
    ctx.arc(x + s * 1.6 * k, y - 7.2 * k, 1.25 * k, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd65a';
    ctx.fill();
  }
}

/** The ring light on its rock at (x, y): a stone tower with a teal skirt roof, the lamp in its brass ring; lit: a warm glow and rays from the lamp. */
export function lighthouse(ctx: CanvasRenderingContext2D, x: number, y: number, g: number, u: number, lit: boolean): void {
  const hgt = Math.max(9 * u, g * 1.15);
  const wb = hgt * 0.36;
  const wt = hgt * 0.24;
  const lampY = y - hgt * 1.12;
  const ring = hgt * 0.3;
  if (lit) {
    const glow = ctx.createRadialGradient(x, lampY, 0, x, lampY, hgt * 1.3);
    glow.addColorStop(0, 'rgba(255, 214, 90, 0.85)');
    glow.addColorStop(1, 'rgba(255, 214, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - hgt * 1.3, lampY - hgt * 1.3, hgt * 2.6, hgt * 2.6);
    ctx.strokeStyle = '#f7b62b';
    ctx.lineWidth = 1.3 * u;
    ctx.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * hgt * 0.42, lampY + Math.sin(a) * hgt * 0.42);
      ctx.lineTo(x + Math.cos(a) * hgt * 0.72, lampY + Math.sin(a) * hgt * 0.72);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.ellipse(x, y, wb * 1.05, wb * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8b8f99';
  ctx.fill();
  const body = (l: number, r: number, y0: number, y1: number): void => {
    const f = (yy: number) => (yy - y) / -hgt;
    const half = (yy: number) => (wb + (wt - wb) * f(yy)) / 2;
    ctx.beginPath();
    ctx.moveTo(x + l * half(y0), y0);
    ctx.lineTo(x + r * half(y0), y0);
    ctx.lineTo(x + r * half(y1), y1);
    ctx.lineTo(x + l * half(y1), y1);
    ctx.closePath();
  };
  const shape = (colour: string, pts: readonly (readonly [number, number])[]): void => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * hgt, y - py * hgt) : ctx.moveTo(x + px * hgt, y - py * hgt)));
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  shape('#c8902c', [[-0.025, 0.7], [0.025, 0.7], [0.025, 0.84], [-0.025, 0.84]]);
  body(-1, 0, y, y - hgt * 0.66);
  ctx.fillStyle = '#f3e7cc';
  ctx.fill();
  body(0, 1, y, y - hgt * 0.66);
  ctx.fillStyle = '#d8c6a2';
  ctx.fill();
  shape('#f3e7cc', [[-0.13, 0.52], [0, 0.52], [0, 0.72], [-0.22, 0.72]]);
  shape('#d8c6a2', [[0.13, 0.52], [0, 0.52], [0, 0.72], [0.22, 0.72]]);
  shape('#2fa39a', [[-0.25, 0.32], [0, 0.32], [0, 0.48], [-0.14, 0.48]]);
  shape('#1f7a78', [[0.25, 0.32], [0, 0.32], [0, 0.48], [0.14, 0.48]]);
  ctx.beginPath();
  ctx.arc(x, lampY, ring, 0, Math.PI * 2);
  ctx.strokeStyle = '#c8922f';
  ctx.lineWidth = Math.max(1.2 * u, hgt * 0.09);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, lampY, ring * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = lit ? '#ffd65a' : '#e6dfc8';
  ctx.fill();
}

/** A compass rose: a ticked ring and eight faceted points, north in red. */
export function drawRose(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, letter: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(250, 244, 228, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(43, 47, 58, 0.6)';
  ctx.lineWidth = 0.9 * u;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
  ctx.stroke();
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    const inner = k % 4 === 0 ? r * 0.7 : r * 0.78;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
    ctx.stroke();
  }
  for (const long of [false, true]) {
    for (let i = long ? 0 : 1; i < 8; i += 2) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const len = long ? r : r * 0.6;
      const wid = long ? r * 0.15 : r * 0.11;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + (side * Math.PI) / 2) * wid, Math.sin(a + (side * Math.PI) / 2) * wid);
        ctx.closePath();
        const north = i === 0;
        ctx.fillStyle = side < 0 ? (north ? INK.red : INK.ink) : north ? '#f07a6b' : '#fbf6ea';
        ctx.fill();
        ctx.strokeStyle = 'rgba(43, 47, 58, 0.8)';
        ctx.lineWidth = 0.7 * u;
        ctx.stroke();
      }
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = INK.gold;
  ctx.fill();
  ctx.font = font(letter);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK.halo;
  ctx.lineWidth = 3 * u;
  ctx.strokeText('N', 0, -r - 3 * u);
  ctx.fillStyle = INK.red;
  ctx.fillText('N', 0, -r - 3 * u);
  ctx.restore();
}

/** The title ribbon's band width and height for `text` at `size` px, and its whole box (tails included) centred at cx, top y. */
export function ribbonBox(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, size: number, maxW: number): { band: number; h: number; box: { x: number; y: number; w: number; h: number } } {
  ctx.font = font(size);
  const h = size * 1.9;
  const tail = h * 0.75;
  const band = Math.min(maxW - tail * 2, ctx.measureText(text).width + size * 2);
  return { band, h, box: { x: cx - band / 2 - tail, y, w: band + tail * 2, h: h * 1.22 } };
}

/** The title cartouche: a folded red ribbon with the course name, centred at x, top y. */
export function drawRibbon(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, size: number, maxW: number, u: number): void {
  const { band: w, h } = ribbonBox(ctx, cx, y, text, size, maxW);
  const tail = h * 0.75;
  const x = cx - w / 2;
  const drop = h * 0.22;
  for (const side of [-1, 1]) {
    const ex = side < 0 ? x : x + w;
    ctx.beginPath();
    ctx.moveTo(ex - side * tail * 0.4, y + drop);
    ctx.lineTo(ex + side * tail, y + drop);
    ctx.lineTo(ex + side * tail * 0.62, y + drop + h / 2);
    ctx.lineTo(ex + side * tail, y + drop + h);
    ctx.lineTo(ex - side * tail * 0.4, y + drop + h);
    ctx.closePath();
    ctx.fillStyle = INK.redDark;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ex, y + h);
    ctx.lineTo(ex + side * tail * 0.4, y + drop + h);
    ctx.lineTo(ex, y + drop + h);
    ctx.closePath();
    ctx.fillStyle = '#6e1810';
    ctx.fill();
  }
  ctx.save();
  ctx.shadowColor = 'rgba(80, 30, 10, 0.3)';
  ctx.shadowBlur = 5 * u;
  ctx.shadowOffsetY = 2 * u;
  roundRect(ctx, x, y, w, h, 3 * u);
  ctx.fillStyle = INK.red;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(x, y + 2 * u, w, h * 0.38);
  ctx.strokeStyle = 'rgba(255, 220, 200, 0.55)';
  ctx.lineWidth = u;
  ctx.setLineDash([3 * u, 2.5 * u]);
  ctx.strokeRect(x + 4 * u, y + 4 * u, w - 8 * u, h - 8 * u);
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(90, 20, 10, 0.45)';
  ctx.fillText(text, cx, y + h / 2 + 1.5 * u, w - size);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, cx, y + h / 2, w - size);
}

/** The player's boat in its own colours on a white halo with a blue "you" ring; `pulse` 0..1 grows the outer ring. */
export function drawBoat(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, hull: string, sail: string, u: number, pulse: number): void {
  youRing(ctx, x, y, u, pulse);
  ctx.save();
  ctx.translate(x, y);
  // Map y is world z, so a yaw (0 = +z) turns clockwise from straight down.
  ctx.rotate(-yaw);
  const L = 12 * u;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6 * u;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * L * 0.35, -L * 0.85);
    ctx.lineTo(side * L * 0.8, -L * 1.6);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, L);
  ctx.lineTo(L * 0.5, L * 0.15);
  ctx.lineTo(L * 0.42, -L * 0.75);
  ctx.lineTo(-L * 0.42, -L * 0.75);
  ctx.lineTo(-L * 0.5, L * 0.15);
  ctx.closePath();
  ctx.fillStyle = hull;
  ctx.strokeStyle = INK.ink;
  ctx.lineWidth = 1.4 * u;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, L * 0.5);
  ctx.lineTo(L * 0.8, -L * 0.2);
  ctx.lineTo(0, -L * 0.5);
  ctx.closePath();
  ctx.fillStyle = sail;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** On foot: a blue map pin with the "you" ring at its foot. */
export function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, pulse: number): void {
  youRing(ctx, x, y, u, pulse, 9);
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0, 40, 80, 0.35)';
  ctx.shadowBlur = 4 * u;
  ctx.shadowOffsetY = 1.5 * u;
  ctx.beginPath();
  ctx.arc(0, -17 * u, 9 * u, Math.PI * 0.82, Math.PI * 0.18);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fillStyle = INK.you;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5 * u;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -17 * u, 3.4 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}

function youRing(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, pulse: number, base = 17): void {
  const r = base * u;
  ctx.beginPath();
  ctx.arc(x, y, r + pulse * 12 * u, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(30, 136, 229, ${0.55 * (1 - pulse)})`;
  ctx.lineWidth = 2.5 * u;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.strokeStyle = INK.you;
  ctx.lineWidth = 2.6 * u;
  ctx.stroke();
}

/** Treasure: a red X on a paper halo. */
export function cross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.strokeStyle = 'rgba(250, 244, 228, 0.95)';
  ctx.lineWidth = 6.5 * u;
  ctx.stroke();
  ctx.strokeStyle = INK.red;
  ctx.lineWidth = 3.4 * u;
  ctx.stroke();
}

/** A not-yet-seen sight: a dashed paper bubble with a question mark. */
export function unknownSight(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, size: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(250, 244, 228, 0.92)';
  ctx.fill();
  ctx.setLineDash([2.5 * u, 2 * u]);
  ctx.strokeStyle = 'rgba(87, 92, 105, 0.8)';
  ctx.lineWidth = 1.2 * u;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = INK.inkSoft;
  ctx.font = font(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, y + 0.5 * u);
}

/** A seen sight: its icon on a paper disc. */
export function seenSight(ctx: CanvasRenderingContext2D, icon: 'sandbar' | 'wreck' | 'arch', x: number, y: number, r: number, u: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(250, 244, 228, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(43, 47, 58, 0.55)';
  ctx.lineWidth = 1.1 * u;
  ctx.stroke();
  drawIcon(ctx, icon, x, y, r * 1.6);
}
