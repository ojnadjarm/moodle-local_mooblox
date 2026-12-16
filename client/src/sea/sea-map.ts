import { injectStyle, UI_FONT } from '../ui/style';
import { seededRandom } from '../world/random';
import { chartFrame, outline, placeLabels, type Box, type ChartFrame } from './chart-plan';
import { drawIcon } from './sea-icons';

const CSS = `
.mooblox-sea-map { position: absolute; z-index: 18; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(94vw, 1180px); height: min(calc(100% - 110px), 860px); border-radius: 22px; border: 5px solid #fff;
  background: #efd9a7; box-shadow: 0 10px 34px rgba(0,40,80,.4); overflow: hidden; }
.mooblox-sea-map[hidden] { display: none; }
.mooblox-sea-map canvas { width: 100%; height: 100%; display: block; }
.mooblox-sea-map button { position: absolute; right: 10px; top: 10px; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff;
  background: #b3261e; color: #fff; font: 900 18px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.25); }
.mooblox-sea-map button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
`;

/** One island on the chart, with its port and lighthouse. */
export interface MapIsland {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly name: string;
  readonly awake: boolean;
  readonly lit: boolean;
  /** Chart pieces found and total (0 total: nothing to find). */
  readonly found: number;
  readonly total: number;
  readonly port: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly light: { readonly x: number; readonly z: number };
}

/** What the chart draws. */
export interface MapState {
  readonly title: string;
  readonly islands: readonly MapIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly afloat: boolean;
  readonly colours: { readonly hull: number; readonly sail: number };
  readonly next: number | null;
  /** The dotted way to the next port, and where the boat has sailed this visit. */
  readonly route: readonly { x: number; z: number }[] | null;
  readonly track: readonly { x: number; z: number }[];
  readonly currents: readonly (readonly { x: number; z: number }[])[];
  readonly treasures: readonly { readonly x: number; readonly z: number; readonly claimed: boolean }[];
  readonly sights: readonly { readonly x: number; readonly z: number; readonly name: string; readonly seen: boolean }[];
}

const INK = '#4a3a28';
const PAPER = '#f3e4c0';
const NEXT = '#e8661f';
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/**
 * The sea chart (M): an illustrated paper chart of the course. Rhumb lines from a compass rose, islands drawn low-poly in
 * colour once woken and in pencil before, each with its port and lighthouse; the dotted way to the next port, the track
 * sailed, currents, treasure and sights; the boat in its own colours. The paper, islands and labels are cached.
 */
export class SeaMap {
  readonly element: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private readonly paper = document.createElement('canvas');
  private paperKey = '';
  private frame: ChartFrame | null = null;
  private scale = 1;

  /** An island as drawn: centre, radius (islands are drawn larger than life so a kid can read them), port rim point and its out/right axes. */
  private shown(isl: MapIsland, f: ChartFrame): { x: number; y: number; r: number; port: { x: number; y: number }; out: { x: number; y: number }; right: { x: number; y: number } } {
    const x = f.px(isl.x);
    const y = f.py(isl.z);
    const r = Math.max(isl.radius * f.k, 34 * this.scale);
    const b = Math.atan2(isl.port.z - isl.z, isl.port.x - isl.x);
    return { x, y, r, port: { x: x + Math.cos(b) * r, y: y + Math.sin(b) * r }, out: { x: Math.sin(isl.port.yaw), y: Math.cos(isl.port.yaw) }, right: { x: Math.cos(isl.port.yaw), y: -Math.sin(isl.port.yaw) } };
  }

