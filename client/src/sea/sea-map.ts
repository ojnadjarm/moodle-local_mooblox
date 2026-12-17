import { injectStyle, UI_FONT } from '../ui/style';
import { seededRandom } from '../world/random';
import { drawIsland, drawShallows, type DrawnIsland } from './chart-islands';
import { cross, drawBoat, drawPin, drawPort, drawRibbon, drawRose, lighthouse, portParts, ribbonBox, seenSight, unknownSight, type DrawnPort } from './chart-marks';
import { chartType, font, INK, islandLabel, roundRect, type ChartType } from './chart-ink';
import { chartLayout, freeSpot, placeLabels, spread, type Box, type ChartFrame, type ChartLayout, type Pt } from './chart-plan';
import { drawIcon } from './sea-icons';

const CSS = `
.mooblox-sea-map { position: absolute; z-index: 18; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(94vw, max(1180px, 60vw)); height: min(calc(100% - 110px), max(860px, 76vh)); border-radius: 22px; border: 5px solid #fff;
  background: ${INK.paper}; box-shadow: 0 14px 40px rgba(0,40,80,.42); overflow: hidden; }
.mooblox-sea-map[hidden] { display: none; }
.mooblox-sea-map canvas { width: 100%; height: 100%; display: block; }
.mooblox-sea-map button { position: absolute; right: 10px; top: 10px; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff;
  background: #b3261e; color: #fff; font: 900 18px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.25); }
.mooblox-sea-map button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
`;

/** The sheet pops in, the chart unrolls from the middle, and it folds away on close (ms). */
const POP = { ms: 320, easing: 'cubic-bezier(.22,1.25,.4,1)', frames: [{ opacity: 0, transform: 'translate(-50%, -46%) scale(.9) rotate(-1.5deg)' }, { opacity: 1, transform: 'translate(-50%, -50%)' }] };
const UNROLL = { ms: 380, easing: 'cubic-bezier(.3,.9,.3,1)', frames: [{ clipPath: 'inset(0 46% 0 46%)' }, { clipPath: 'inset(0 0 0 0)' }] };
const FOLD = { ms: 150, easing: 'ease-in', frames: [{ opacity: 1, transform: 'translate(-50%, -50%)' }, { opacity: 0, transform: 'translate(-50%, -47%) scale(.94) rotate(1deg)' }] };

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

/** An island as laid out on the canvas: its drawing, its port's rim point and axes, and the drawn port's parts. */
interface Shown {
  readonly isl: DrawnIsland;
  readonly rim: Pt;
  readonly out: Pt;
  readonly right: Pt;
  readonly port: DrawnPort;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** The sea chart (M): the course as an illustrated paper chart; paper and names cached, moving marks per frame. */
export class SeaMap {
  readonly element: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private readonly paper = document.createElement('canvas');
  private readonly ink = document.createElement('canvas');
  private paperKey = '';
  private frame: ChartFrame | null = null;
  private shown: Shown[] = [];
  private type: ChartType = chartType(560, 560);
  private dpr = 1;
  private isOpen = false;
  private shut: ReturnType<typeof setTimeout> | undefined;
  private fold: Animation | null = null;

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
    return this.isOpen;
  }

  /** Opens with a pop and an unroll; closing folds the sheet away, already counted as closed. */
  toggle(open = !this.open): void {
    if (open === this.open) return;
    this.isOpen = open;
    clearTimeout(this.shut);
    this.fold?.cancel();
    this.element.style.pointerEvents = open ? '' : 'none';
    if (open) {
      this.element.hidden = false;
      motion(this.element, POP);
      motion(this.canvas, UNROLL);
    } else {
      this.fold = motion(this.element, FOLD);
      if (this.fold) this.shut = setTimeout(() => (this.element.hidden = true), FOLD.ms);
      else this.element.hidden = true;
    }
    this.onOpen(open);
  }

