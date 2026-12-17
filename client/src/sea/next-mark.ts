import { injectStyle, UI_FONT } from '../ui/style';
import { iconSvg } from './sea-icons';
import { MarkSteady } from './mark-steady';

const CSS = `
.mooblox-next { position: absolute; left: 50%; top: max(10px, env(safe-area-inset-top)); transform: translateX(-50%); width: min(440px, calc(100% - 700px));
  z-index: 9; pointer-events: none; font: 800 14px ${UI_FONT}; color: #2b2f3a; }
.mooblox-next .strip { position: relative; height: 34px; border-radius: 12px; border: 3px solid #fff; background: rgba(255, 250, 238, .94);
  box-shadow: 0 3px 10px rgba(0,40,80,.25); overflow: hidden; }
.mooblox-next canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.mooblox-next .bow { position: absolute; left: 50%; top: -3px; width: 0; height: 0; transform: translateX(-50%);
  border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid #2b2f3a; }
.mooblox-next .flag { position: absolute; top: 36px; transform: translateX(-50%); display: flex; align-items: center; gap: 5px; white-space: nowrap;
  padding: 3px 10px 3px 5px; border-radius: 999px; border: 3px solid #fff; background: #ff9a2e; color: #fff; box-shadow: 0 3px 10px rgba(0,40,80,.25);
  transition: background .3s, box-shadow .3s; }
.mooblox-next .flag:before { content: ''; position: absolute; left: 50%; top: -11px; width: 3px; height: 9px; background: #ff9a2e; transform: translateX(-50%); }
.mooblox-next .flag.edge:before { display: none; }
.mooblox-next .flag svg { width: 20px; height: 20px; flex: none; }
.mooblox-next .flag small { font-weight: 700; opacity: .9; }
.mooblox-next .flag .arrow { font-size: 13px; }
.mooblox-next .flag.ahead { background: #2fbf4a; box-shadow: 0 0 0 4px rgba(47,191,74,.25), 0 3px 10px rgba(0,40,80,.25); }
.mooblox-next .flag.ahead:before { background: #2fbf4a; }
.mooblox-next .flag.own { background: #2fa39a; }
.mooblox-next .flag.own:before { background: #2fa39a; }
.mooblox-next .flag.own.ahead { background: #2fbf4a; }
.mooblox-next .flag.free:before { display: none; }
.mooblox-next .clear { position: absolute; right: 3px; top: 3px; width: 28px; height: 28px; border-radius: 50%; border: 0; background: #2fa39a; color: #fff;
  font: 900 15px ${UI_FONT}; cursor: pointer; pointer-events: auto; box-shadow: 0 2px 6px rgba(0,40,80,.25); }
.mooblox-next .clear:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-next[hidden], .mooblox-next .clear[hidden] { display: none; }
.mooblox-next-tag { position: absolute; z-index: 7; transform: translate(-50%, -100%); pointer-events: none; display: flex; flex-direction: column; align-items: center;
  font: 900 15px ${UI_FONT}; color: #fff; text-shadow: 0 2px 3px rgba(0,30,60,.55); transition: opacity .3s; }
.mooblox-next-tag span { padding: 2px 10px; border-radius: 999px; background: rgba(232, 102, 31, .88); border: 2px solid #fff; }
.mooblox-next-tag i { width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid #fff; margin-top: 2px; }
.mooblox-next-tag.below { transform: translateX(-50%); flex-direction: column-reverse; }
.mooblox-next-tag.below i { border-top: 0; border-bottom: 9px solid #fff; margin: 0 0 2px; }
@media (max-width: 980px) { .mooblox-next { top: calc(max(10px, env(safe-area-inset-top)) + 52px); width: min(440px, calc(100% - 24px)); } }
@media (max-width: 560px) { .mooblox-next { top: calc(max(10px, env(safe-area-inset-top)) + 74px); width: calc(100% - 24px); } }
.mooblox-at-sea .mooblox-next { top: calc(max(12px, env(safe-area-inset-top)) + 72px); width: min(440px, calc(100% - 760px)); }
@media (max-width: 980px) { .mooblox-at-sea .mooblox-next { top: calc(max(12px, env(safe-area-inset-top)) + 172px); width: calc(100% - 24px); } }
`;

