import { Vector3, type PerspectiveCamera } from 'three';
import type { PointTarget } from '../interaction/pointing';
import { injectStyle } from './style';

const CSS = `
.mooblox-lead-pin { position: absolute; left: 0; top: 0; z-index: 6; width: 44px; height: 44px; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; will-change: transform; touch-action: manipulation; }
.mooblox-lead-pin[hidden] { display: none; }
.mooblox-lead-pin.still { pointer-events: none; }
.mooblox-lead-pin i { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; margin: -26px -15px 0; border-radius: 50% 50% 0 50%; transform: rotate(45deg); background: #ffb224; border: 4px solid #fff; box-sizing: border-box; box-shadow: 0 3px 8px rgba(28,43,69,.4); animation: mooblox-pin-bob 1.6s ease-in-out infinite; }
@keyframes mooblox-pin-bob { 50% { translate: 0 -8px; } }
@media (prefers-reduced-motion: reduce) { .mooblox-lead-pin i { animation: none; } }
.mooblox-lead-pin.left i { margin: -15px; transform: rotate(135deg); }
.mooblox-lead-pin.right i { margin: -15px; transform: rotate(-45deg); }
`;
/** Half the pin's button (px), and the least gap between it and the view's edge. */
const HALF = 22;
const EDGE = 6;
/** How far (px) the bobbing pin reaches over its spot. */
const TOP = 40;
/** Right beside something (m) its own button names it already. */
const BESIDE = 4;
/** The pin hangs lower where the screen's own things cover it: tried this much (px) at a time, down to clear of a notice card on a phone. */
const DROP = { step: 24, most: 192 } as const;
/** What is on the screen already, which the pin keeps off. */
const HUD =
  '.mooblox-corner-button, .mooblox-prompt, .mooblox-look-tip, .full-sail, .skip-trip, .mooblox-sea-note.is-on, .mooblox-touch.on .mooblox-stick, .mooblox-touch.rest .mooblox-stick, .mooblox-touch.on .mooblox-jump, .mooblox-touch.rest .mooblox-jump, .mooblox-mark, .mooblox-unlock.is-on, .mooblox-collect-toast.is-on';

/** A box on the screen (px). */
export interface Rect {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}

const over = (a: Rect, b: Rect): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** The pin over where the mark or the guide leads: a button that goes there and uses it. */
export class LeadPin {
  private readonly el = document.createElement('button');
  private readonly p = new Vector3();
  private target: PointTarget | null = null;
  private drop = 0;
  private x = NaN;
  private y = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    use: (t: PointTarget) => void,
  ) {
    injectStyle('mooblox-lead-pin-style', CSS);
    this.el.type = 'button';
    this.el.className = 'mooblox-lead-pin';
    this.el.hidden = true;
    this.el.tabIndex = -1;
    this.el.innerHTML = '<i></i>';
    this.el.addEventListener('click', () => this.target && use(this.target));
    host.append(this.el);
  }

  /** Stands the pin on `t`, clear of the HUD and of `signs`; none when beside it or nowhere is clear. `still`: it takes no click (Only WASD). */
  set(t: PointTarget | null, at: { readonly x: number; readonly z: number }, still: boolean, signs: readonly Rect[]): void {
    const drop = t && Math.hypot(t.x - at.x, t.z - at.z) > BESIDE ? this.clear(this.place(t), signs) : null;
    this.target = drop === null ? null : t;
    this.drop = drop ?? 0;
    this.el.hidden = !this.target;
    this.el.classList.toggle('still', still);
    if (this.target) this.el.setAttribute('aria-label', this.target.name);
  }

  /** The pin's target when the pin is at (x, y) in the view (px). */
  at(x: number, y: number): PointTarget | null {
    return this.target && Math.abs(this.x - x) < HALF && Math.abs(this.y - y) < HALF ? this.target : null;
  }

  /** Moves the pin with the view; call once per frame. */
  update(): void {
    if (!this.target) return;
    const s = this.place(this.target);
    this.x = s.x;
    this.y = s.y + this.drop;
    this.el.classList.toggle('left', s.z === -1);
    this.el.classList.toggle('right', s.z === 1);
    this.el.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -50%)`;
  }

  /** How much lower (px) than `p` the pin is clear, or null. */
  private clear({ x, y }: Vector3, signs: readonly Rect[]): number | null {
    const taken = [...signs, ...[...document.querySelectorAll(HUD)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))];
    for (let d = 0; d <= DROP.most; d += DROP.step) {
      const box = { l: x - HALF, t: y + d - TOP, r: x + HALF, b: y + d + HALF };
      if (y + d > HALF && y + d < this.host.clientHeight && !taken.some((r) => over(r, box))) return d;
    }
    return null;
  }

  /** Where the pin stands on screen (px); at the edge its target is past (`z` -1 left, 1 right) when out of view. */
  private place(t: PointTarget): Vector3 {
    const [w, h] = [this.host.clientWidth, this.host.clientHeight];
    const p = this.p.set(t.x, t.pinY ?? t.y, t.z).project(this.camera);
    const behind = p.z >= 1;
    const x = behind ? -p.x : p.x;
    const side = behind || Math.abs(x) > 1 ? Math.sign(x) || 1 : 0;
    const inset = HALF + EDGE;
    const sx = side ? (side < 0 ? inset : w - inset) : Math.min(w - inset, Math.max(inset, ((x + 1) / 2) * w));
    return p.set(sx, side ? h * 0.42 : ((1 - p.y) / 2) * h, side);
  }
}
