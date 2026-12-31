import { Vector3, type PerspectiveCamera } from 'three';
import type { PointTarget } from '../interaction/pointing';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-point-tag { position: absolute; left: 0; top: 0; z-index: 6; width: 44px; height: 44px; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; will-change: transform; touch-action: manipulation; }
.mooblox-point-tag[hidden] { display: none; }
.mooblox-point-tag.still { pointer-events: none; }
.mooblox-point-tag i { position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 4px rgba(28,43,69,.38); transition: transform .15s; }
/* A name is plain writing in the air, never a box: only what is a button looks like one. */
.mooblox-point-tag span { position: absolute; left: 50%; bottom: 36px; transform: translateX(-50%); width: max-content; max-width: 170px; text-align: center; font: 900 15px/1.15 ${UI_FONT}; color: #fff;
  -webkit-text-stroke: 4px rgba(28,43,69,.85); paint-order: stroke fill; pointer-events: none; opacity: 0; transition: opacity .15s; }
.mooblox-point-tag.named span { opacity: 1; }
.mooblox-point-tag.next span { bottom: 54px; }
.mooblox-point-tag.next i { width: 30px; height: 30px; margin: -26px -15px 0; border-radius: 50% 50% 0 50%; transform: rotate(45deg); background: #ffb224; border: 4px solid #fff; box-sizing: border-box; box-shadow: 0 3px 8px rgba(28,43,69,.4); }
.mooblox-point-tag.next i { animation: mooblox-point-bob 1.6s ease-in-out infinite; }
@keyframes mooblox-point-bob { 50% { translate: 0 -8px; } }
@media (prefers-reduced-motion: reduce) { .mooblox-point-tag.next i { animation: none; } }
.mooblox-point-tag.next.left i { margin: -15px; transform: rotate(135deg); }
.mooblox-point-tag.next.right i { margin: -15px; transform: rotate(-45deg); }
.mooblox-point-tag.left span, .mooblox-point-tag.right span { display: none; }
@media (hover: hover) { .mooblox-point-tag:not(.still):hover span { opacity: 1; } .mooblox-point-tag:not(.next):hover i { transform: scale(1.35); } }
`;
/** Dots at once on a wide and on a narrow view. */
const MOST = { wide: 5, narrow: 3 } as const;
/** Half a dot's button (px), and the least gap between it and the view's edge. */
const HALF = 22;
const EDGE = 6;
/** Right beside something (m) its own button names it already. */
const BESIDE = 4;
/** The pin hangs lower where the screen's own things cover it: tried this much (px) at a time, down to clear of a notice card on a phone. A covered dot waits. */
const DROP = { step: 24, most: 192 } as const;
/** A name's line height (px), its widest, and roughly a letter's width. */
const NAME = { line: 18, most: 170, letter: 8.5, lift: 14, pinned: 32 } as const;
/** What is on the screen already, which the dots keep off. */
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

/** Which names show, and whether the dots take a click. */
export interface TagRules {
  /** The keys of the pin's target and of the one under the pointer, if any. */
  readonly next: string | null;
  readonly hover: string | null;
  /** The nearest one is named (no pointer to ask with). */
  readonly nearest: boolean;
  /** No names but the pin's, and nothing to click (Only WASD). */
  readonly still: boolean;
  /** Signs in the world no name and no pin may cover. */
  readonly signs: readonly Rect[];
}

/** Dots over what can be used, the nearest first, and a pin where the mark or the guide leads; each is a button that goes there and uses it. */
export class PointTags {
  private readonly tags: { el: HTMLButtonElement; text: HTMLElement; target: PointTarget | null; drop: number; x: number; y: number }[] = [];
  private readonly p = new Vector3();
  private next: string | null = null;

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
      const tag = { el, text: el.querySelector('span')!, target: null as PointTarget | null, drop: 0, x: NaN, y: 0 };
      el.addEventListener('click', () => tag.target && use(tag.target));
      host.append(el);
      this.tags.push(tag);
    }
  }

  get shown(): readonly string[] {
    return this.tags.flatMap((t) => (t.target ? [t.target.name] : []));
  }

  /** Chooses the targets to dot: in range of `at`, on screen, clear of the HUD, of nearer dots and of any nearer body (`covered` at a spot in px). */
  pick(targets: readonly PointTarget[], at: { readonly x: number; readonly z: number }, rules: TagRules, covered: (t: PointTarget, x: number, y: number) => boolean): void {
    this.next = rules.next;
    const most = this.host.clientWidth < 700 ? MOST.narrow : MOST.wide;
    const far = (t: PointTarget): number => Math.hypot(t.x - at.x, t.z - at.z);
    const first = (t: PointTarget): number => (t.key === rules.next ? 2 : t.key === rules.hover ? 1 : 0);
    const taken: Rect[] = targets.length
      ? [...document.querySelectorAll(HUD)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))
      : [];
    const want = targets.filter((t) => far(t) > BESIDE && (t.key === rules.next || far(t) < t.range)).sort((a, b) => first(b) - first(a) || far(a) - far(b));
    const chosen: { t: PointTarget; drop: number; x: number; y: number }[] = [];
    for (const t of want) {
      if (chosen.length === most) break;
      const s = this.place(t);
      if (!s) continue;
      const { x, y } = s;
      const next = t.key === rules.next;
      const box = (drop: number): Rect => ({ l: x - HALF, t: y + drop - (next ? HALF + 12 : HALF), r: x + HALF, b: y + drop + HALF });
      const fits = (d: number): boolean => y + d > HALF && y + d < this.host.clientHeight && !(next ? [...taken, ...rules.signs] : taken).some((r) => over(r, box(d)));
      const lowest = next ? DROP.most : 0;
      let drop = 0;
      while (drop <= lowest && !fits(drop)) drop += DROP.step;
      if (drop > lowest || (!next && covered(t, x, y))) continue;
      taken.push(box(drop));
      chosen.push({ t, drop, x, y });
    }
    const named = this.names(rules.still ? chosen.filter((c) => c.t.key === rules.next) : chosen, rules, [...taken, ...rules.signs], far);
    // A dot keeps its element while its target stays, so a click never lands on a swapped one.
    for (const tag of this.tags) {
      const key = tag.target?.key;
      const i = chosen.findIndex((c) => c.t.key === key);
      this.set(tag, i < 0 ? null : chosen.splice(i, 1)[0]!);
    }
    for (const tag of this.tags) if (!tag.target && chosen.length) this.set(tag, chosen.shift()!);
    for (const { el, target } of this.tags) {
      el.classList.toggle('next', target !== null && target.key === rules.next);
      el.classList.toggle('named', target !== null && named.has(target.key));
      el.classList.toggle('still', rules.still);
    }
  }

  /** The target whose dot is at (x, y) in the view (px). */
  at(x: number, y: number): PointTarget | null {
    return this.tags.find((t) => t.target && Math.abs(t.x - x) < HALF && Math.abs(t.y - y) < HALF)?.target ?? null;
  }

  /** Moves the dots with the view; call once per frame. */
  update(): void {
    for (const tag of this.tags) {
      if (!tag.target) continue;
      const s = this.place(tag.target);
      tag.x = s ? s.x : NaN;
      tag.y = s ? s.y + tag.drop : 0;
      tag.el.classList.toggle('left', s?.z === -1);
      tag.el.classList.toggle('right', s?.z === 1);
      tag.el.style.transform = s ? `translate(${s.x.toFixed(1)}px, ${(s.y + tag.drop).toFixed(1)}px) translate(-50%, -50%)` : 'translate(-999px, 0)';
    }
  }

  /** The dots whose name is written out: the pin, the one under the pointer, choices to make, and the nearest for a finger; each only where it covers nothing. */
  private names(chosen: readonly { t: PointTarget; drop: number; x: number; y: number }[], rules: TagRules, keep: readonly Rect[], far: (t: PointTarget) => number): Set<string> {
    const out = new Set<string>();
    const rest = chosen.filter((c) => c.t.key !== rules.next);
    const nearest = rules.nearest ? rest.reduce<(typeof rest)[number] | null>((a, c) => (!a || far(c.t) < far(a.t) ? c : a), null) : null;
    const written: Rect[] = [];
    for (const c of chosen) {
      const next = c.t.key === rules.next;
      const asked = c.t.key === rules.hover;
      if (!asked && !next && !c.t.named && c !== nearest) continue;
      const long = c.t.name.length * NAME.letter;
      const half = Math.min(NAME.most, long) / 2;
      const foot = c.y - (next ? NAME.pinned : NAME.lift);
      const box = { l: c.x - half, t: foot - NAME.line * Math.ceil(long / NAME.most), r: c.x + half, b: foot };
      const own = { l: c.x - HALF, t: c.y - HALF, r: c.x + HALF, b: c.y + HALF };
      if (!asked && (box.l < 0 || box.r > this.host.clientWidth || [...keep, ...written].some((r) => over(r, box) && !(r.l === own.l && r.b === own.b)))) continue;
      written.push(box);
      out.add(c.t.key);
    }
    return out;
  }

  private set(tag: (typeof this.tags)[number], c: { t: PointTarget; drop: number } | null): void {
    const t = c?.t ?? null;
    if (!!t === tag.el.hidden) tag.el.hidden = !t;
    if (t && tag.text.textContent !== t.name) {
      tag.text.textContent = t.name;
      tag.el.setAttribute('aria-label', t.name);
    }
    tag.target = t;
    tag.drop = c?.drop ?? 0;
  }

  /** Where the target's dot stands on screen (px); null out of view, but the pin waits at the edge its target is past (`z` -1 left, 1 right). */
  private place(t: PointTarget): Vector3 | null {
    const [w, h] = [this.host.clientWidth, this.host.clientHeight];
    const p = this.p.set(t.x, t.tagY, t.z).project(this.camera);
    const behind = p.z >= 1;
    const x = behind ? -p.x : p.x;
    const side = behind || Math.abs(x) > 1 ? Math.sign(x) || 1 : 0;
    if (side && t.key !== this.next) return null;
    const inset = HALF + EDGE;
    const sx = side ? (side < 0 ? inset : w - inset) : Math.min(w - inset, Math.max(inset, ((x + 1) / 2) * w));
    return p.set(sx, side ? h * 0.42 : ((1 - p.y) / 2) * h, side);
  }
}