  constructor(
    host: HTMLElement,
    private readonly onOpen: (open: boolean) => void = () => undefined,
  ) {
    injectStyle('mooblox-sea-map-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-sea-map';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Sea chart');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Close the chart');
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle(false);
    });
    this.element.append(this.canvas, close);
    host.append(this.element);
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  toggle(open = !this.open): void {
    if (open === this.open) return;
    this.element.hidden = !open;
    this.onOpen(open);
  }

  draw(s: MapState, t: number): void {
    if (this.element.hidden) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.element.clientWidth * dpr);
    const h = Math.round(this.element.clientHeight * dpr);
    if (w < 10 || h < 10) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = this.paper.width = w;
      this.canvas.height = this.paper.height = h;
      this.paperKey = '';
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    this.scale = Math.max(0.75, Math.min(1.5, Math.min(w, h) / dpr / 560)) * dpr;
    const key = `${w}x${h}|${s.title}|${s.next}|${s.islands.map((i) => `${+i.awake}${+i.lit}${i.found}`).join(',')}`;
    if (key !== this.paperKey) {
      this.paperKey = key;
      this.drawPaper(s, w, h);
    }
    const f = this.frame!;
    ctx.drawImage(this.paper, 0, 0);
    this.drawLive(ctx, s, f, t);
  }

  private font(px: number, weight = 800): string {
    return `${weight} ${Math.round(px * this.scale)}px ${UI_FONT}`;
  }

  /** The cached layer: paper, frame, rhumb lines, rose, islands, ports, lighthouses, labels, title and legend. */
  private drawPaper(s: MapState, w: number, h: number): void {
    const ctx = this.paper.getContext('2d')!;
    const u = this.scale;
    const m = 14 * u;
    const titleH = 58 * u;
    const f = chartFrame(s.islands, w, h, { x: m + 64 * u, top: m + titleH + 60 * u, bottom: m + 70 * u });
    this.frame = f;

    // Paper with a warm vignette and fibres.
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, '#f8eacb');
    g.addColorStop(1, '#d9bb85');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rand = seededRandom(11);
    ctx.fillStyle = 'rgba(110, 80, 40, 0.07)';
    for (let i = 0; i < (w * h) / 900; i++) ctx.fillRect(rand() * w, rand() * h, (1 + rand() * 2) * u, u);

    // The sea wash inside the frame, the grid and the chart border with its scale ticks.
    const inner: Box = { x: m + 8 * u, y: m + 8 * u, w: w - 2 * (m + 8 * u), h: h - 2 * (m + 8 * u) };
    const sea = ctx.createLinearGradient(0, inner.y, 0, inner.y + inner.h);
    sea.addColorStop(0, '#b4e2e6');
    sea.addColorStop(1, '#8fcbd9');
    ctx.fillStyle = sea;
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
    ctx.fillStyle = 'rgba(110, 80, 40, 0.05)';
    for (let i = 0; i < (inner.w * inner.h) / 1400; i++) ctx.fillRect(inner.x + rand() * inner.w, inner.y + rand() * inner.h, (1 + rand() * 2) * u, u);
    // Little wave marks on open water, clear of the islands.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.4 * u;
    for (let i = 0; i < (inner.w * inner.h) / (14000 * u * u); i++) {
      const x = inner.x + 20 * u + rand() * (inner.w - 40 * u);
      const y = inner.y + 20 * u + rand() * (inner.h - 40 * u);
      if (s.islands.some((isl) => Math.hypot(f.px(isl.x) - x, f.py(isl.z) - y) < Math.max(isl.radius * f.k, 34 * u) * 1.8)) continue;
      ctx.beginPath();
      ctx.arc(x - 4 * u, y, 4 * u, Math.PI * 1.1, Math.PI * 1.9);
      ctx.arc(x + 4 * u, y, 4 * u, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(inner.x, inner.y, inner.w, inner.h);
    ctx.clip();
    const rose = { x: inner.x + 70 * u, y: inner.y + inner.h - 70 * u, r: 46 * u };
    ctx.strokeStyle = 'rgba(74, 58, 40, 0.13)';
    ctx.lineWidth = u;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(rose.x, rose.y);
      ctx.lineTo(rose.x + Math.cos(a) * (w + h), rose.y + Math.sin(a) * (w + h));
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5 * u;
    ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
    ctx.lineWidth = u;
    ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
    const tick = 22 * u;
    ctx.fillStyle = INK;
    for (let x = inner.x, n = 0; x < inner.x + inner.w; x += tick, n++) {
      if (n % 2) continue;
      const tw = Math.min(tick, inner.x + inner.w - x);
      ctx.fillRect(x, m + 2 * u, tw, 4 * u);
      ctx.fillRect(x, h - m - 6 * u, tw, 4 * u);
    }
    for (let y = inner.y, n = 0; y < inner.y + inner.h; y += tick, n++) {
      if (n % 2) continue;
      const th = Math.min(tick, inner.y + inner.h - y);
      ctx.fillRect(m + 2 * u, y, 4 * u, th);
      ctx.fillRect(w - m - 6 * u, y, 4 * u, th);
    }

    // Islands: shallows and depth line, then land (faceted colour once woken, pencil hatching before), port and light.
    s.islands.forEach((isl, i) => {
      const d = this.shown(isl, f);
      const cx = d.x;
      const cy = d.y;
      const r = d.r;
      const pts = outline(i);
      const shape = (scale: number): void => {
        ctx.beginPath();
        pts.forEach((p, k) => (k ? ctx.lineTo(cx + p.x * scale, cy + p.y * scale) : ctx.moveTo(cx + p.x * scale, cy + p.y * scale)));
        ctx.closePath();
      };
      shape(r * 1.5);
      ctx.setLineDash([3 * u, 4 * u]);
      ctx.strokeStyle = 'rgba(50, 110, 125, 0.45)';
      ctx.lineWidth = u;
      ctx.stroke();
      ctx.setLineDash([]);
      shape(r * 1.22);
      ctx.fillStyle = 'rgba(170, 226, 220, 0.85)';
      ctx.fill();
      shape(r);
      ctx.fillStyle = isl.awake ? '#f2dca0' : PAPER;
      ctx.fill();
      if (isl.awake) {
        const land = r * 0.84;
        pts.forEach((p, k) => {
          const q = pts[(k + 1) % pts.length]!;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + p.x * land, cy + p.y * land);
          ctx.lineTo(cx + q.x * land, cy + q.y * land);
          ctx.closePath();
          ctx.fillStyle = ['#7cc66b', '#6ab85a', '#8fd47c'][k % 3]!;
          ctx.fill();
        });
        const trees = seededRandom(i * 31 + 5);
        for (let n = 0; n < 5; n++) {
          const a = trees() * Math.PI * 2;
          const d = Math.sqrt(trees()) * land * 0.6;
          const tx = cx + Math.cos(a) * d;
          const ty = cy + Math.sin(a) * d;
          const ts = (4 + trees() * 3) * u;
          ctx.beginPath();
          ctx.moveTo(tx, ty - ts * 1.6);
          ctx.lineTo(tx + ts, ty + ts * 0.4);
          ctx.lineTo(tx - ts, ty + ts * 0.4);
          ctx.closePath();
          ctx.fillStyle = '#3f8f45';
          ctx.fill();
        }
        shape(r);
        ctx.strokeStyle = '#8a6a3a';
        ctx.lineWidth = 1.5 * u;
        ctx.stroke();
      } else {
        ctx.save();
        shape(r);
        ctx.clip();
        ctx.strokeStyle = 'rgba(110, 96, 74, 0.5)';
        ctx.lineWidth = u;
        for (let d = -r * 2; d < r * 2; d += 5 * u) {
          ctx.beginPath();
          ctx.moveTo(cx + d - r, cy + r);
          ctx.lineTo(cx + d + r, cy - r);
          ctx.stroke();
        }
        ctx.restore();
        shape(r);
        ctx.setLineDash([5 * u, 3 * u]);
        ctx.strokeStyle = 'rgba(90, 78, 60, 0.75)';
        ctx.lineWidth = 1.5 * u;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // The port: a quay with two finger piers, the anchor in the slip, the lighthouse on the breakwater to its left.
      const at = (o: number, rt: number) => ({ x: d.port.x + d.out.x * o + d.right.x * rt, y: d.port.y + d.out.y * o + d.right.y * rt });
      ctx.strokeStyle = '#7a5a3a';
      ctx.lineWidth = 2.6 * u;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const a = at(-2 * u, side * 6 * u);
        const b = at(13 * u, side * 6 * u);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(120, 112, 100, 0.9)';
      ctx.lineWidth = 3.2 * u;
      const bw = [at(-3 * u, -15 * u), at(10 * u, -17 * u), at(20 * u, -13 * u)];
      ctx.beginPath();
      bw.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      const icon = 20 * u;
      const anchorAt = at(7 * u, 0);
      drawIcon(ctx, 'anchor', anchorAt.x, anchorAt.y, icon * 0.75);
      const lx = bw[2]!.x;
      const ly = bw[2]!.y;
      if (isl.lit) {
        const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, icon * 1.6);
        glow.addColorStop(0, 'rgba(255, 214, 90, 0.85)');
        glow.addColorStop(1, 'rgba(255, 214, 90, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(lx - icon * 1.6, ly - icon * 1.6, icon * 3.2, icon * 3.2);
      }
      drawIcon(ctx, 'lighthouse', lx, ly - icon * 0.3, icon, isl.lit ? undefined : '#9a8c72');
    });

    // Labels: name ribbons with chart-piece pips, placed clear of each other and the islands.
    const nameSize = 15;
    const items = s.islands.map((isl) => {
      ctx.font = this.font(nameSize, 900);
      const tw = ctx.measureText(isl.name).width;
      const hasPips = isl.total > 0;
      const d = this.shown(isl, f);
      return { x: d.x, y: d.y, r: d.r * 1.25, w: tw + 22 * u, h: (hasPips ? 38 : 26) * u };
    });
    const boxes = placeLabels(items, { x: inner.x + 4 * u, y: inner.y + titleH + 4 * u, w: inner.w - 8 * u, h: inner.h - titleH - 8 * u });
    s.islands.forEach((isl, i) => {
      const b = boxes[i]!;
      const next = s.next === i;
      ctx.fillStyle = next ? NEXT : isl.awake ? '#fff8e6' : 'rgba(243, 228, 192, 0.92)';
      ctx.strokeStyle = next ? '#fff' : isl.awake ? INK : 'rgba(90, 78, 60, 0.7)';
      ctx.lineWidth = 2 * u;
      roundRect(ctx, b.x, b.y, b.w, b.h, 9 * u);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = next ? '#fff' : isl.awake ? '#2b2f3a' : '#6e6250';
      ctx.font = this.font(nameSize, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isl.name, b.x + b.w / 2, b.y + 13 * u);
      if (isl.total > 0) {
        const pip = 7 * u;
        const n = Math.min(isl.total, 8);
        const x0 = b.x + b.w / 2 - ((n - 1) * pip * 1.6) / 2;
        for (let k = 0; k < n; k++) {
          const x = x0 + k * pip * 1.6;
          const y = b.y + 28 * u;
          ctx.beginPath();
          ctx.moveTo(x, y - pip / 2);
          ctx.lineTo(x + pip / 2, y);
          ctx.lineTo(x, y + pip / 2);
          ctx.lineTo(x - pip / 2, y);
          ctx.closePath();
          if (k < isl.found) {
            ctx.fillStyle = next ? '#fff' : '#f6c445';
            ctx.fill();
          }
          ctx.strokeStyle = next ? '#fff' : '#8a6a3a';
          ctx.lineWidth = 1.2 * u;
          ctx.stroke();
        }
      }
    });

    // Title cartouche: a ribbon with the course's name.
    ctx.font = this.font(22, 900);
    const title = s.title;
    const tw = Math.min(inner.w - 120 * u, ctx.measureText(title).width + 70 * u);
    const tx = w / 2 - tw / 2;
    const ty = inner.y + 8 * u;
    const th = 44 * u;
    ctx.fillStyle = '#c0392b';
    for (const side of [-1, 1]) {
      const ex = side < 0 ? tx : tx + tw;
      ctx.beginPath();
      ctx.moveTo(ex, ty + 8 * u);
      ctx.lineTo(ex + side * 24 * u, ty + 8 * u);
      ctx.lineTo(ex + side * 14 * u, ty + th / 2 + 8 * u);
      ctx.lineTo(ex + side * 24 * u, ty + th + 8 * u);
      ctx.lineTo(ex, ty + th + 8 * u);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e04a36';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3 * u;
    roundRect(ctx, tx, ty, tw, th, 8 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, ty + th / 2, tw - 24 * u);

    // Compass rose, and a legend when there is room.
    this.drawRose(ctx, rose.x, rose.y, rose.r);
    if (w / (window.devicePixelRatio || 1) >= 560) this.drawLegend(ctx, inner);
  }

  private drawRose(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const u = this.scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(248, 234, 203, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * u;
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const long = i % 2 === 0;
      const len = long ? r : r * 0.6;
      const wid = long ? r * 0.16 : r * 0.11;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + (side * Math.PI) / 2) * wid, Math.sin(a + (side * Math.PI) / 2) * wid);
        ctx.closePath();
        ctx.fillStyle = side < 0 ? (i === 0 ? '#c0392b' : INK) : i === 0 ? '#e86a5a' : '#f8eacb';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.8 * u;
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#c0392b';
    ctx.font = this.font(15, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('N', 0, -r - 2 * u);
    ctx.restore();
  }

  private drawLegend(ctx: CanvasRenderingContext2D, inner: Box): void {
    const u = this.scale;
    const rows: [string, (x: number, y: number) => void][] = [
      ['Port', (x, y) => drawIcon(ctx, 'anchor', x, y, 16 * u)],
      ['Lighthouse', (x, y) => drawIcon(ctx, 'lighthouse', x, y, 16 * u)],
      ['Treasure', (x, y) => cross(ctx, x, y, 6 * u, u)],
      ['Not visited yet', (x, y) => {
        ctx.setLineDash([3 * u, 2 * u]);
        ctx.strokeStyle = 'rgba(90, 78, 60, 0.8)';
        ctx.lineWidth = 1.5 * u;
        ctx.strokeRect(x - 7 * u, y - 6 * u, 14 * u, 12 * u);
        ctx.setLineDash([]);
      }],
    ];
    const lh = 22 * u;
    const bw = 150 * u;
    const bh = rows.length * lh + 14 * u;
    const bx = inner.x + inner.w - bw - 10 * u;
    const by = inner.y + inner.h - bh - 10 * u;
    ctx.fillStyle = 'rgba(248, 234, 203, 0.92)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * u;
    roundRect(ctx, bx, by, bw, bh, 8 * u);
    ctx.fill();
    ctx.stroke();
    ctx.font = this.font(12.5, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    rows.forEach(([label, icon], k) => {
      const y = by + 7 * u + lh * (k + 0.5);
      icon(bx + 18 * u, y);
      ctx.fillStyle = INK;
      ctx.fillText(label, bx + 34 * u, y);
    });
  }

  /** The moving layer: currents, the sailed track, the way to next, treasure, sights and the boat. */
  private drawLive(ctx: CanvasRenderingContext2D, s: MapState, f: ChartFrame, t: number): void {
    const u = this.scale;
    const line = (pts: readonly { x: number; z: number }[]): void => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(f.px(p.x), f.py(p.z)) : ctx.moveTo(f.px(p.x), f.py(p.z))));
    };
    ctx.lineCap = 'round';
    ctx.setLineDash([10 * u, 9 * u]);
    ctx.lineDashOffset = -t * 18 * u;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3 * u;
    for (const c of s.currents) {
      line(c);
      ctx.stroke();
    }
    ctx.setLineDash([1, 6 * u]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = 'rgba(74, 58, 40, 0.55)';
    ctx.lineWidth = 2.4 * u;
    if (s.track.length > 1) {
      line(s.track);
      ctx.stroke();
    }
    const next = s.next === null ? null : this.shown(s.islands[s.next]!, f);
    if (next && s.route && s.route.length > 2) {
      // The way ends in the drawn port's slip (islands are drawn larger than life).
      ctx.setLineDash([2 * u, 8 * u]);
      ctx.lineDashOffset = -t * 14 * u;
      ctx.strokeStyle = NEXT;
      ctx.lineWidth = 4.5 * u;
      line(s.route.slice(0, -2));
      ctx.lineTo(next.port.x + next.out.x * 24 * u, next.port.y + next.out.y * 24 * u);
      ctx.lineTo(next.port.x + next.out.x * 8 * u, next.port.y + next.out.y * 8 * u);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (next) {
      ctx.strokeStyle = NEXT;
      ctx.lineWidth = 3 * u;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.beginPath();
      ctx.arc(next.x, next.y, next.r * 1.3 + (6 + Math.sin(t * 3) * 3) * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const x of s.treasures) if (!x.claimed) cross(ctx, f.px(x.x), f.py(x.z), 8 * u, u);
    for (const v of s.sights) {
      const x = f.px(v.x);
      const y = f.py(v.z);
      if (v.seen) drawIcon(ctx, v.name === 'Palm Sandbar' ? 'sandbar' : v.name === 'Old Wreck' ? 'wreck' : 'arch', x, y, 20 * u);
      else {
        ctx.fillStyle = 'rgba(248, 234, 203, 0.9)';
        ctx.strokeStyle = 'rgba(90, 78, 60, 0.8)';
        ctx.lineWidth = 1.2 * u;
        ctx.beginPath();
        ctx.arc(x, y, 8 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6e6250';
        ctx.font = this.font(11, 900);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x, y + 0.5 * u);
      }
    }
    let bx = f.px(s.boat.x);
    let by = f.py(s.boat.z);
    if (s.afloat) {
      // Afloat beside an island drawn larger than life, the boat stays on its water.
      for (const isl of s.islands) {
        const d = this.shown(isl, f);
        const gap = Math.hypot(bx - d.x, by - d.y);
        if (gap < d.r * 1.15 && gap > 0.01) {
          bx = d.x + ((bx - d.x) / gap) * d.r * 1.15;
          by = d.y + ((by - d.y) / gap) * d.r * 1.15;
        }
      }
    }
    this.drawBoat(ctx, bx, by, s.boat.yaw, s);
  }

  private drawBoat(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, s: MapState): void {
    const u = this.scale;
    ctx.save();
    ctx.translate(x, y);
    if (!s.afloat) {
      // On foot: a map pin.
      ctx.fillStyle = NEXT;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath();
      ctx.arc(0, -14 * u, 8 * u, Math.PI * 0.85, Math.PI * 0.15);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }
    // Map y is world z, so a yaw (0 = +z) turns clockwise from straight down.
    ctx.rotate(-yaw);
    const L = 13 * u;
    ctx.beginPath();
    ctx.moveTo(0, L);
    ctx.lineTo(L * 0.5, L * 0.15);
    ctx.lineTo(L * 0.42, -L * 0.75);
    ctx.lineTo(-L * 0.42, -L * 0.75);
    ctx.lineTo(-L * 0.5, L * 0.15);
    ctx.closePath();
    ctx.fillStyle = hex(s.colours.hull);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5 * u;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, L * 0.45);
    ctx.lineTo(L * 0.75, -L * 0.2);
    ctx.lineTo(0, -L * 0.45);
    ctx.closePath();
    ctx.fillStyle = hex(s.colours.sail);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * u;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function cross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number): void {
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 3.2 * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