  draw(s: MapState, t: number): void {
    if (!this.isOpen || this.element.hidden) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.element.clientWidth * dpr);
    const h = Math.round(this.element.clientHeight * dpr);
    if (w < 10 || h < 10) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      for (const c of [this.canvas, this.paper, this.ink]) {
        c.width = w;
        c.height = h;
      }
      this.paperKey = '';
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const key = `${w}x${h}|${dpr}|${s.title}|${s.next}|${s.islands.map((i) => `${+i.awake}${+i.lit}${i.found}`).join(',')}`;
    if (key !== this.paperKey) {
      this.paperKey = key;
      this.dpr = dpr;
      this.type = chartType(w / dpr, h / dpr);
      this.drawPaper(s, w, h);
    }
    ctx.drawImage(this.paper, 0, 0);
    this.drawLive(ctx, s, this.frame!, t);
  }

  /** Every island as drawn, with its port on the rim facing out. */
  private layout(s: MapState, discs: ChartLayout['discs'], u: number): Shown[] {
    return s.islands.map((isl, i) => {
      const { x, y, r } = discs[i]!;
      const b = Math.atan2(isl.port.z - isl.z, isl.port.x - isl.x);
      const rim = { x: x + Math.cos(b) * r, y: y + Math.sin(b) * r };
      const out = { x: Math.sin(isl.port.yaw), y: Math.cos(isl.port.yaw) };
      const right = { x: Math.cos(isl.port.yaw), y: -Math.sin(isl.port.yaw) };
      const g = Math.max(7 * u, Math.min(12 * u, r * 0.3));
      return { isl: { x, y, r, seed: i, awake: isl.awake, home: i === 0, port: b }, rim, out, right, port: portParts(rim, out, right, g, u) };
    });
  }

  /** The cached layers: paper, frame, sea, rhumbs, islands, ports, rose and legend; then names and the title on their own. */
  private drawPaper(s: MapState, w: number, h: number): void {
    const ctx = this.paper.getContext('2d')!;
    const ink = this.ink.getContext('2d')!;
    const t = this.type;
    const dpr = this.dpr;
    const u = t.unit * dpr;

    // Plan first: frame, islands, title, labels, then the rose and legend in the emptiest corners.
    const plan = chartLayout(s.islands, w, h, u, t.title * dpr);
    const { m, band, sea, frame: f } = plan;
    const title = ribbonBox(ink, w / 2, plan.titleY, s.title, t.title * dpr, sea.w - 120 * u);
    this.frame = f;
    const shown = this.layout(s, plan.discs, u);
    this.shown = shown;
    const labels = s.islands.map((isl, i) => islandLabel(ink, isl, s.next === i, t, dpr));
    const ports = [
      ...shown.flatMap((d) => [
        { x: d.port.badge.x, y: d.port.badge.y, r: d.port.badgeR + 2 * u },
        { x: d.port.light.x, y: d.port.light.y - d.port.size * 0.6, r: d.port.size * 0.9 },
      ]),
      ...this.marks(s, f, u).map((p) => ({ ...p, r: 12 * u })),
    ];
    const below = title.box.y + title.box.h + 4 * u;
    const boxes = placeLabels(
      shown.map((d, i) => ({ x: d.isl.x, y: d.isl.y + d.isl.r * 0.1, r: d.isl.r * 1.3, w: labels[i]!.w, h: labels[i]!.h })),
      { x: sea.x + 6 * u, y: below, w: sea.w - 12 * u, h: sea.y + sea.h - below - 6 * u },
      3 * u,
      ports,
    );
    const discs = [...shown.map((d) => ({ x: d.isl.x, y: d.isl.y, r: d.isl.r * 1.35 })), ...ports];
    const closeBtn: Box = { x: w - 64 * dpr, y: 0, w: 64 * dpr, h: 64 * dpr };
    const taken = [...boxes, title.box, closeBtn];
    const rr = Math.max(24 * u, Math.min(40 * u, Math.min(sea.w, sea.h) * 0.075));
    const rs = rr * 2 + 26 * u;
    const corners = (bw: number, bh: number): Box[] => {
      const g = 10 * u;
      return [
        { x: sea.x + g, y: sea.y + sea.h - bh - g, w: bw, h: bh },
        { x: sea.x + sea.w - bw - g, y: sea.y + sea.h - bh - g, w: bw, h: bh },
        { x: sea.x + g, y: sea.y + g, w: bw, h: bh },
        { x: sea.x + sea.w - bw - g, y: sea.y + g, w: bw, h: bh },
      ];
    };
    const roseBox = freeSpot(corners(rs, rs), discs, taken);
    if (roseBox) taken.push(roseBox);
    const legendRows = legendLabels(s.next).length;
    const lw = 138 * u;
    const lh = legendRows * 21 * u + 14 * u;
    const roomy = w / dpr >= 560 && h / dpr >= 420;
    const legendBox = roomy ? freeSpot([...corners(lw, lh)].reverse().sort((a, b) => b.y - a.y), discs, taken) : null;

    // Paper, frame and the sea inside it.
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
    const rose = roseBox ? { x: roseBox.x + roseBox.w / 2, y: roseBox.y + roseBox.h / 2 + 6 * u } : { x: sea.x + sea.w / 2, y: sea.y + sea.h / 2 };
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
      if (shown.some((d) => Math.hypot(d.isl.x - x, d.isl.y - y) < d.isl.r * 2.1)) continue;
      ctx.beginPath();
      ctx.arc(x - 3.5 * u, y, 3.5 * u, Math.PI * 1.15, Math.PI * 1.85);
      ctx.arc(x + 3.5 * u, y, 3.5 * u, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    drawShallows(
      ctx,
      shown.map((d) => d.isl),
      u,
    );
    ctx.restore();
    this.drawFrame(ctx, w, h, m, band, u);

    // Islands back to front, then their ports.
    const order = shown.map((_, i) => i).sort((a, b) => shown[a]!.isl.y - shown[b]!.isl.y);
    for (const i of order) drawIsland(ctx, shown[i]!.isl, u);
    for (const i of order) {
      const d = shown[i]!;
      drawPort(ctx, d.rim, d.out, d.right, d.port.size, u, s.islands[i]!.lit, s.next === i);
    }
    if (roseBox) drawRose(ctx, rose.x, rose.y, rr, u, t.legend * dpr * 1.15);
    if (legendBox) this.drawLegend(ctx, legendBox, s);

    // Names and the title: their own layer, above the route and track.
    ink.clearRect(0, 0, w, h);
    labels.forEach((l, i) => l.draw(boxes[i]!.x, boxes[i]!.y));
    drawRibbon(ink, w / 2, plan.titleY, s.title, t.title * dpr, sea.w - 120 * u, u);
  }

  /** The neat line: a thin double rule with an alternating scale band and solid corners. */
  private drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, m: number, band: number, u: number): void {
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

  /** The key, drawn with the chart's own marks. */
  private drawLegend(ctx: CanvasRenderingContext2D, b: Box, s: MapState): void {
    const u = this.type.unit * this.dpr;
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
    const badge = (x: number, y: number, next: boolean): void => {
      ctx.beginPath();
      ctx.arc(x, y, 7 * u, 0, Math.PI * 2);
      ctx.fillStyle = next ? INK.route : '#fffaf0';
      ctx.fill();
      ctx.strokeStyle = next ? '#fff' : 'rgba(43, 47, 58, 0.75)';
      ctx.lineWidth = (next ? 1.6 : 1.1) * u;
      ctx.stroke();
      drawIcon(ctx, 'anchor', x, y, 10 * u, next ? '#fff' : undefined);
    };
    const rows: [string, (x: number, y: number) => void][] = [
      ['You', (x, y) => drawBoat(ctx, x, y, Math.PI, hex(s.colours.hull), hex(s.colours.sail), u * 0.55, 0)],
      ['Next port', (x, y) => badge(x, y, true)],
      ['Port', (x, y) => badge(x, y, false)],
      ['Lighthouse', (x, y) => lighthouse(ctx, x, y + 7 * u, 10 * u, u * 0.9, false)],
      ['Treasure', (x, y) => cross(ctx, x, y, 5 * u, u * 0.8)],
      ['Not visited yet', (x, y) => drawIsland(ctx, { x, y: y - 2 * u, r: 7 * u, seed: 3, awake: false, home: false, port: 0 }, u * 0.5)],
    ];
    const shown = legendLabels(s.next);
    rows.filter(([label]) => shown.includes(label)).forEach(([label, icon], k) => {
      const y = b.y + 7 * u + lh * (k + 0.5);
      icon(b.x + 19 * u, y);
      ctx.font = font(this.type.legend * this.dpr, 800);
      ctx.fillStyle = INK.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x + 36 * u, y);
    });
  }

  /** The moving layer: the next port's ring, currents, track, the way to next; names; treasure, sights and the boat on top. */
  private drawLive(ctx: CanvasRenderingContext2D, s: MapState, f: ChartFrame, t: number): void {
    const u = this.type.unit * this.dpr;
    const line = (pts: readonly { x: number; z: number }[]): void => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(f.px(p.x), f.py(p.z)) : ctx.moveTo(f.px(p.x), f.py(p.z))));
    };
    const next = s.next === null ? null : this.shown[s.next]!;
    if (next) {
      const wave = 0.5 + 0.5 * Math.sin(t * 3);
      const cx = next.isl.x;
      const cy = next.isl.y + next.isl.r * 0.1;
      const r = next.isl.r * 1.45;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 108, 31, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 108, 31, 0.6)';
      ctx.lineWidth = 1.6 * u;
      ctx.setLineDash([5 * u, 4 * u]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(cx, cy, r + (4 + wave * 6) * u, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(239, 108, 31, ${0.55 * (1 - wave) + 0.1})`;
      ctx.lineWidth = 3 * u;
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([6 * u, 9 * u]);
    ctx.lineDashOffset = -t * 16 * u;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.2 * u;
    for (const c of s.currents) {
      line(c);
      ctx.stroke();
    }
    ctx.setLineDash([0.1, 5.5 * u]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = 'rgba(43, 47, 58, 0.42)';
    ctx.lineWidth = 2.3 * u;
    if (s.track.length > 1) {
      line(s.track);
      ctx.stroke();
    }
    if (next && s.route && s.route.length > 2) {
      // Islands are drawn larger than life: the way leaves from the drawn boat (afloat) or the drawn port of the island the
      // kid stands on, and ends at the next port's anchor badge, coming in along the slip.
      const pts = s.route.slice(0, -2).map((p) => ({ x: f.px(p.x), y: f.py(p.z) }));
      const from = this.shown.find((d) => Math.hypot(pts[0]!.x - d.isl.x, pts[0]!.y - d.isl.y) < d.isl.r * 1.1);
      if (s.afloat) pts[0] = this.onWater(pts[0]!.x, pts[0]!.y);
      else if (from) {
        while (pts.length > 1 && Math.hypot(pts[0]!.x - from.isl.x, pts[0]!.y - from.isl.y) < from.isl.r * 1.1) pts.shift();
        pts.unshift(from.port.badge);
      }
      const b = next.port.badge;
      const end = next.port.badgeR + 1.5 * u;
      const way = (): void => {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineTo(b.x + next.out.x * (end + 16 * u), b.y + next.out.y * (end + 16 * u));
        ctx.lineTo(b.x + next.out.x * end, b.y + next.out.y * end);
      };
      ctx.setLineDash([]);
      way();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 8 * u;
      ctx.stroke();
      ctx.setLineDash([9 * u, 6 * u]);
      ctx.lineDashOffset = -t * 18 * u;
      way();
      ctx.strokeStyle = INK.route;
      ctx.lineWidth = 4.2 * u;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.drawImage(this.ink, 0, 0);
    const marks = this.marks(s, f, u);
    s.treasures.forEach((x, i) => {
      if (!x.claimed) cross(ctx, marks[i]!.x, marks[i]!.y, 7 * u, u);
    });
    const small = Math.max(11, 11 * this.type.unit) * this.dpr;
    s.sights.forEach((v, i) => {
      const { x, y } = marks[s.treasures.length + i]!;
      if (v.seen) seenSight(ctx, v.name === 'Palm Sandbar' ? 'sandbar' : v.name === 'Old Wreck' ? 'wreck' : 'arch', x, y, 11 * u, u);
      else unknownSight(ctx, x, y, 9 * u, u, small);
    });
    const pulse = (t * 0.7) % 1;
    const bx = f.px(s.boat.x);
    const by = f.py(s.boat.z);
    if (s.afloat) {
      const b = this.onWater(bx, by);
      drawBoat(ctx, b.x, b.y, s.boat.yaw, hex(s.colours.hull), hex(s.colours.sail), u, pulse);
    } else drawPin(ctx, bx, by, u, pulse);
  }

  /** Treasures then sights as drawn: on their water and never on top of each other. */
  private marks(s: MapState, f: ChartFrame, u: number): Pt[] {
    return spread(
      [...s.treasures, ...s.sights].map((p) => this.onWater(f.px(p.x), f.py(p.z))),
      23 * u,
    );
  }

  /** A mark at sea beside an island drawn larger than life stays on its water. */
  private onWater(x: number, y: number): Pt {
    for (const d of this.shown) {
      const cy = d.isl.y + d.isl.r * 0.1;
      const gap = Math.hypot(x - d.isl.x, y - cy);
      const keep = d.isl.r * 1.3;
      if (gap < keep && gap > 0.01) {
        x = d.isl.x + ((x - d.isl.x) / gap) * keep;
        y = cy + ((y - cy) / gap) * keep;
      }
    }
    return { x, y };
  }
}

/** Plays a keyframe set on `el`, unless the browser cannot or the player asked for less motion. */
function motion(el: HTMLElement, m: { ms: number; easing: string; frames: Keyframe[] }): Animation | null {
  if (typeof el.animate !== 'function' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return null;
  return el.animate(m.frames, { duration: m.ms, easing: m.easing, fill: 'both' });
}

/** The chart legend's rows top down; "Next port" only while a Next mark exists. */
export function legendLabels(next: number | null): string[] {
  return ['You', ...(next !== null ? ['Next port'] : []), 'Port', 'Lighthouse', 'Treasure', 'Not visited yet'];
}
