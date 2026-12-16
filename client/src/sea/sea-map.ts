import { injectStyle, UI_FONT } from '../ui/style';

const CSS = `
.mooblox-sea-map { position: absolute; z-index: 18; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(92vw, calc(100vh - 150px), 640px);
  aspect-ratio: 1; border-radius: 24px; border: 6px solid #fff; background: #f3e3bf; box-shadow: 0 8px 30px rgba(0,40,80,.35); overflow: hidden; }
.mooblox-sea-map[hidden] { display: none; }
.mooblox-sea-map canvas { width: 100%; height: 100%; display: block; }
.mooblox-sea-map button { position: absolute; right: 8px; top: 8px; width: 38px; height: 38px; border-radius: 12px; border: 3px solid #fff; background: #ffe1dc; color: #b3261e; font: 900 18px ${UI_FONT}; cursor: pointer; }
`;

/** One island on the chart. */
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
}

/** What the chart draws. */
export interface MapState {
  readonly islands: readonly MapIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly next: number | null;
  readonly currents: readonly (readonly { x: number; z: number }[])[];
  readonly treasures: readonly { readonly x: number; readonly z: number; readonly claimed: boolean }[];
  readonly sights: readonly { readonly x: number; readonly z: number; readonly name: string; readonly seen: boolean }[];
}

/** The archipelago chart (M): islands grey until woken, lit lighthouses, chart pieces, currents, treasure X marks and the boat. */
export class SeaMap {
  readonly element: HTMLElement;
  private readonly canvas = document.createElement('canvas');

  constructor(host: HTMLElement) {
    injectStyle('mooblox-sea-map-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-sea-map';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Sea chart');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Close');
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

  toggle(open = this.element.hidden): void {
    this.element.hidden = !open;
  }

  draw(s: MapState, t: number): void {
    if (this.element.hidden) return;
    const size = Math.round(this.element.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (size < 10) return;
    if (this.canvas.width !== size) this.canvas.width = this.canvas.height = size;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const i of s.islands) {
      minX = Math.min(minX, i.x - i.radius);
      maxX = Math.max(maxX, i.x + i.radius);
      minZ = Math.min(minZ, i.z - i.radius);
      maxZ = Math.max(maxZ, i.z + i.radius);
    }
    const span = Math.max(maxX - minX, maxZ - minZ) * 1.25;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const k = size / span;
    const px = (x: number) => size / 2 + (x - cx) * k;
    const pz = (z: number) => size / 2 + (z - cz) * k;
    ctx.fillStyle = '#7fc8e8';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 1;
    for (let n = 0; n < 10; n++) {
      const g = (n * size) / 10;
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }
    ctx.setLineDash([size / 60, size / 80]);
    ctx.lineDashOffset = -t * size * 0.02;
    ctx.lineWidth = size / 140;
    ctx.strokeStyle = '#e8fbff';
    for (const c of s.currents) {
      ctx.beginPath();
      c.forEach((p, i) => (i ? ctx.lineTo(px(p.x), pz(p.z)) : ctx.moveTo(px(p.x), pz(p.z))));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const font = (px: number, w = 800) => `${w} ${Math.round(px)}px ${UI_FONT}`;
    s.islands.forEach((i, n) => {
      ctx.beginPath();
      ctx.arc(px(i.x), pz(i.z), i.radius * k + size / 120, 0, Math.PI * 2);
      ctx.fillStyle = i.awake ? '#f2dca0' : '#c9c9c9';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px(i.x), pz(i.z), i.radius * k, 0, Math.PI * 2);
      ctx.fillStyle = i.awake ? '#6fcf5a' : '#9a9a9a';
      ctx.fill();
      ctx.fillStyle = '#2b2f3a';
      ctx.textAlign = 'center';
      ctx.font = font(size / 30, 900);
      ctx.fillText(i.name, px(i.x), pz(i.z) - i.radius * k - size / 40);
      if (i.total > 0) {
        ctx.font = font(size / 38);
        ctx.fillText(`🧩 ${i.found}/${i.total}`, px(i.x), pz(i.z) + size / 90);
      }
      if (i.lit) {
        ctx.font = font(size / 26);
        ctx.fillText('🗼', px(i.x) + i.radius * k * 0.8, pz(i.z) - i.radius * k * 0.6);
      }
      if (s.next === n) {
        ctx.font = font(size / 24);
        ctx.fillText('🐦', px(i.x) - i.radius * k * 0.8, pz(i.z) - i.radius * k * 0.6 + Math.sin(t * 3) * 3);
      }
    });
    ctx.font = font(size / 22, 900);
    for (const x of s.treasures) {
      if (x.claimed) continue;
      ctx.fillStyle = '#e23d2b';
      ctx.fillText('✕', px(x.x), pz(x.z) + size / 60);
    }
    ctx.font = font(size / 40);
    ctx.fillStyle = '#1e3a5f';
    for (const v of s.sights) ctx.fillText(v.seen ? `● ${v.name}` : '?', px(v.x), pz(v.z));
    const b = s.boat;
    ctx.save();
    ctx.translate(px(b.x), pz(b.z));
    ctx.rotate(-b.yaw + Math.PI);
    ctx.beginPath();
    const r = size / 45;
    ctx.moveTo(0, -r * 1.3);
    ctx.lineTo(r * 0.8, r);
    ctx.lineTo(-r * 0.8, r);
    ctx.closePath();
    ctx.fillStyle = '#ff9a2e';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = size / 200;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