/** Half the compass ribbon's span either side of the bow (rad). */
const HALF = Math.PI / 2;
const POINTS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
/** The HUD boxes the island tag must never sit under (T2700). */
const KEEP_OUT = '.mooblox-next .strip, .mooblox-next .flag, .mooblox-sea-hud .tools button, .mooblox-sea-hud .count, .mooblox-hud-rewards, .mooblox-hud-book, .mooblox-hud-avatar, .mooblox-sound';
/** Gap kept from a HUD box, the extra clear room needed to go back above (no flicker on the swell), and how far the tag may hang below its island (px). */
const TAG = { gap: 4, back: 12, drop: 140 } as const;

/** A screen box (px). */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Where the island tag goes for an island at `at`: over it (its foot on the spot) when clear of every `keep` box, else hung
 * below the lowest box in its way (`below`, its top at `y`); null when that is more than TAG.drop px under the island.
 */
export function placeTag(at: { x: number; y: number }, size: { w: number; h: number }, keep: readonly Box[], wasBelow: boolean): { x: number; y: number; below: boolean } | null {
  const left = at.x - size.w / 2;
  const blocker = (y: number, pad: number): Box | undefined =>
    keep.find((r) => left < r.x + r.w + pad && r.x - pad < left + size.w && y < r.y + r.h + pad && r.y - pad < y + size.h);
  if (!blocker(at.y - size.h, wasBelow ? TAG.back : 0)) return { x: at.x, y: at.y, below: false };
  let y = at.y;
  for (let r = blocker(y, TAG.gap); r; r = blocker(y, TAG.gap)) {
    y = r.y + r.h + TAG.gap;
    if (y - at.y > TAG.drop) return null;
  }
  return { x: at.x, y, below: true };
}

/**
 * Where a bearing `d` rad off the bow (positive = to the left, as seen from behind) sits on a ribbon `width` px wide showing
 * `half` rad either side: its x, clamped `pad` px inside the ends, and which end it is pinned to when off the ribbon.
 */
export function markPlace(d: number, half: number, width: number, pad: number): { x: number; edge: -1 | 0 | 1 } {
  const a = Math.atan2(Math.sin(d), Math.cos(d));
  const x = width / 2 - (a / half) * (width / 2);
  if (x < pad) return { x: pad, edge: -1 };
  if (x > width - pad) return { x: width - pad, edge: 1 };
  return { x, edge: 0 };
}

/** What the mark points at: its bearing (yaw convention; null = beyond this sea, name only), name, distance and here radius (m); `own` = the student's mark. */
export interface MarkTarget {
  readonly bearing: number | null;
  readonly name: string;
  readonly metres: number;
  readonly near?: number;
  readonly own?: boolean;
}

/** Whether the compass shows: always afloat, on foot only with something to point at. */
export function compassShown(walking: boolean, target: MarkTarget | null): boolean {
  return !walking || target !== null;
}

/**
 * The compass: a ribbon (ticks, the eight points, the bow notch) and a pennant with the target's name and distance that rides
 * the ribbon at its bearing, pins to an end with an arrow when behind, and turns green dead ahead: teal for the student's own
 * mark (with a clear button), orange for the guide's Next; plus a small tag over the target's port in the 3D view while it is far.
 */
export class NextMark {
  readonly element: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private readonly flag: HTMLElement;
  private readonly tagEl: HTMLElement;
  private readonly tagText: HTMLElement;
  private readonly clear: HTMLButtonElement;
  private drawn = { heading: NaN, w: 0 };
  private flagKey = '';
  private readonly steady = new MarkSteady();
  private last = 0;

