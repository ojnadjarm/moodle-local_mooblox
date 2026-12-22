import { Vector3, type PerspectiveCamera } from 'three';
import type { PointTarget } from '../interaction/pointing';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-point-tag { position: absolute; left: 0; top: 0; z-index: 6; width: 44px; height: 44px; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; will-change: transform; touch-action: manipulation; }
.mooblox-point-tag[hidden] { display: none; }
.mooblox-point-tag i { position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 4px rgba(28,43,69,.38); transition: transform .15s; }
.mooblox-point-tag:hover i { transform: scale(1.35); }
/* A name is plain writing in the air, never a box: only what is a button looks like one. */
.mooblox-point-tag span { position: absolute; left: 50%; bottom: 36px; transform: translateX(-50%); width: max-content; max-width: 170px; text-align: center; font: 900 15px/1.15 ${UI_FONT}; color: #fff;
  -webkit-text-stroke: 4px rgba(28,43,69,.85); paint-order: stroke fill; pointer-events: none; opacity: 0; transition: opacity .15s; }
.mooblox-point-tag.named span, .mooblox-point-tag:hover span { opacity: 1; }
.mooblox-point-tag.next span { display: none; }
.mooblox-point-tag.next i { width: 30px; height: 30px; margin: -26px -15px 0; border-radius: 50% 50% 0 50%; transform: rotate(45deg); background: #ffb224; border: 4px solid #fff; box-sizing: border-box; box-shadow: 0 3px 8px rgba(28,43,69,.4); }
.mooblox-point-tag.next { animation: mooblox-point-bob 1.6s ease-in-out infinite; }
@keyframes mooblox-point-bob { 50% { margin-top: -8px; } }
@media (prefers-reduced-motion: reduce) { .mooblox-point-tag.next { animation: none; } }
.mooblox-point-tag.next.left i { margin: -15px; transform: rotate(135deg); }
.mooblox-point-tag.next.right i { margin: -15px; transform: rotate(-45deg); }
`;
/** Tags at once on a wide and on a narrow view. */
const MOST = { wide: 5, narrow: 3 } as const;
/** Least gap (px) between a tag and the view's edge, room for its arrow. */
const EDGE = 14;
/** The pin hangs lower where the HUD covers it: tried this much (px) at a time, down to clear of a notice card on a phone. A covered dot waits. */
const DROP = { step: 24, most: 192 } as const;
/** HUD the tags keep off. */
const HUD =
  '.mooblox-bag, .mooblox-step, .mooblox-prompt, .mooblox-look-tip, .mooblox-sea-hud .tools button, .mooblox-sea-hud .count, .mooblox-sea-hud .toast.on, .mooblox-stick, .mooblox-jump, .mooblox-next .strip, .mooblox-next .flag, .mooblox-hud-book, .mooblox-hud-avatar, .mooblox-hud-hub, .mooblox-hud-rewards, .mooblox-sound, .mooblox-unlock.is-on, .mooblox-collect-toast.is-on';

interface Rect {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}

const over = (a: Rect, b: Rect): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** Half a tag's width (px). */
const HALF = 22;

/** Name tags floating over what can be used, the next step and the nearest first: each is a button that goes there and uses it. */
export class PointTags {
  private readonly tags: { el: HTMLButtonElement; text: HTMLElement; target: PointTarget | null; drop: number; half: number }[] = [];
  private readonly p = new Vector3();

  constructor(
    private readonly host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    use: (t: PointTarget) => void,
  ) {
    injectStyle('mooblox-point-tag-style', CSS);
    for (let k = 0; k < MOST.wide; k++) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'mooblox-point-tag';
      el.hidden = true;
      el.tabIndex = -1;
      el.innerHTML = '<i></i><span></span>';
      const tag = { el, text: el.querySelector('span')!, target: null as PointTarget | null, drop: 0, half: 0 };
      el.addEventListener('click', () => tag.target && use(tag.target));
      host.append(el);
      this.tags.push(tag);
    }
  }

  get shown(): readonly string[] {
    return this.tags.flatMap((t) => (t.target ? [t.target.name] : []));
  }

  /** Chooses the targets to tag: in range of `at`, on screen, clear of the HUD and of nearer tags. */
  pick(targets: readonly PointTarget[], at: { readonly x: number; readonly z: number }): void {
    const w = this.host.clientWidth;
    const most = w < 700 ? MOST.narrow : MOST.wide;
    const far = (t: PointTarget): number => Math.hypot(t.x - at.x, t.z - at.z);
    const taken: Rect[] = targets.length
      ? [...document.querySelectorAll(HUD)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))
      : [];
    const want = targets.filter((t) => far(t) < t.range).sort((a, b) => Number(!!b.next) - Number(!!a.next) || far(a) - far(b));
    const chosen: { t: PointTarget; drop: number }[] = [];
    for (const t of want) {
      if (chosen.length === most) break;
      const half = HALF;
      const s = this.place(t, half);
      if (!s) continue;
      const box = (drop: number): Rect => ({ l: s.x - half, t: s.y + drop - half, r: s.x + half, b: s.y + drop + half });
      const fits = (d: number): boolean => s.y + d > 52 && s.y + d < this.host.clientHeight && !taken.some((r) => over(r, box(d)));
      let drop = 0;
      const lowest = t.next ? DROP.most : 0;
      while (drop <= lowest && !fits(drop)) drop += DROP.step;
      if (drop > lowest) continue;
      taken.push(box(drop));
      chosen.push({ t, drop });
    }
    // A tag keeps its element while its target stays, so a click never lands on a swapped one.
    for (const tag of this.tags) {
      const key = tag.target?.key;
      const i = chosen.findIndex((c) => c.t.key === key);
      this.set(tag, i < 0 ? null : chosen.splice(i, 1)[0]!);
    }
    for (const tag of this.tags) if (!tag.target && chosen.length) this.set(tag, chosen.shift()!);
  }

  /** Moves the tags with the view; call once per frame. */
  update(): void {
    for (const tag of this.tags) {
      if (!tag.target) continue;
      const s = this.place(tag.target, tag.half);
      tag.el.classList.toggle('left', s?.z === -1);
      tag.el.classList.toggle('right', s?.z === 1);
      tag.el.style.transform = s ? `translate(${s.x.toFixed(1)}px, ${(s.y + tag.drop).toFixed(1)}px) translate(-50%, -50%)` : 'translate(-999px, 0)';
    }
  }

  private set(tag: (typeof this.tags)[number], c: { t: PointTarget; drop: number } | null): void {
    const t = c?.t ?? null;
    tag.el.classList.toggle('next', !!t?.next);
    tag.el.classList.toggle('named', !!t?.named);
    if (!!t === tag.el.hidden) tag.el.hidden = !t;
    if (t && tag.text.textContent !== t.name) tag.text.textContent = t.name;
    tag.half = HALF;
    tag.target = t;
    tag.drop = c?.drop ?? 0;
  }

  /** Where the target's tag stands on screen (px), whole; null out of view, but the next step waits at the edge it is past (`z` -1 left, 1 right). */
  private place(t: PointTarget, half: number): Vector3 | null {
    const [w, h] = [this.host.clientWidth, this.host.clientHeight];
    const p = this.p.set(t.x, t.tagY, t.z).project(this.camera);
    const behind = p.z >= 1;
    const x = behind ? -p.x : p.x;
    const side = behind || Math.abs(x) > 1 ? Math.sign(x) || 1 : 0;
    if (side && !t.next) return null;
    const inset = half + EDGE;
    const sx = side ? (side < 0 ? inset : w - inset) : Math.min(w - inset, Math.max(inset, ((x + 1) / 2) * w));
    return p.set(sx, side ? h * 0.42 : ((1 - p.y) / 2) * h, side);
  }
}
