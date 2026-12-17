import { Vector3, type PerspectiveCamera } from 'three';
import type { MarkTarget } from '../marks/mark-target';
import { MARK_FLAG } from '../marks/mark-chip';
import { spyAim, type SpyPoint } from './spyglass-aim';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-spy { position: absolute; inset: 0; z-index: 8; pointer-events: none;
  background: radial-gradient(circle at 50% 50%, transparent 0 min(34vmin, 260px), rgba(10, 24, 40, .82) calc(min(34vmin, 260px) + 2px)); }
.mooblox-spy[hidden] { display: none; }
.mooblox-spy.ashore { background: none; }
.mooblox-spy.ashore .mooblox-spy-ring, .mooblox-spy.ashore .mooblox-spy-mark { display: none; }
.mooblox-spying .mooblox-prompt, .mooblox-spying .mooblox-next, .mooblox-spying .mooblox-next-tag, .mooblox-spying .mooblox-sea-hud { visibility: hidden; }
.mooblox-spy-ring { position: absolute; left: 50%; top: 50%; width: min(68vmin, 520px); aspect-ratio: 1; transform: translate(-50%, -50%);
  border-radius: 50%; box-shadow: inset 0 0 0 6px #b8863b, inset 0 0 0 9px #ffd27a; }
.mooblox-spy-ring:after { content: ''; position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; transform: translate(-50%, -50%);
  border-radius: 50%; border: 3px solid rgba(255, 255, 255, .85); }
.mooblox-spy-card { position: absolute; left: 50%; bottom: max(20px, env(safe-area-inset-bottom)); transform: translateX(-50%); pointer-events: auto;
  display: flex; align-items: center; gap: 10px; box-sizing: border-box; max-width: min(520px, calc(100% - 24px)); padding: 8px 8px 8px 16px;
  border-radius: 999px; background: #fff; border: 4px solid #2fa39a; font: 800 17px/1.25 ${UI_FONT}; color: #2b2f3a; }
.mooblox-spy-card.empty { border-color: #c3cfdd; padding-right: 16px; }
.mooblox-spy-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mooblox-spy-card button { flex: none; min-height: 44px; padding: 0 16px; border-radius: 999px; border: 0; font: 800 16px ${UI_FONT}; cursor: pointer;
  display: inline-flex; align-items: center; gap: 6px; background: #2fa39a; color: #fff; }
.mooblox-spy-card button svg { width: 18px; height: 18px; }
.mooblox-spy-card button[hidden] { display: none; }
.mooblox-spy-card button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-spy-card .mooblox-spy-close { background: #e3eaf3; color: #1e4f8a; }
@media (pointer: coarse) { .mooblox-spy-card { bottom: calc(max(16px, env(safe-area-inset-bottom)) + clamp(110px, 26vmin, 180px) + 12px); } }
`;

/** One thing the spyglass can mark, where it stands and how wide. */
export interface SpyTarget extends SpyPoint {
  readonly target: MarkTarget;
}

/** How much the lens zooms (the camera's field of view is divided by it). */
const ZOOM = 3;
/** The lens looks this far above level (rad), so the horizon sits a little under the middle. */
const LIFT = 0.01;

/** The spyglass, from the boat: look through it (key Q or the sea HUD's button), the lens zooms, what sits in the circle is named, "Mark" marks it; ashore it says to sail out. */
export class Spyglass {
  readonly element: HTMLElement;
  private readonly name: HTMLElement;
  private readonly mark: HTMLButtonElement;
  private readonly card: HTMLElement;
  private fov = 0;
  private aimed: SpyTarget | null = null;
  private shown = '';
  private readonly forward = new Vector3();
  private readonly look = new Vector3();
  private readonly host: HTMLElement;
  private zoomed = false;
  private timer = 0;

  constructor(
    host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    private readonly targets: () => readonly SpyTarget[],
    private readonly offer: (t: MarkTarget) => boolean,
    private readonly redraw: () => void,
    private readonly afloat: () => boolean,
    private readonly words = { mark: 'Mark', close: 'Close', none: 'Turn to aim at an island', ashore: 'Sail out to use the spyglass' },
  ) {
    injectStyle('mooblox-spy-style', CSS);
    this.host = host;
    this.element = document.createElement('div');
    this.element.className = 'mooblox-spy';
    this.element.hidden = true;
    this.element.innerHTML = `<div class="mooblox-spy-ring"></div><div class="mooblox-spy-card" role="status"><span class="mooblox-spy-name"></span>
      <button type="button" class="mooblox-spy-mark">${MARK_FLAG}<span></span></button><button type="button" class="mooblox-spy-close"></button></div>`;
    this.card = this.element.querySelector('.mooblox-spy-card')!;
    this.name = this.element.querySelector('.mooblox-spy-name')!;
    this.mark = this.element.querySelector('.mooblox-spy-mark')!;
    this.mark.querySelector('span')!.textContent = words.mark;
    const close = this.element.querySelector<HTMLButtonElement>('.mooblox-spy-close')!;
    close.textContent = words.close;
    close.addEventListener('click', () => this.toggle(false));
    this.mark.addEventListener('click', () => this.aimed && this.offer(this.aimed.target) && this.toggle(false));
    host.appendChild(this.element);
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  /** What the lens names now (probes). */
  get target(): MarkTarget | null {
    return this.aimed?.target ?? null;
  }

  /** Raises or lowers the spyglass; afloat the camera zooms while it is up, ashore it only says to sail out. */
  toggle(open = !this.open): void {
    if (open === this.open) return;
    window.clearTimeout(this.timer);
    this.element.hidden = !open;
    this.host.classList.toggle('mooblox-spying', open && this.afloat());
    this.aimed = null;
    this.shown = '';
    if (open && !this.afloat()) {
      this.element.classList.add('ashore');
      this.card.classList.add('empty');
      this.name.textContent = this.words.ashore;
      this.timer = window.setTimeout(() => this.toggle(false), 2500);
      return;
    }
    this.element.classList.remove('ashore');
    if (open) {
      this.fov = this.camera.fov;
      this.camera.fov = this.fov / ZOOM;
      this.zoomed = true;
      this.step();
    } else if (this.zoomed) {
      this.camera.fov = this.fov;
      this.zoomed = false;
    }
    this.camera.updateProjectionMatrix();
    this.redraw();
  }

  /** Names what the lens looks at; call each frame while up. Docking or landing lowers it. */
  step(): void {
    if (!this.open || this.element.classList.contains('ashore')) return;
    if (!this.afloat()) {
      this.toggle(false);
      return;
    }
    // The sail camera looks down at the boat: the lens looks level along the same bearing, to the horizon.
    this.camera.getWorldDirection(this.forward);
    this.forward.y = 0;
    if (this.forward.lengthSq() > 0) {
      this.forward.normalize();
      this.look.copy(this.camera.position).addScaledVector(this.forward, 100);
      this.look.y += 100 * Math.tan(LIFT);
      this.camera.lookAt(this.look);
    }
    const all = this.targets();
    const held = this.aimed ? all.findIndex((t) => JSON.stringify(t.target.dest) === JSON.stringify(this.aimed!.target.dest)) : -1;
    const i = spyAim({ x: this.camera.position.x, z: this.camera.position.z }, { x: this.forward.x, z: this.forward.z }, all, undefined, undefined, held < 0 ? null : held);
    const next = i === null ? null : all[i]!;
    this.aimed = next;
    const key = next ? JSON.stringify(next.target) : '-';
    if (key === this.shown) return;
    this.shown = key;
    this.card.classList.toggle('empty', !next);
    this.name.textContent = next ? next.target.name : this.words.none;
    this.mark.hidden = !next;
  }

  dispose(): void {
    this.toggle(false);
    this.element.remove();
  }
}