  constructor(host: HTMLElement, onClear: () => void = () => undefined, clearLabel = 'Clear mark') {
    injectStyle('mooblox-next-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-next';
    const strip = document.createElement('div');
    strip.className = 'strip';
    const bow = document.createElement('div');
    bow.className = 'bow';
    this.clear = document.createElement('button');
    this.clear.type = 'button';
    this.clear.className = 'clear';
    this.clear.textContent = '✕';
    this.clear.hidden = true;
    this.clear.setAttribute('aria-label', clearLabel);
    this.clear.title = clearLabel;
    this.clear.addEventListener('click', (e) => {
      e.stopPropagation();
      onClear();
    });
    strip.append(this.canvas, bow, this.clear);
    this.flag = document.createElement('div');
    this.flag.className = 'flag';
    this.flag.setAttribute('role', 'status');
    this.element.append(strip, this.flag);
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'mooblox-next-tag';
    this.tagText = document.createElement('span');
    this.tagEl.append(this.tagText, document.createElement('i'));
    host.append(this.element, this.tagEl);
  }

  /** Bow heading (yaw), the target (null hides the pennant), the tag's screen spot over its port (null hides it), and whether the kid is on foot. */
  update(heading: number, target: MarkTarget | null, tag: { x: number; y: number; name: string } | null, walking = false): void {
    const shown = compassShown(walking, target);
    if (this.element.hidden === shown) this.element.hidden = !shown;
    this.clear.hidden = !target?.own;
    const w = this.element.clientWidth;
    this.drawStrip(heading, w);
    this.flag.hidden = target === null;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!target || target.bearing === null) this.steady.reset();
    if (target) {
      const s = target.bearing === null ? null : this.steady.step(dt, { ...target, bearing: target.bearing }, heading, HALF);
      const key = `${target.name}|${target.own}|${s ? `${s.metres}|${s.edge}|${s.ahead}|${s.here}` : 'free'}`;
      if (key !== this.flagKey) {
        this.flagKey = key;
        const arrow = s && s.edge < 0 ? '<b class="arrow">◀</b>' : '';
        const after = s && s.edge > 0 ? '<b class="arrow">▶</b>' : '';
        const m = !s ? '' : s.here ? 'here!' : s.metres < 1000 ? `${s.metres} m` : `${(s.metres / 1000).toFixed(1)} km`;
        this.flag.innerHTML = `${arrow}${iconSvg('pennant')}<span>${escape(target.name)}</span>${m ? `<small>${m}</small>` : ''}${after}`;
        this.flag.classList.toggle('edge', !!s && s.edge !== 0);
        this.flag.classList.toggle('ahead', !!s?.ahead);
        this.flag.classList.toggle('own', !!target.own);
        this.flag.classList.toggle('free', !s);
      }
      const fw = this.flag.offsetWidth;
      const at = !s ? w / 2 : s.edge === 0 ? markPlace(s.off, HALF, w, 0).x : s.edge < 0 ? 0 : w;
      const x = Math.max(fw / 2, Math.min(w - fw / 2, at));
      this.flag.style.left = `${x}px`;
    }
    if (tag && this.tagText.textContent !== tag.name) this.tagText.textContent = tag.name;
    const at = tag ? placeTag(tag, { w: this.tagEl.offsetWidth, h: this.tagEl.offsetHeight }, this.keepOut(), this.tagEl.classList.contains('below')) : null;
    this.tagEl.style.opacity = at ? '1' : '0';
    if (at) {
      this.tagEl.classList.toggle('below', at.below);
      this.tagEl.style.left = `${at.x}px`;
      this.tagEl.style.top = `${at.y}px`;
    }
  }

  /** The shown HUD boxes, in the tag's coordinates. */
  private keepOut(): Box[] {
    const o = (this.tagEl.offsetParent ?? document.body).getBoundingClientRect();
    const boxes: Box[] = [];
    for (const el of document.querySelectorAll(KEEP_OUT)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) boxes.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    return boxes;
  }

  private drawStrip(heading: number, cssW: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cssW * dpr);
    if (w === this.drawn.w && Math.abs(heading - this.drawn.heading) < 0.002) return;
    this.drawn = { heading, w };
    const h = Math.round(28 * dpr);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k < 72; k++) {
      const yaw = (k / 72) * Math.PI * 2;
      const p = markPlace(yaw - heading, HALF, w, -1);
      if (p.edge !== 0) continue;
      if (k % 9 === 0) {
        const name = POINTS[k / 9]!;
        ctx.font = `${name.length === 1 ? 900 : 800} ${Math.round((name.length === 1 ? 15 : 11) * dpr)}px ${UI_FONT}`;
        ctx.fillStyle = name === 'N' ? '#e23d2b' : name.length === 1 ? '#2b2f3a' : '#6b7280';
        ctx.fillText(name, p.x, h / 2 + dpr);
      } else {
        const major = k % 3 === 0;
        ctx.fillStyle = major ? 'rgba(43, 47, 58, .45)' : 'rgba(43, 47, 58, .22)';
        const th = (major ? 9 : 5) * dpr;
        ctx.fillRect(p.x - dpr * 0.75, h - th - 2 * dpr, 1.5 * dpr, th);
      }
    }
  }
}

function escape(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
