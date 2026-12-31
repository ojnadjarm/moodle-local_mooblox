import { decodeMark, encodeMark, type Destination } from '../domain/destination';
import { injectStyle, UI_FONT } from '../ui/style';
import { drawIsland, drawShallows, type DrawnIsland } from './chart-islands';
import { cross, drawBoat, drawPin, drawPort, drawRibbon, drawRose, lighthouse, ribbonBox, seenSight, unknownSight, type DrawnPort } from './chart-marks';
import { chartType, INK, islandLabel, type ChartType } from './chart-ink';
import { chartLayout, chartWay, freeSpot, hitAt, hitsCircle, placeLabels, spread, type Box, type ChartLayout, type Pt } from './chart-plan';
import { portDiscs, portOf } from './chart-room';
import { corners, drawLegend, drawNeatline, paintSheet } from './chart-sheet';
import { chartWords, cup, drawWorldPaper, flagColour as flagColourOf, markFlag, MARK_TEAL, padlock, ring, type ChartHit, type ChartLink, type ChartWords, type WorldDrawn } from './chart-world';
import type { PathStop } from './course-path';
import { drawIcon } from './sea-icons';
import { bearingFrom, named, search, type ChartWorld } from './world-chart-plan';

const CSS = `
.mooblox-sea-map { position: absolute; z-index: 18; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(94vw, max(1180px, 60vw)); height: min(calc(100% - 110px), max(860px, 76vh)); border-radius: 22px; border: 5px solid #fff;
  background: ${INK.paper}; box-shadow: 0 14px 40px rgba(0,40,80,.42); overflow: hidden; }
.mooblox-sea-map[hidden] { display: none; }
.mooblox-sea-map canvas { width: 100%; height: 100%; display: block; }
.mooblox-sea-map button { position: absolute; right: 10px; top: 10px; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff;
  background: #b3261e; color: #fff; font: 900 18px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.25); }
.mooblox-sea-map button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-sea-map .mooblox-chart-bar { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); display: flex; gap: 8px; align-items: flex-end;
  width: max-content; max-width: calc(100% - 24px); }
.mooblox-sea-map .mooblox-chart-bar[hidden], .mooblox-sea-map .mooblox-chart-find[hidden], .mooblox-sea-map .mooblox-chart-card[hidden] { display: none; }
.mooblox-sea-map .mooblox-chart-levels { display: flex; flex: none; border-radius: 999px; border: 3px solid #fff; background: #fff; box-shadow: 0 3px 0 rgba(0,0,0,.2); }
.mooblox-sea-map .mooblox-chart-levels button, .mooblox-sea-map .mooblox-chart-card button, .mooblox-sea-map .mooblox-chart-list button {
  position: static; width: auto; height: auto; min-height: 40px; border: 0; box-shadow: none; border-radius: 999px; padding: 0 16px;
  font: 800 15px ${UI_FONT}; background: transparent; color: #1e4f8a; }
.mooblox-sea-map .mooblox-chart-levels button[aria-pressed="true"] { background: #1e4f8a; color: #fff; }
.mooblox-sea-map .mooblox-chart-find { position: relative; flex: 1 1 220px; min-width: 0; }
.mooblox-sea-map .mooblox-chart-find input { box-sizing: border-box; width: 100%; min-height: 46px; padding: 0 16px; border-radius: 999px; border: 3px solid #fff;
  background: #fffaf0; font: 800 15px ${UI_FONT}; color: ${INK.ink}; box-shadow: 0 3px 0 rgba(0,0,0,.2); }
.mooblox-sea-map .mooblox-chart-find input:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-sea-map .mooblox-chart-list { position: absolute; left: 0; right: 0; bottom: calc(100% + 6px); max-height: min(46vh, 320px); overflow-y: auto;
  border-radius: 16px; border: 3px solid #fff; background: rgba(250, 244, 228, .98); box-shadow: 0 6px 18px rgba(60,40,20,.25); }
.mooblox-sea-map .mooblox-chart-list:empty { display: none; }
.mooblox-sea-map .mooblox-chart-list button { display: flex; align-items: center; gap: 8px; width: 100%; border-radius: 0; text-align: left; color: ${INK.ink}; }
.mooblox-sea-map .mooblox-chart-list button + button { border-top: 1px solid rgba(90, 74, 54, .18); }
.mooblox-sea-map .mooblox-chart-list p { margin: 0; padding: 10px 16px; font: 800 15px ${UI_FONT}; color: ${INK.inkSoft}; }
.mooblox-sea-map .mooblox-chart-list i { flex: none; width: 12px; height: 12px; border-radius: 50%; border: 2px solid rgba(43,47,58,.6); }
.mooblox-sea-map .mooblox-chart-list small { margin-left: auto; color: ${INK.inkSoft}; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 45%; }
.mooblox-sea-map .mooblox-chart-card { position: absolute; z-index: 1; box-sizing: border-box; width: min(300px, calc(100% - 24px)); max-height: calc(100% - 90px); overflow-y: auto;
  padding: 12px 14px; border-radius: 16px; border: 3px solid #fff; background: rgba(250, 244, 228, .98); box-shadow: 0 8px 22px rgba(60,40,20,.3);
  font: 800 15px/1.3 ${UI_FONT}; color: ${INK.ink}; }
.mooblox-sea-map .mooblox-chart-card h3 { margin: 0 34px 4px 0; font: 900 18px/1.2 ${UI_FONT}; }
.mooblox-sea-map .mooblox-chart-card p { margin: 0 0 6px; }
.mooblox-sea-map .mooblox-chart-card p.on { color: ${MARK_TEAL}; }
.mooblox-sea-map .mooblox-chart-card p.no { color: ${INK.redDark}; }
.mooblox-sea-map .mooblox-chart-card .unmark { margin: 0 0 6px; border: 2px solid ${MARK_TEAL}; color: ${MARK_TEAL}; background: #fff; }
.mooblox-sea-map .mooblox-chart-card .x { position: absolute; right: 6px; top: 6px; min-height: 32px; width: 32px; padding: 0; color: ${INK.inkSoft}; }
.mooblox-sea-map .mooblox-chart-card ul { list-style: none; margin: 6px 0 0; padding: 0; }
.mooblox-sea-map .mooblox-chart-card li button { display: flex; align-items: center; gap: 8px; width: 100%; border-radius: 12px; padding: 0 10px; text-align: left; color: ${INK.ink}; }
.mooblox-sea-map .mooblox-chart-card li button[aria-pressed="true"] { background: ${MARK_TEAL}; color: #fff; }
.mooblox-sea-map .mooblox-chart-card li button.done:after { content: '✓'; margin-left: auto; color: #3c8d3a; }
.mooblox-sea-map .mooblox-chart-card li button.locked { color: ${INK.inkSoft}; }
@media (max-width: 520px) { .mooblox-sea-map .mooblox-chart-levels button { padding: 0 12px; font-size: 14px; } }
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
  /** Its section (null for none) and activities, for marking from the chart. */
  readonly section: number | null;
  readonly activities: readonly { readonly id: number; readonly name: string; readonly done: boolean; readonly open: boolean }[];
}

/** What the chart draws. */
export interface MapState {
  readonly title: string;
  readonly islands: readonly MapIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly afloat: boolean;
  readonly colours: { readonly hull: number; readonly sail: number };
  readonly next: number | null;
  /** Where the way to a port starts (m), the island it ends at (the mark's when it is the student's own, else Next's), and where the boat has sailed this visit. */
  readonly routeFrom: { readonly x: number; readonly z: number } | null;
  readonly routeTo: { readonly island: number; readonly own: boolean } | null;
  readonly track: readonly { x: number; z: number }[];
  readonly currents: readonly (readonly { x: number; z: number }[])[];
  readonly treasures: readonly { readonly x: number; readonly z: number; readonly claimed: boolean }[];
  readonly sights: readonly { readonly x: number; readonly z: number; readonly name: string; readonly seen: boolean }[];
  /** The course's section path in Path flow's order; [] without a guided flow. */
  readonly path: readonly PathStop[];
}

/** An island as laid out on the canvas: its drawing, its port's rim point and axes, and the drawn port's parts. */
interface Shown {
  readonly isl: DrawnIsland;
  readonly rim: Pt;
  readonly out: Pt;
  readonly right: Pt;
  readonly port: DrawnPort;
}

/** The section path's dots by the state of the island they lead to. */
const PATH_INK: Record<PathStop['state'], string> = { open: 'rgba(43, 47, 58, 0.7)', done: '#d9a21c', locked: 'rgba(130, 126, 116, 0.7)' };
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
/** A tap: at most this long (ms) and this far (px) between press and release. */
const TAP = { ms: 450, px: 10 } as const;

/** An unlock the chart plays once its level is drawn: an island of this course or a course on the World. */
export type ChartReveal = { readonly kind: 'island'; readonly island: number } | { readonly kind: 'course'; readonly course: number };
/** The reveal's beats (s): the padlock flies off, the gold path draws in after it, the glow fades out. */
const REVEAL = { lock: 0.8, start: 0.35, path: 1.4, end: 3 } as const;

/** Whether `dest` is the mark (the same place, however it was built). */
const isMark = (mark: Destination | null, dest: Destination): boolean => !!mark && encodeMark(mark) === encodeMark(decodeMark(encodeMark(dest)));

/** The sea chart (M): the course as an illustrated paper chart, and with a link the world level; paper and names cached, moving marks per frame; a tap marks. */
export class SeaMap {
  readonly element: HTMLElement;
  private readonly canvas = document.createElement('canvas');
  private readonly paper = document.createElement('canvas');
  private readonly ink = document.createElement('canvas');
  private paperKey = '';
  private at: ChartLayout['at'] = (x, y) => ({ x, y });
  private shown: Shown[] = [];
  private type: ChartType = chartType(560, 560);
  private dpr = 1;
  private isOpen = false;
  private shut: ReturnType<typeof setTimeout> | undefined;
  private fold: Animation | null = null;
  private level: 'course' | 'world';
  private readonly words: ChartWords;
  private hits: ChartHit[] = [];
  private world: { cw: ChartWorld; drawn: WorldDrawn } | null = null;
  private query = '';
  private found = new Set<number>();
  private focus: ChartHit | null = null;
  private reveals: { readonly r: ChartReveal; t0: number | null }[] = [];
  private hover: ChartHit | null = null;
  private last: MapState | null = null;
  private readonly bar: HTMLElement;
  private readonly levels: HTMLButtonElement[] = [];
  private readonly find: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly list: HTMLElement;
  private readonly card: HTMLElement;

  constructor(
    host: HTMLElement,
    private readonly onOpen: (open: boolean) => void = () => undefined,
    private readonly link: ChartLink | null = null,
    strings?: Readonly<Record<string, string>>,
  ) {
    injectStyle('mooblox-sea-map-style', CSS);
    this.words = { ...chartWords(strings), ...link?.words };
    this.level = link?.start ?? 'course';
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
    this.bar = document.createElement('div');
    this.bar.className = 'mooblox-chart-bar';
    this.bar.hidden = !link;
    const levels = document.createElement('div');
    levels.className = 'mooblox-chart-levels';
    for (const [lv, label] of [['world', this.words.world], ['course', link?.here === 'hub' ? link.hubName : this.words.course]] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset['level'] = lv;
      b.addEventListener('click', () => this.setLevel(lv));
      this.levels.push(b);
      levels.append(b);
    }
    this.find = document.createElement('div');
    this.find.className = 'mooblox-chart-find';
    this.input = document.createElement('input');
    this.input.type = 'search';
    this.input.placeholder = this.words.find;
    this.input.setAttribute('aria-label', this.words.find);
    this.list = document.createElement('div');
    this.list.className = 'mooblox-chart-list';
    this.find.append(this.list, this.input);
    this.input.addEventListener('input', () => this.search(this.input.value));
    this.input.addEventListener('keydown', (e) => {
      // Escape with nothing searched closes the chart.
      if (e.key === 'Escape' && !this.input.value) return;
      e.stopPropagation();
      if (e.key === 'Escape') this.search((this.input.value = ''));
    });
    this.bar.append(levels, this.find);
    this.card = document.createElement('div');
    this.card.className = 'mooblox-chart-card';
    this.card.hidden = true;
    this.element.append(this.canvas, close, this.bar, this.card);
    let down: { x: number; y: number; t: number } | null = null;
    this.canvas.addEventListener('pointerdown', (e) => (down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null));
    // A glyph under the mouse shows it can be tapped: a hand cursor and a ring.
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !this.link) return;
      const box = this.canvas.getBoundingClientRect();
      this.hover = hitAt(this.hits, (e.clientX - box.left) * this.dpr, (e.clientY - box.top) * this.dpr);
      this.canvas.style.cursor = this.hover ? 'pointer' : '';
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      this.canvas.style.cursor = '';
    });
    this.canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || performance.now() - d.t > TAP.ms || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP.px) return;
      const box = this.canvas.getBoundingClientRect();
      this.tapAt(e.clientX - box.left, e.clientY - box.top);
    });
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
    this.showCard(null);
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

  /** The level drawn now: the world only once its data is in. */
  get shownLevel(): 'course' | 'world' {
    return this.level === 'world' && this.link?.world() ? 'world' : 'course';
  }

  /** Plays an unlock the next time its level shows (at once when it shows now): the padlock flies off and the path draws to it in gold. */
  reveal(r: ChartReveal): void {
    this.reveals.push({ r, t0: null });
  }

  /** Reveals waiting or playing (probes). */
  get revealing(): number {
    return this.reveals.length;
  }

  setLevel(level: 'course' | 'world'): void {
    if (!this.link) return;
    this.level = level;
    this.paperKey = '';
    this.hover = null;
    this.showCard(null);
  }

  /** What a tap can land on now (device px), and what the world level drew (probes). */
  get probe() {
    const w = this.world;
    return {
      level: this.shownLevel,
      ready: !!this.link?.world(),
      mark: this.link?.mark() ?? null,
      dpr: this.dpr,
      hits: this.hits,
      found: [...this.found],
      card: this.card.hidden ? null : this.card.textContent,
      /** Places on the world level (the courses' stops). */
      stops: w?.cw.stops.length ?? 0,
      /** The bearing of a course on the drawn chart from the drawn harbour mouth (rad, the sea's convention). */
      bearing: (course: number): number | null => {
        const p = w?.drawn.stops.get(course);
        if (!w || !p) return null;
        // Canvas px are world metres scaled (x right, z down): the sea's bearing formula holds on the drawn points.
        return bearingFrom({ x: w.drawn.mouth.x, z: w.drawn.mouth.y, yaw: w.cw.mouth.yaw }, { x: p.x, z: p.y });
      },
      /** Whether the world level draws a route leg from course `a` to course `b`. */
      leg: (a: number, b: number): boolean => {
        const at = (c: number) => w?.cw.stops.find((s) => s.course === c);
        const [p, q] = [at(a), at(b)];
        return !!p && !!q && !!w?.cw.routes.some((r) => r.length === 2 && r[0]!.x === p.x && r[0]!.z === p.z && r[1]!.x === q.x && r[1]!.z === q.z);
      },
      tap: (x: number, y: number) => this.tapAt(x, y),
      search: (q: string) => this.search((this.input.value = q)),
    };
  }

  draw(s: MapState, t: number): void {
    if (!this.isOpen || this.element.hidden) return;
    this.last = s;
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
    const cw = this.shownLevel === 'world' ? this.link!.world() : null;
    this.syncBar(cw);
    const key = cw
      ? `world|${w}x${h}|${dpr}|${cw.stops.map((x) => x.state[0]).join('')}|${cw.routes.length}|${[...this.found].join(',')}`
      : `${w}x${h}|${dpr}|${s.title}|${s.next}|${s.islands.map((i) => `${+i.awake}${+i.lit}${i.found}`).join(',')}|${s.path.map((p) => `${p.island}${p.state[0]}`).join(',')}`;
    if (key !== this.paperKey) {
      this.paperKey = key;
      this.dpr = dpr;
      this.type = chartType(w / dpr, h / dpr);
      if (cw) this.drawWorld(cw, w, h);
      else {
        this.world = null;
        this.drawPaper(s, w, h);
      }
    }
    ctx.drawImage(this.paper, 0, 0);
    if (this.world) this.drawWorldLive(ctx, s, this.world, t);
    else this.drawLive(ctx, s, t);
    if (this.reveals.length) this.drawReveals(ctx, s, t);
  }

  /** The controls under the chart: the level toggle with a link, the course search on a world of over 10. */
  private syncBar(cw: ChartWorld | null): void {
    if (!this.link) return;
    const ready = !!this.link.world();
    const lv = this.shownLevel;
    for (const b of this.levels) {
      b.setAttribute('aria-pressed', String(b.dataset['level'] === lv));
      b.disabled = b.dataset['level'] === 'world' && !ready;
    }
    this.find.hidden = !cw || cw.stops.length <= 10;
  }

  /** Searches the world's courses: the found ones are named and ringed, and listed to tap. */
  private search(q: string): void {
    this.query = q;
    const cw = this.link?.world();
    this.list.replaceChildren();
    this.showCard(null);
    if (!cw) return;
    const mark = this.link!.mark();
    this.found = q.trim() ? new Set(search(cw.stops, q).map((x) => x.course)) : new Set();
    if (!q.trim()) return;
    const rows = search(cw.stops, q);
    if (!rows.length) {
      const p = document.createElement('p');
      p.textContent = this.words.none;
      this.list.append(p);
    }
    for (const st of rows) {
      const b = document.createElement('button');
      b.type = 'button';
      const dot = document.createElement('i');
      dot.style.background = st.state === 'done' ? INK.gold : st.state === 'locked' ? '#b9b4a8' : hex(flagColourOf(st.index));
      const name = document.createElement('span');
      name.textContent = st.name;
      b.append(dot, name);
      if (st.state === 'locked' || (mark?.kind === 'course' && mark.course === st.course)) {
        const note = document.createElement('small');
        note.textContent = st.state === 'locked' ? this.words.locked : this.words.mark;
        b.append(note);
      }
      b.addEventListener('click', () => {
        const hit = this.hits.find((x) => x.dest.kind === 'course' && x.dest.course === st.course);
        if (hit) this.tap(hit);
      });
      this.list.append(b);
    }
  }

  private tapAt(cssX: number, cssY: number): void {
    const hit = hitAt(this.hits, cssX * this.dpr, cssY * this.dpr);
    if (hit) this.tap(hit);
    else this.showCard(null);
  }

  /** A tap on a glyph marks it (a locked one says why), the marked one keeps it; its card names it, an island's lists its activities to mark. */
  private tap(hit: ChartHit): void {
    if (!this.link) return;
    this.list.replaceChildren();
    if (hit.here || this.link.reached?.(hit.dest)) {
      this.showCard(hit, this.words.here, '');
      return;
    }
    if (isMark(this.link.mark(), hit.dest)) {
      this.showCard(hit, this.words.mark, 'on');
      return;
    }
    const r = this.link.offer(hit.dest);
    if (r === null) return;
    this.showCard(hit, r ? `${this.words.cant}: ${r}` : this.words.marked, r ? 'no' : 'on');
  }

  private showCard(hit: ChartHit | null, line = '', tone = ''): void {
    this.focus = hit;
    this.card.hidden = !hit;
    if (!hit) return;
    const title = document.createElement('h3');
    title.textContent = hit.name;
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.textContent = '✕';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', () => this.showCard(null));
    const p = document.createElement('p');
    p.textContent = line;
    if (tone) p.className = tone;
    this.card.replaceChildren(x, title, p);
    const isl = hit.island === undefined ? null : this.last?.islands[hit.island];
    // The mark is cleared where it was placed: its glyph's card, or its island's card for a marked activity.
    const mark = this.link?.mark() ?? null;
    if (isMark(mark, hit.dest) || (isl && mark?.kind === 'activity' && mark.section === isl.section && mark.course === this.link!.here)) {
      const unmark = document.createElement('button');
      unmark.type = 'button';
      unmark.className = 'unmark';
      unmark.textContent = this.words.clear;
      unmark.addEventListener('click', () => {
        this.link!.clear();
        this.showCard(hit, this.words.cleared, '');
      });
      this.card.append(unmark);
    }
    if (isl && isl.section !== null && isl.activities.length && this.link && typeof this.link.here === 'number') {
      const course = this.link.here;
      const section = isl.section;
      const head = document.createElement('p');
      head.textContent = this.words.activities;
      const ul = document.createElement('ul');
      for (const a of isl.activities) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = a.name;
        b.className = a.done ? 'done' : a.open ? '' : 'locked';
        b.dataset['activity'] = String(a.id);
        if (mark?.kind === 'activity' && mark.activity === a.id) b.setAttribute('aria-pressed', 'true');
        b.addEventListener('click', () => {
          const r = this.link!.offer({ kind: 'activity', course, section, activity: a.id });
          if (r === null) return;
          if (!r) return this.showCard(hit, `${this.words.marked}: ${a.name}`, 'on');
          p.textContent = `${this.words.cant}: ${r}`;
          p.className = 'no';
        });
        li.append(b);
        ul.append(li);
      }
      this.card.append(head, ul);
    }
    // Beside the glyph, on the side with more room, inside the sheet.
    const W = this.element.clientWidth;
    const H = this.element.clientHeight;
    const gx = hit.x / this.dpr;
    const gy = hit.y / this.dpr;
    const cw = this.card.offsetWidth || 300;
    const ch = this.card.offsetHeight || 120;
    const r = hit.r / this.dpr + 10;
    const right = gx + r + cw < W - 12;
    const beside = right || gx - r - cw >= 12;
    // A narrow sheet (phone): no room beside it, so at the sheet's top or bottom edge, the one farther from it.
    const left = beside ? (right ? gx + r : gx - r - cw) : Math.max(12, (W - cw) / 2);
    const top = Math.max(60, Math.min(H - ch - 70, beside ? gy - ch / 2 : gy > H / 2 ? 0 : H));
    this.card.style.left = `${left}px`;
    this.card.style.top = `${top}px`;
  }

  /** Every island as drawn, with its port on the rim facing out. */
  private layout(s: MapState, discs: ChartLayout['discs'], u: number): Shown[] {
    return s.islands.map((isl, i) => {
      const locked = s.path.some((p) => p.island === i && p.state === 'locked');
      const { bearing, ...port } = portOf(isl, discs[i]!, u);
      return { isl: { ...discs[i]!, seed: i, awake: isl.awake && !locked, home: i === 0, port: bearing }, ...port };
    });
  }

  /** The controls bar's box on the canvas (device px), kept clear of the rose and key. */
  private reserve(w: number, h: number): Box | null {
    if (!this.link) return null;
    const bw = Math.min(w, 560 * this.dpr);
    return { x: (w - bw) / 2, y: h - 66 * this.dpr, w: bw, h: 66 * this.dpr };
  }

  /** The world level's paper; what a tap lands on. */
  private drawWorld(cw: ChartWorld, w: number, h: number): void {
    const mark = this.link!.mark();
    const here = this.link!.here;
    const drawn = drawWorldPaper(this.paper.getContext('2d')!, this.ink.getContext('2d')!, w, h, cw, {
      type: this.type,
      dpr: this.dpr,
      words: this.words,
      hubName: this.link!.hubName,
      here,
      named: named(cw.stops, this.query, mark && mark.kind !== 'hub' ? mark.course : null, typeof here === 'number' ? here : null),
      reserve: this.reserve(w, h),
    });
    this.world = { cw, drawn };
    this.hits = [...drawn.hits];
  }

  /** The world level's moving layer: found rings, the card's ring, names, the student's flag, and you. */
  private drawWorldLive(ctx: CanvasRenderingContext2D, s: MapState, w: { cw: ChartWorld; drawn: WorldDrawn }, t: number): void {
    const u = this.type.unit * this.dpr;
    const d = w.drawn;
    const pulse = (t * 0.7) % 1;
    for (const c of this.found) {
      const p = d.stops.get(c);
      if (p) ring(ctx, p.x, p.y - p.r * 0.6, p.r * 1.9, u, INK.ink, pulse);
    }
    for (const g of [this.hover, this.focus]) if (g) ring(ctx, g.x, g.y - (g.dest.kind === 'course' ? g.r * 0.3 : 0), g.r * 1.15, u, '#ffffff', null);
    ctx.drawImage(this.ink, 0, 0);
    const mark = this.link!.mark();
    const at = !mark ? null : mark.kind === 'hub' ? { x: d.hub.x, y: d.hub.y, r: d.hub.r * 0.5 } : (d.stops.get(mark.course) ?? null);
    const here = this.link!.here;
    const stop = here === 'hub' ? null : (d.stops.get(here) ?? null);
    const you = here === 'hub' ? { x: d.frame.px(s.boat.x), y: d.frame.py(s.boat.z) } : stop;
    // The way from you to the mark: out through the harbour mouth from inside it at the hub, straight across past it or from a course.
    if (at && you && !(mark!.kind === 'hub' && here === 'hub')) {
      const inside = here === 'hub' && Math.hypot(you.x - d.hub.x, you.y - d.hub.y) < Math.hypot(d.mouth.x - d.hub.x, d.mouth.y - d.hub.y);
      const pts = here === 'hub' ? (inside ? [you, d.mouth, at] : [you, at]) : mark!.kind === 'hub' ? [you, d.mouth] : [you, at];
      way(ctx, pts, MARK_TEAL, u, t);
    }
    if (at) markFlag(ctx, at.x - at.r * 0.2, at.y - at.r * 0.4, u);
    if (here === 'hub') {
      if (s.afloat) drawBoat(ctx, you!.x, you!.y, s.boat.yaw, hex(s.colours.hull), hex(s.colours.sail), u, pulse);
      else drawPin(ctx, you!.x, you!.y, u, pulse);
    } else if (stop) drawPin(ctx, stop.x, stop.y + stop.r * 0.3, u, pulse);
  }

  /** The cached layers: paper, frame, sea, rhumbs, islands, ports, rose and legend; then names and the title on their own. */
  private drawPaper(s: MapState, w: number, h: number): void {
    const ctx = this.paper.getContext('2d')!;
    const ink = this.ink.getContext('2d')!;
    const t = this.type;
    const dpr = this.dpr;
    const u = t.unit * dpr;

    // Plan first: frame, islands, title, labels, then the rose and legend in the emptiest corners.
    const bar = this.reserve(w, h);
    const locked = (i: number): boolean => s.path.some((p) => p.island === i && p.state === 'locked');
    // Whole names where they fit; on a crowded sheet they are cut short (a tap's card says them whole).
    const names = [Infinity, 110, 76].map((most) => s.islands.map((isl, i) => islandLabel(ink, { ...isl, awake: isl.awake && !locked(i) }, s.next === i, t, dpr, most * dpr * Math.max(1, t.unit))));
    const plan = chartLayout(s.islands, w, h, u, t.title * dpr, bar, names);
    const labels = names[plan.named ?? names.length - 1]!;
    const { m, band, sea } = plan;
    const title = ribbonBox(ink, w / 2, plan.titleY, s.title, t.title * dpr, sea.w - 120 * u);
    this.at = plan.at;
    const shown = this.layout(s, plan.discs, u);
    this.shown = shown;
    this.hits = shown.flatMap((d, i) => {
      const isl = s.islands[i]!;
      const here = this.link?.here;
      return isl.section !== null && typeof here === 'number'
        ? [{ x: d.isl.x, y: d.isl.y, r: Math.max(d.isl.r * 1.1, 22 * dpr), port: { ...d.port.badge, r: d.port.badgeR + 2 * u }, dest: { kind: 'island', course: here, section: isl.section } as const, name: isl.name, here: false, island: i }]
        : [];
    });
    const marks = this.marks(s, u).map((p) => ({ ...p, r: 12 * u }));
    const ports = [...shown.flatMap((d) => portDiscs(d.port, u)), ...marks];
    const below = title.box.y + title.box.h + 4 * u;
    const room = { x: sea.x + 6 * u, y: below, w: sea.w - 12 * u, h: sea.y + sea.h - below - 6 * u };
    const lands = shown.map((d) => ({ x: d.isl.x, y: d.isl.y + d.isl.r * 0.1, r: d.isl.r * 1.3 }));
    // A name keeps the place the plan gave it; one a treasure or sight lies on looks for another beside its island.
    const boxes = plan.spots.map((b, i) => {
      if (plan.named === null || !marks.some((p) => hitsCircle(b, p))) return b;
      return placeLabels([{ ...lands[i]!, w: b.w, h: b.h }], room, 3 * u, [...lands, ...ports], [...plan.spots.filter((_, k) => k !== i), ...(bar ? [bar] : [])])[0]!;
    });
    const discs = [...shown.map((d) => ({ x: d.isl.x, y: d.isl.y, r: d.isl.r * 1.35 })), ...ports];
    const closeBtn: Box = { x: w - 64 * dpr, y: 0, w: 64 * dpr, h: 64 * dpr };
    const taken = [...boxes, title.box, closeBtn, ...(bar ? [bar] : [])];
    const rr = Math.max(24 * u, Math.min(40 * u, Math.min(sea.w, sea.h) * 0.075));
    const rs = rr * 2 + 26 * u;
    const roseBox = freeSpot(corners(sea, rs, rs, u), discs, taken);
    if (roseBox) taken.push(roseBox);
    const legendRows = legendLabels(s.next, s.path.length > 0).length;
    const lw = 138 * u;
    const lh = legendRows * 21 * u + 14 * u;
    const roomy = w / dpr >= 560 && h / dpr >= 420;
    const legendBox = roomy ? freeSpot([...corners(sea, lw, lh, u)].reverse().sort((a, b) => b.y - a.y), discs, taken) : null;

    // Paper, frame and the sea inside it.
    const rose = roseBox ? { x: roseBox.x + roseBox.w / 2, y: roseBox.y + roseBox.h / 2 + 6 * u } : { x: sea.x + sea.w / 2, y: sea.y + sea.h / 2 };
    paintSheet(ctx, w, h, sea, u, rose, (x, y) => shown.some((d) => Math.hypot(d.isl.x - x, d.isl.y - y) < d.isl.r * 2.1), () =>
      drawShallows(
        ctx,
        shown.map((d) => d.isl),
        u,
      ),
    );
    drawNeatline(ctx, w, h, m, band, u);
    this.drawPath(ctx, s, shown, u);

    // Islands back to front, then their ports.
    const order = shown.map((_, i) => i).sort((a, b) => shown[a]!.isl.y - shown[b]!.isl.y);
    for (const i of order) drawIsland(ctx, shown[i]!.isl, u);
    for (const i of order) {
      const d = shown[i]!;
      drawPort(ctx, d.rim, d.out, d.right, d.port.size, u, s.islands[i]!.lit, s.next === i);
    }
    for (const p of s.path) {
      const { x, y, r } = shown[p.island]!.isl;
      const k = Math.max(10 * u, r * 0.34);
      if (p.state === 'done') cup(ctx, x + r * 0.7, y - r * 0.55, k, u);
      if (p.state === 'locked') padlock(ctx, x + r * 0.7, y - r * 0.55, k, u);
    }
    if (roseBox) drawRose(ctx, rose.x, rose.y, rr, u, t.legend * dpr * 1.15);
    if (legendBox) this.drawLegend(ctx, legendBox, s);

    // Names and the title: their own layer, above the route and track.
    ink.clearRect(0, 0, w, h);
    labels.forEach((l, i) => l.draw(boxes[i]!.x, boxes[i]!.y));
    drawRibbon(ink, w / 2, plan.titleY, s.title, t.title * dpr, sea.w - 120 * u, u);
  }

  /** Each reveal of the level drawn: the padlock lifting off and fading, the gold path drawing in to the stop, a glow pulsing round it. */
  private drawReveals(ctx: CanvasRenderingContext2D, s: MapState, t: number): void {
    const u = this.type.unit * this.dpr;
    this.reveals = this.reveals.filter((v) => {
      if ((v.r.kind === 'course') !== !!this.world) return v.t0 === null || t - v.t0 < REVEAL.end;
      const at = this.revealAt(v.r, s);
      if (!at) return false;
      v.t0 ??= t;
      const a = t - v.t0;
      const fade = Math.min(1, (REVEAL.end - a) / 0.6);
      const q = Math.max(0, Math.min(1, (a - REVEAL.start) / REVEAL.path));
      if (at.path.length > 1 && q > 0) {
        const head = along(at.path, 1 - (1 - q) ** 3);
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255, 194, 26, 0.45)';
        ctx.lineWidth = 9 * u;
        ctx.beginPath();
        head.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([0.1, 6 * u]);
        ctx.strokeStyle = PATH_INK.done;
        ctx.lineWidth = 4 * u;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(head.end.x, head.end.y, 4 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (a < REVEAL.end) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        ring(ctx, at.x, at.y, at.r * 1.5, u, '#ffc21a', (a * 1.2) % 1);
        ctx.restore();
      }
      if (a < REVEAL.lock) {
        const k = a / REVEAL.lock;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.translate(at.lock.x + k * 6 * u, at.lock.y - (1 - (1 - k) ** 2) * 22 * u);
        ctx.rotate(k * 0.9);
        ctx.scale(1 + k * 0.8, 1 + k * 0.8);
        padlock(ctx, 0, 0, at.lock.s, u);
        ctx.restore();
      }
      return a < REVEAL.end;
    });
  }

  /** Where a reveal plays on the drawn chart: the stop, its padlock and the path leg leading into it ([] without one). */
  private revealAt(r: ChartReveal, s: MapState): { x: number; y: number; r: number; lock: { x: number; y: number; s: number }; path: Pt[] } | null {
    const u = this.type.unit * this.dpr;
    if (r.kind === 'course') {
      const w = this.world;
      const p = w?.drawn.stops.get(r.course);
      const stop = w?.cw.stops.find((x) => x.course === r.course);
      if (!w || !p || !stop) return null;
      const leg = w.cw.routes.find((x) => x[x.length - 1]!.x === stop.x && x[x.length - 1]!.z === stop.z);
      const f = w.drawn.frame;
      const path = (leg ?? []).map((q, i) => (i === 0 && q.x === w.cw.mouth.x && q.z === w.cw.mouth.z ? { x: w.drawn.mouth.x, y: w.drawn.mouth.y } : { x: f.px(q.x), y: f.py(q.z) }));
      return { x: p.x, y: p.y, r: p.r, lock: { x: p.x + p.r * 0.75, y: p.y - p.r * 0.05, s: Math.max(4 * u, p.r * 0.6) }, path };
    }
    const d = this.shown[r.island];
    if (!d) return null;
    const { x, y, r: rad } = d.isl;
    const k = s.path.findIndex((p) => p.island === r.island);
    const path = k > 0 ? this.pathLeg(this.shown, s.path[k - 1]!.island, r.island) : [];
    return { x, y, r: rad, lock: { x: x + rad * 0.7, y: y - rad * 0.55, s: Math.max(10 * u, rad * 0.34) }, path };
  }

  /** A section path leg in drawn px, as the guide line's: out of island a's port, round the drawn islands, in on b's slip. */
  private pathLeg(shown: readonly Shown[], a: number, b: number): Pt[] {
    const u = this.type.unit * this.dpr;
    const end = shown[b]!;
    const isles = shown.map((d) => ({ x: d.isl.x, y: d.isl.y + d.isl.r * 0.1, r: d.isl.r }));
    return chartWay(shown[a]!.port.badge, isles, b, { badge: end.port.badge, out: end.out, gap: end.port.badgeR + 1.5 * u, lead: 16 * u }, shown[a]!.out);
  }

  /** The flow's section path: dotted port to port in flow order, round the islands between; gold into a finished island, grey into a locked one. */
  private drawPath(ctx: CanvasRenderingContext2D, s: MapState, shown: readonly Shown[], u: number): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([0.1, 6 * u]);
    ctx.lineWidth = 3 * u;
    for (let k = 1; k < s.path.length; k++) {
      const b = s.path[k]!;
      const pts = this.pathLeg(shown, s.path[k - 1]!.island, b.island);
      ctx.strokeStyle = PATH_INK[b.state];
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The key, drawn with the chart's own marks. */
  private drawLegend(ctx: CanvasRenderingContext2D, b: Box, s: MapState): void {
    const u = this.type.unit * this.dpr;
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
      ['Finished', (x, y) => cup(ctx, x, y, 11 * u, u)],
      ['Locked', (x, y) => padlock(ctx, x, y, 11 * u, u)],
      [
        'Your path',
        (x, y) => {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.setLineDash([0.1, 6 * u]);
          ctx.strokeStyle = PATH_INK.open;
          ctx.lineWidth = 3 * u;
          ctx.beginPath();
          ctx.moveTo(x - 10 * u, y);
          ctx.lineTo(x + 10 * u, y);
          ctx.stroke();
          ctx.restore();
        },
      ],
      ['Not visited yet', (x, y) => drawIsland(ctx, { x, y: y - 2 * u, r: 7 * u, seed: 3, awake: false, home: false, port: 0 }, u * 0.5)],
    ];
    const shown = legendLabels(s.next, s.path.length > 0);
    drawLegend(ctx, b, rows.filter(([label]) => shown.includes(label)), this.type, this.dpr);
  }

  /** The moving layer: the next port's ring, currents, track, the way to next; names; treasure, sights and the boat on top. */
  private drawLive(ctx: CanvasRenderingContext2D, s: MapState, t: number): void {
    const u = this.type.unit * this.dpr;
    const line = (pts: readonly { x: number; z: number }[]): void => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const q = this.at(p.x, p.z);
        if (i) ctx.lineTo(q.x, q.y);
        else ctx.moveTo(q.x, q.y);
      });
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
    const end = s.routeTo ? this.shown[s.routeTo.island] : undefined;
    if (end && s.routeFrom) {
      // Islands are drawn larger than life: the way leaves from the drawn boat (afloat) or the drawn port of the island the
      // kid stands on, rounds the drawn islands and ends at its port's anchor badge, coming in along the slip.
      const p = this.at(s.routeFrom.x, s.routeFrom.z);
      const off = (i: MapIsland): number => Math.hypot(s.routeFrom!.x - i.x, s.routeFrom!.z - i.z) - i.radius;
      const port = s.afloat ? undefined : this.shown[s.islands.reduce((best, i, k) => (off(i) < off(s.islands[best]!) ? k : best), 0)];
      const start = s.afloat ? this.onWater(p.x, p.y) : (port?.port.badge ?? p);
      const isles = this.shown.map((d) => ({ x: d.isl.x, y: d.isl.y + d.isl.r * 0.1, r: d.isl.r }));
      const pts = chartWay(start, isles, s.routeTo!.island, { badge: end.port.badge, out: end.out, gap: end.port.badgeR + 1.5 * u, lead: 16 * u }, port?.out);
      way(ctx, pts, s.routeTo!.own ? MARK_TEAL : INK.route, u, t);
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.drawImage(this.ink, 0, 0);
    const marks = this.marks(s, u);
    s.treasures.forEach((x, i) => {
      if (!x.claimed) cross(ctx, marks[i]!.x, marks[i]!.y, 7 * u, u);
    });
    const small = Math.max(11, 11 * this.type.unit) * this.dpr;
    s.sights.forEach((v, i) => {
      const { x, y } = marks[s.treasures.length + i]!;
      if (v.seen) seenSight(ctx, v.name === 'Palm Sandbar' ? 'sandbar' : v.name === 'Old Wreck' ? 'wreck' : 'arch', x, y, 11 * u, u);
      else unknownSight(ctx, x, y, 9 * u, u, small);
    });
    const mark = this.link?.mark();
    if (mark && (mark.kind === 'island' || mark.kind === 'activity') && mark.course === this.link!.here) {
      const d = this.shown[s.islands.findIndex((x) => x.section === mark.section)];
      if (d) markFlag(ctx, d.isl.x + d.isl.r * 0.2, d.isl.y - d.isl.r * 0.15, u);
    }
    for (const g of [this.hover, this.focus]) if (g) ring(ctx, g.x, g.y, g.r * 1.05, u, '#ffffff', null);
    const pulse = (t * 0.7) % 1;
    const you = this.at(s.boat.x, s.boat.z);
    if (s.afloat) {
      const b = this.onWater(you.x, you.y);
      drawBoat(ctx, b.x, b.y, s.boat.yaw, hex(s.colours.hull), hex(s.colours.sail), u, pulse);
    } else drawPin(ctx, you.x, you.y, u, pulse);
  }

  /** Treasures then sights as drawn: on their water and never on top of a port or each other. */
  private marks(s: MapState, u: number): Pt[] {
    const ports = this.shown.map((d) => d.port.badge);
    const seen = [...s.treasures, ...s.sights].map((p) => {
      const q = this.at(p.x, p.z);
      return this.onWater(q.x, q.y);
    });
    return spread([...ports, ...seen], 23 * u).slice(ports.length);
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
/** The first `q` (0-1) of a polyline by length, and where it ends. */
function along(pts: readonly Pt[], q: number): { pts: Pt[]; end: Pt } {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));
  let left = seg.reduce((a, b) => a + b, 0) * q;
  const out: Pt[] = [pts[0]!];
  for (let i = 0; i < seg.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (left >= seg[i]!) {
      out.push(b);
      left -= seg[i]!;
      continue;
    }
    const k = seg[i]! ? left / seg[i]! : 0;
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    break;
  }
  return { pts: out, end: out[out.length - 1]! };
}

function motion(el: HTMLElement, m: { ms: number; easing: string; frames: Keyframe[] }): Animation | null {
  if (typeof el.animate !== 'function' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return null;
  return el.animate(m.frames, { duration: m.ms, easing: m.easing, fill: 'both' });
}

/** The way to go: a white casing under moving dashes in `colour`, through `pts` (device px). */
function way(ctx: CanvasRenderingContext2D, pts: readonly Pt[], colour: string, u: number, t: number): void {
  const path = (): void => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  path();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 8 * u;
  ctx.stroke();
  ctx.setLineDash([9 * u, 6 * u]);
  ctx.lineDashOffset = -t * 18 * u;
  path();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4.2 * u;
  ctx.stroke();
  ctx.restore();
}

/** The chart legend's rows top down; "Next port" only while a Next mark exists, the path's rows only with a section path. */
export function legendLabels(next: number | null, path = false): string[] {
  return ['You', ...(next !== null ? ['Next port'] : []), 'Port', 'Lighthouse', 'Treasure', ...(path ? ['Finished', 'Locked', 'Your path'] : []), 'Not visited yet'];
}
