import { Color } from 'three';
import { swirlColour } from '../hub/portal';
import { injectStyle } from '../ui/style';

const CSS = `
.mooblox-veil { position: fixed; inset: 0; z-index: 60; overflow: hidden; pointer-events: none; visibility: hidden; contain: strict; }
.mooblox-veil.on { visibility: visible; pointer-events: auto; }
.mooblox-veil-zoom, .mooblox-veil-calm { position: absolute; inset: 0; opacity: 0; will-change: transform, opacity; }
.mooblox-veil-calm { background: radial-gradient(circle, #fffaf0 0%, #f4f1ff 70%, #e6f6ff 100%); }
.mooblox-veil-spin { position: absolute; left: 50%; top: 50%; width: 170vmax; height: 170vmax; margin: -85vmax 0 0 -85vmax; will-change: transform; }
.mooblox-veil-core { position: absolute; left: 50%; top: 50%; width: 60vmax; height: 60vmax; margin: -30vmax 0 0 -30vmax; border-radius: 50%;
  background: radial-gradient(circle, #fffdf6 0%, rgba(255, 251, 238, .9) 28%, rgba(255, 251, 238, 0) 70%); will-change: transform; }
`;

/** Rings (fractions of the swirl's radius, past 1 to fill the corners) and segments per turn of the tunnel picture. */
const RINGS = [0, 0.07, 0.14, 0.22, 0.31, 0.41, 0.52, 0.64, 0.77, 0.91, 1.06, 1.24, 1.45] as const;
const SEGMENTS = 48;
/** Twinkles painted over the tunnel (they turn with it). */
const TWINKLES = 70;
const PX = 1024;
/** Seconds per turn of the tunnel, and of the core's breath. */
const TURN_S = 2.4;
const BREATH_S = 0.7;

/**
 * The crossing's screen: the portal's own swirl filling the view (`close`), turning while the next place is built, then
 * flying apart onto it (`open`). Only opacity and transform animate, so the browser's compositor keeps it moving while the
 * page is busy building; `calm` (reduced motion) is a soft light fade instead.
 */
export class CrossingVeil {
  readonly element: HTMLElement;
  private readonly zoom: HTMLElement;
  private readonly spin: HTMLElement | null;
  private readonly core: HTMLElement | null;
  private loops: Animation[] = [];

  constructor(host: HTMLElement, readonly calm: boolean) {
    injectStyle('mooblox-veil-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-veil';
    this.element.setAttribute('aria-hidden', 'true');
    this.zoom = document.createElement('div');
    this.zoom.className = calm ? 'mooblox-veil-calm' : 'mooblox-veil-zoom';
    this.element.appendChild(this.zoom);
    this.spin = calm ? null : this.zoom.appendChild(tunnel());
    this.core = calm ? null : this.zoom.appendChild(Object.assign(document.createElement('div'), { className: 'mooblox-veil-core' }));
    host.appendChild(this.element);
  }

  /** Whether it covers the view (or is on its way in or out). */
  get shown(): boolean {
    return this.element.classList.contains('on');
  }

  /** Grows over the view in `seconds`, already turning. */
  async close(seconds: number): Promise<void> {
    this.element.classList.add('on');
    if (this.spin) this.loops = [this.spin.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-360deg)' }], { duration: TURN_S * 1000, iterations: Infinity })];
    if (this.core) this.loops.push(this.core.animate([{ transform: 'scale(.75)' }, { transform: 'scale(1.2)' }], { duration: BREATH_S * 1000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    const grow = this.calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)' }];
    await this.zoom.animate(grow, { duration: seconds * 1000, easing: 'cubic-bezier(.45, 0, .8, .4)', fill: 'forwards' }).finished;
  }

  /** Flies apart onto the new view in `seconds`, then lets go of the screen. */
  async open(seconds: number): Promise<void> {
    const fly = this.calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(3.2)' }];
    await this.zoom.animate(fly, { duration: seconds * 1000, easing: 'cubic-bezier(.2, .6, .35, 1)', fill: 'forwards' }).finished;
    for (const a of this.loops) a.cancel();
    this.loops = [];
    this.element.classList.remove('on');
  }
}

/** The tunnel picture: the portal's facets round a whole turn, painted once on a canvas. */
function tunnel(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'mooblox-veil-spin';
  canvas.width = PX;
  canvas.height = PX;
  const c = canvas.getContext('2d')!;
  const mid = PX / 2;
  const R = PX / 2 / RINGS[RINGS.length - 1]!;
  const colour = new Color();
  c.lineJoin = 'round';
  c.lineWidth = 1.5;
  for (let ri = 0; ri + 1 < RINGS.length; ri++) {
    const r0 = RINGS[ri]!;
    const r1 = RINGS[ri + 1]!;
    for (let k = 0; k < SEGMENTS; k++) {
      const a0 = (k / SEGMENTS) * Math.PI * 2;
      const a1 = ((k + 1) / SEGMENTS) * Math.PI * 2;
      const style = swirlColour(((k + 0.5) / SEGMENTS) * 2, Math.min(1, (r0 + r1) / 2), 0, colour).getStyle();
      c.fillStyle = style;
      c.strokeStyle = style;
      c.beginPath();
      c.moveTo(mid + Math.cos(a0) * r0 * R, mid - Math.sin(a0) * r0 * R);
      c.lineTo(mid + Math.cos(a0) * r1 * R, mid - Math.sin(a0) * r1 * R);
      c.lineTo(mid + Math.cos(a1) * r1 * R, mid - Math.sin(a1) * r1 * R);
      c.lineTo(mid + Math.cos(a1) * r0 * R, mid - Math.sin(a1) * r0 * R);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  c.fillStyle = '#ffffff';
  let seed = 11;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < TWINKLES; i++) {
    const a = rand() * Math.PI * 2;
    const d = (0.25 + rand() * 1.1) * R;
    const s = 5 + rand() * 9;
    const x = mid + Math.cos(a) * d;
    const y = mid + Math.sin(a) * d;
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 ? s * 0.28 : s;
      c.lineTo(x + Math.cos((k * Math.PI) / 4) * r, y + Math.sin((k * Math.PI) / 4) * r);
    }
    c.closePath();
    c.fill();
  }
  return canvas;
}
