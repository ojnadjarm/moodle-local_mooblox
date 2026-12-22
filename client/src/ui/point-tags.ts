import { Vector3, type PerspectiveCamera } from 'three';
import type { PointTarget } from '../interaction/pointing';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-point-tag { position: absolute; left: 0; top: 0; z-index: 6; display: flex; align-items: center; gap: 6px; max-width: 190px; min-height: 36px; box-sizing: border-box;
  padding: 4px 13px 4px 8px; border-radius: 999px; border: 3px solid #1e88e5; background: #fff; color: #2b2f3a; font: 800 14px/1.15 ${UI_FONT};
  box-shadow: 0 4px 12px rgba(0,40,80,.3); cursor: pointer; will-change: transform; touch-action: manipulation; }
.mooblox-point-tag:after { content: ''; position: absolute; left: 50%; bottom: -10px; transform: translateX(-50%); border: 7px solid transparent; border-bottom: 0; border-top-color: #1e88e5; }
.mooblox-point-tag.next { border-color: #ff9a2e; }
.mooblox-point-tag.next:after { border-top-color: #ff9a2e; }
.mooblox-point-tag.next svg { fill: #ff9a2e; }
.mooblox-point-tag.left:after, .mooblox-point-tag.right:after { bottom: auto; top: 50%; border: 7px solid transparent; transform: translateY(-50%); }
.mooblox-point-tag.left:after { left: -10px; border-left: 0; border-right-color: #ff9a2e; }
.mooblox-point-tag.right:after { left: auto; right: -10px; border-right: 0; border-left-color: #ff9a2e; }
@media (hover: hover) { .mooblox-point-tag:hover { background: #1e88e5; color: #fff; }
  .mooblox-point-tag:hover svg { fill: #fff; } }
.mooblox-point-tag[hidden] { display: none; }
.mooblox-point-tag svg { flex: none; width: 18px; height: 18px; fill: #1e88e5; }
.mooblox-point-tag span { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; text-align: left; }
@media (pointer: coarse) { .mooblox-point-tag { min-height: 44px; max-width: 160px; } }
`;
/** A pointing hand. */
const HAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2.5a1.8 1.8 0 0 1 3.6 0V10l5.6 1.2a2.6 2.6 0 0 1 2 3l-.8 4.6a4 4 0 0 1-4 3.2h-4.2a4 4 0 0 1-3-1.4L3.4 15a1.7 1.7 0 0 1 2.4-2.3L9 15z"/></svg>';
/** Tags at once on a wide and on a narrow view. */
const MOST = { wide: 5, narrow: 3 } as const;
/** Least gap (px) between a tag and the view's edge, room for its arrow. */
const EDGE = 14;
/** Right beside something (m) its prompt names it already. */
const BESIDE = 4;
/** A tag the HUD or another tag covers hangs lower: tried this much (px) at a time, down to clear of a notice card on a phone. */
const DROP = { step: 24, most: 192 } as const;
/** HUD the tags keep off. */
const HUD =
  '.mooblox-prompt, .mooblox-look-tip, .mooblox-sea-hud .tools button, .mooblox-sea-hud .count, .mooblox-sea-hud .toast.on, .mooblox-stick, .mooblox-jump, .mooblox-next .strip, .mooblox-next .flag, .mooblox-hud-book, .mooblox-hud-avatar, .mooblox-hud-hub, .mooblox-hud-rewards, .mooblox-sound, .mooblox-unlock.is-on, .mooblox-collect-toast.is-on';

interface Rect {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}

const over = (a: Rect, b: Rect): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** Half a tag's width (px), near enough to lay the tags out before they are drawn. */
const halfOf = (t: PointTarget): number => Math.min(95, 24 + t.name.length * 4);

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
      el.innerHTML = `${HAND}<span></span>`;
      const tag = { el, text: el.querySelector('span')!, target: null as PointTarget | null, drop: 0, half: 0 };
      el.addEventListener('click', () => tag.target && use(tag.target));
      host.append(el);
      this.tags.push(tag);
    }
  }

  get shown(): readonly string[] {
    return this.tags.flatMap((t) => (t.target ? [t.target.name] : []));
  }

  /** Chooses the targets to tag: in range of `at`, on screen, clear of the HUD, of nearer tags and of any nearer body (`covered` at a spot in px). */
  pick(targets: readonly PointTarget[], at: { readonly x: number; readonly z: number }, covered: (t: PointTarget, x: number, y: number) => boolean): void {
    const w = this.host.clientWidth;
    const most = w < 700 ? MOST.narrow : MOST.wide;
    const far = (t: PointTarget): number => Math.hypot(t.x - at.x, t.z - at.z);
    const taken: Rect[] = targets.length
      ? [...document.querySelectorAll(HUD)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))
      : [];
    const want = targets.filter((t) => far(t) < t.range && (t.next || far(t) > BESIDE)).sort((a, b) => Number(!!b.next) - Number(!!a.next) || far(a) - far(b));
    const chosen: { t: PointTarget; drop: number }[] = [];
    for (const t of want) {
      if (chosen.length === most) break;
      const half = halfOf(t);
      const s = this.place(t, half);
      if (!s) continue;
      const box = (drop: number): Rect => ({ l: s.x - half, t: s.y + drop - 52, r: s.x + half, b: s.y + drop });
      const fits = (d: number): boolean => s.y + d > 52 && s.y + d < this.host.clientHeight && !taken.some((r) => over(r, box(d)));
      let drop = 0;
      while (drop <= DROP.most && !fits(drop)) drop += DROP.step;
      if (drop > DROP.most || (!t.next && covered(t, s.x, s.y + drop - 26))) continue;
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
      tag.el.style.transform = s ? `translate(${s.x.toFixed(1)}px, ${(s.y + tag.drop - 10).toFixed(1)}px) translate(-50%, -100%)` : 'translate(-999px, 0)';
    }
  }

  private set(tag: (typeof this.tags)[number], c: { t: PointTarget; drop: number } | null): void {
    const t = c?.t ?? null;
    tag.el.classList.toggle('next', !!t?.next);
    if (!!t === tag.el.hidden) tag.el.hidden = !t;
    if (t && (tag.text.textContent !== t.name || !tag.half)) {
      tag.text.textContent = t.name;
      tag.half = tag.el.offsetWidth / 2;
    }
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
