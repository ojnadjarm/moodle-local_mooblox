import type { Destination } from '../domain/destination';
import { THEMES, type ThemeId } from '../world/landmarks/themes';
import { drawIsland, drawShallows, type DrawnIsland } from './chart-islands';
import { islandLabel, INK, type ChartType } from './chart-ink';
import { drawBoat, drawPort, drawRibbon, drawRose, portParts, ribbonBox } from './chart-marks';
import { chartFrame, freeSpot, placeLabels, type Box, type ChartFrame, type Pt } from './chart-plan';
import type { Disc } from './chart-room';
import { corners, drawLegend, drawNeatline, paintSheet } from './chart-sheet';
import type { ChartWorld, WorldStop } from './world-chart-plan';

const THEME_ORDER: readonly ThemeId[] = ['library', 'science', 'sports', 'arts', 'harbour'];
/** The flag colour of the course at site-order position i (the pad colours, in the same order). */
export const flagColour = (i: number): number => THEMES[THEME_ORDER[i % THEME_ORDER.length]!].accent;

/** The chart's words; the host's lang strings override them. */
export const CHART_WORDS = {
  world: 'World',
  course: 'This course',
  title: 'World chart',
  find: 'Find a course',
  marked: 'Marked! Follow your flag',
  here: 'You are here',
  cant: "Can't mark this",
  none: 'No course has that name',
  activities: 'Activities',
  locked: 'Locked',
  finished: 'Finished',
  open: 'Course',
  path: 'Your path',
  you: 'You',
  mark: 'Your mark',
  clear: 'Clear mark',
  cleared: 'Mark cleared',
} as const;
export type ChartWords = { readonly [K in keyof typeof CHART_WORDS]: string };

/** The chart's words from the host's lang strings (`chart_<word>`); the English ones stand in for any missing. */
export function chartWords(strings: Readonly<Record<string, string>> = {}): ChartWords {
  return Object.fromEntries(Object.entries(CHART_WORDS).map(([k, v]) => [k, strings[`chart_${k}`] ?? v])) as unknown as ChartWords;
}

/** What the chart asks of the place it runs in: the world level, the mark, and marking with its lock reasons. */
export interface ChartLink {
  /** The level the chart first opens at. */
  readonly start: 'course' | 'world';
  /** Where the student is on the world level: a course id or the hub. */
  readonly here: number | 'hub';
  /** The hub's name (its port). */
  readonly hubName: string;
  readonly words?: Partial<ChartWords>;
  /** The world level; null until the hub payload is in (asking starts its load). */
  world(): ChartWorld | null;
  mark(): Destination | null;
  /** Clears the mark. */
  clear(): void;
  /** Whether the student is at `dest` already (a mark there would clear at once). */
  reached?(dest: Destination): boolean;
  /** Marks `dest`, replacing the mark: '' when marked, the reason when it is locked, null when it cannot be marked. */
  offer(dest: Destination): string | null;
}

/** A glyph a tap lands on (device px): what it marks, its name, and whether the student is there already. */
export interface ChartHit {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly dest: Destination;
  readonly name: string;
  readonly here: boolean;
  /** Its port's badge, which a tap may land on as well. */
  readonly port?: Disc;
  /** The island's index at the course level (its activities). */
  readonly island?: number;
}

/** The world level as drawn: its projection, the hub and every stop on the canvas (device px), and what a tap lands on. */
export interface WorldDrawn {
  readonly frame: ChartFrame;
  readonly hub: { readonly x: number; readonly y: number; readonly r: number };
  readonly mouth: { readonly x: number; readonly y: number; readonly out: Pt };
  readonly stops: ReadonlyMap<number, { readonly x: number; readonly y: number; readonly r: number }>;
  readonly hits: readonly ChartHit[];
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
/** The student's own flag (the mark chip's teal). */
export const MARK_TEAL = '#2fa39a';
const GREY_FLAG = '#b9b4a8';

/**
 * Paints the world level's paper on `ctx` and its names on `ink`: the hub island and its port, every course placeholder on
 * its horizon slot (flag colour, gold when finished, grey with a padlock when locked), each path as a dotted route, the rose,
 * the key and the title. Names: every course up to 10, else only `named`.
 */
export function drawWorldPaper(
  ctx: CanvasRenderingContext2D,
  ink: CanvasRenderingContext2D,
  w: number,
  h: number,
  cw: ChartWorld,
  o: { readonly type: ChartType; readonly dpr: number; readonly words: ChartWords; readonly hubName: string; readonly here: number | 'hub'; readonly named: ReadonlySet<number>; readonly reserve: Box | null },
): WorldDrawn {
  const t = o.type;
  const dpr = o.dpr;
  const u = t.unit * dpr;
  const m = 10 * u;
  const band = 6 * u;
  const sea = { x: m + band, y: m + band, w: w - 2 * (m + band), h: h - 2 * (m + band) };
  const titleY = sea.y + 8 * u;
  const title = ribbonBox(ink, w / 2, titleY, o.words.title, t.title * dpr, sea.w - 120 * u);
  const circles = [cw.hub, ...cw.stops.map((s) => ({ x: s.x, z: s.z, radius: 8 }))];
  const f = chartFrame(circles, w, h, { x: sea.x + 50 * u, top: titleY + title.h + 46 * u, bottom: m + band + 62 * u }, 14);
  const hub = { x: f.px(cw.hub.x), y: f.py(cw.hub.z), r: Math.max(cw.hub.radius * f.k, 30 * u) };
  const pts = cw.stops.map((s) => ({ x: f.px(s.x), y: f.py(s.z) }));
  let near = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) near = Math.min(near, Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y));
  const g = Math.max(5 * u, Math.min(13 * u, near * 0.42));
  const stops = new Map(cw.stops.map((s, i) => [s.course, { x: pts[i]!.x, y: pts[i]!.y, r: g }]));

  // The hub's port on its drawn rim, facing the harbour mouth's way out.
  const b = Math.atan2(f.py(cw.mouth.z) - hub.y, f.px(cw.mouth.x) - hub.x);
  const rim = { x: hub.x + Math.cos(b) * hub.r, y: hub.y + Math.sin(b) * hub.r };
  const out = { x: Math.sin(cw.mouth.yaw), y: Math.cos(cw.mouth.yaw) };
  const right = { x: Math.cos(cw.mouth.yaw), y: -Math.sin(cw.mouth.yaw) };
  const ps = Math.max(7 * u, Math.min(12 * u, hub.r * 0.3));
  const port = portParts(rim, out, right, ps, u);
  const mouth = { x: f.px(cw.mouth.x), y: f.py(cw.mouth.z), out };

  // Names, then the rose and key in the emptiest corners, clear of the controls bar.
  const isNamed = (s: WorldStop): boolean => cw.stops.length <= 10 || o.named.has(s.course);
  const labelled = cw.stops.filter(isNamed);
  const labels = [
    islandLabel(ink, { name: o.hubName, awake: true, found: 0, total: 0 }, false, t, dpr),
    ...labelled.map((s) => islandLabel(ink, { name: s.name, awake: s.state !== 'locked', found: 0, total: 0 }, false, t, dpr)),
  ];
  const discs = [hub, ...cw.stops.map((s) => stops.get(s.course)!)];
  const glyphs = discs.map((d) => ({ x: d.x, y: d.y - d.r * 0.6, r: d.r * 1.5 }));
  const below = title.box.y + title.box.h + 4 * u;
  const boxes = placeLabels(
    [hub, ...labelled.map((s) => stops.get(s.course)!)].map((d, i) => ({ x: d.x, y: d.y, r: d.r * 1.3, w: labels[i]!.w, h: labels[i]!.h })),
    { x: sea.x + 6 * u, y: below, w: sea.w - 12 * u, h: sea.y + sea.h - below - 6 * u },
    3 * u,
    [...glyphs, { x: port.badge.x, y: port.badge.y, r: port.badgeR + 2 * u }],
  );
  const closeBtn: Box = { x: w - 64 * dpr, y: 0, w: 64 * dpr, h: 64 * dpr };
  const taken = [...boxes, title.box, closeBtn, ...(o.reserve ? [o.reserve] : [])];
  const rr = Math.max(24 * u, Math.min(40 * u, Math.min(sea.w, sea.h) * 0.075));
  const rs = rr * 2 + 26 * u;
  const roseBox = freeSpot(corners(sea, rs, rs, u), glyphs, taken);
  if (roseBox) taken.push(roseBox);
  const legendRows = worldLegend(cw);
  const lw = 138 * u;
  const lh = legendRows.length * 21 * u + 14 * u;
  const roomy = w / dpr >= 560 && h / dpr >= 420;
  const legendBox = roomy ? freeSpot([...corners(sea, lw, lh, u)].reverse().sort((a, c) => c.y - a.y), glyphs, taken) : null;

  const rose = roseBox ? { x: roseBox.x + roseBox.w / 2, y: roseBox.y + roseBox.h / 2 + 6 * u } : { x: sea.x + sea.w / 2, y: sea.y + sea.h / 2 };
  const hubIsl: DrawnIsland = { x: hub.x, y: hub.y, r: hub.r, seed: 0, awake: true, home: true, port: b };
  const little = cw.stops.map((s): DrawnIsland => ({ ...stops.get(s.course)!, seed: s.course, awake: s.state !== 'locked', home: false, port: 0 }));
  paintSheet(ctx, w, h, sea, u, rose, (x, y) => discs.some((d) => Math.hypot(d.x - x, d.y - y) < d.r * 2.1), () => drawShallows(ctx, [hubIsl, ...little], u * 0.6));
  drawNeatline(ctx, w, h, m, band, u);

  // The paths: dotted ink from the harbour mouth, course to course.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([0.1, 6 * u]);
  ctx.strokeStyle = 'rgba(43, 47, 58, 0.7)';
  ctx.lineWidth = 3 * u;
  for (const r of cw.routes) {
    ctx.beginPath();
    r.forEach((p, i) => {
      const q = i === 0 && p.x === cw.mouth.x && p.z === cw.mouth.z ? port.badge : { x: f.px(p.x), y: f.py(p.z) };
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    });
    ctx.stroke();
  }
  ctx.restore();

  drawIsland(ctx, hubIsl, u);
  drawPort(ctx, rim, out, right, ps, u, true, false);
  const order = cw.stops.map((_, i) => i).sort((a, c) => pts[a]!.y - pts[c]!.y);
  for (const i of order) drawStop(ctx, little[i]!, cw.stops[i]!, u);
  if (roseBox) drawRose(ctx, rose.x, rose.y, rr, u, t.legend * dpr * 1.15);
  if (legendBox) drawLegend(ctx, legendBox, legendRows.map((k) => [o.words[k], legendIcon(ctx, k, u)] as const), t, dpr);

  ink.clearRect(0, 0, w, h);
  labels.forEach((l, i) => l.draw(boxes[i]!.x, boxes[i]!.y));
  drawRibbon(ink, w / 2, titleY, o.words.title, t.title * dpr, sea.w - 120 * u, u);

  const hits: ChartHit[] = [
    { ...hub, dest: { kind: 'hub' }, name: o.hubName, here: o.here === 'hub' },
    ...cw.stops.map((s) => ({ ...stops.get(s.course)!, r: Math.max(g * 1.4, 10 * u), dest: { kind: 'course', course: s.course } as const, name: s.name, here: o.here === s.course })),
  ];
  return { frame: f, hub, mouth, stops, hits };
}

/** The key's rows for this world: the path row only with a path. */
function worldLegend(cw: ChartWorld): (keyof ChartWords)[] {
  return ['you', 'open', 'finished', 'locked', ...(cw.routes.length ? (['path'] as const) : []), 'mark'];
}

function legendIcon(ctx: CanvasRenderingContext2D, k: keyof ChartWords, u: number): (x: number, y: number) => void {
  const stop = (state: WorldStop['state']) => (x: number, y: number) =>
    drawStop(ctx, { x, y: y + 2 * u, r: 6 * u, seed: 5, awake: state !== 'locked', home: false, port: 0 }, { index: 1, state }, u);
  if (k === 'you') return (x, y) => drawBoat(ctx, x, y, Math.PI, INK.red, '#ffffff', u * 0.55, 0);
  if (k === 'open') return stop('open');
  if (k === 'finished') return stop('done');
  if (k === 'locked') return stop('locked');
  if (k === 'mark') return (x, y) => markFlag(ctx, x - 3 * u, y + 8 * u, u * 0.7);
  return (x, y) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([0.1, 6 * u]);
    ctx.strokeStyle = 'rgba(43, 47, 58, 0.7)';
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(x - 10 * u, y);
    ctx.lineTo(x + 10 * u, y);
    ctx.stroke();
    ctx.restore();
  };
}

/** A course placeholder from above: its islet, mast and flag (gold and two cups when finished, grey and a padlock when locked). */
export function drawStop(ctx: CanvasRenderingContext2D, d: DrawnIsland, s: Pick<WorldStop, 'index' | 'state'>, u: number): void {
  drawIsland(ctx, d, u * 0.4);
  const { x, y, r } = d;
  const lw = Math.max(1, 1.3 * u);
  const top = y - r * 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.1);
  ctx.lineTo(x, top);
  ctx.strokeStyle = INK.rule;
  ctx.lineWidth = lw;
  ctx.stroke();
  const fw = r * 1.25;
  ctx.beginPath();
  ctx.moveTo(x + lw / 2, top);
  ctx.lineTo(x + fw, top + r * 0.4);
  ctx.lineTo(x + lw / 2, top + r * 0.8);
  ctx.closePath();
  ctx.fillStyle = s.state === 'done' ? INK.gold : s.state === 'locked' ? GREY_FLAG : hex(flagColour(s.index));
  ctx.fill();
  ctx.strokeStyle = s.state === 'done' ? '#9a6b1f' : 'rgba(43, 47, 58, 0.6)';
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  if (s.state === 'done') for (const side of [-1, 1]) cup(ctx, x + side * r * 0.62, y - r * 0.15, r * 0.42, u);
  if (s.state === 'locked') padlock(ctx, x + r * 0.75, y - r * 0.05, Math.max(4 * u, r * 0.6), u);
}

/** A little gold cup at (x, y), `s` across. */
export function cup(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, u: number): void {
  ctx.beginPath();
  ctx.moveTo(x - s / 2, y - s / 2);
  ctx.lineTo(x + s / 2, y - s / 2);
  ctx.lineTo(x + s * 0.2, y + s * 0.15);
  ctx.lineTo(x + s * 0.2, y + s * 0.4);
  ctx.lineTo(x - s * 0.2, y + s * 0.4);
  ctx.lineTo(x - s * 0.2, y + s * 0.15);
  ctx.closePath();
  ctx.fillStyle = INK.gold;
  ctx.fill();
  ctx.strokeStyle = '#9a6b1f';
  ctx.lineWidth = Math.max(0.8, 0.8 * u);
  ctx.stroke();
}

/** A padlock at (x, y), `s` tall. */
export function padlock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, u: number): void {
  ctx.beginPath();
  ctx.arc(x, y - s * 0.2, s * 0.32, Math.PI, 0);
  ctx.strokeStyle = INK.ink;
  ctx.lineWidth = Math.max(1, s * 0.16);
  ctx.stroke();
  ctx.fillStyle = INK.ink;
  ctx.fillRect(x - s * 0.45, y - s * 0.2, s * 0.9, s * 0.7);
  ctx.fillStyle = INK.halo;
  ctx.fillRect(x - s * 0.07, y + s * 0.02, s * 0.14, s * 0.26);
  ctx.lineWidth = Math.max(0.8, 0.6 * u);
}

/** The student's own flag planted at (x, y): a teal pennant on a pole, white edged. */
export function markFlag(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const hgt = 26 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 40, 80, 0.35)';
  ctx.shadowBlur = 4 * u;
  ctx.shadowOffsetY = 1.5 * u;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - hgt);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4.5 * u;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - hgt);
  ctx.strokeStyle = INK.ink;
  ctx.lineWidth = 2 * u;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + u, y - hgt);
  ctx.lineTo(x + 17 * u, y - hgt);
  ctx.lineTo(x + 12 * u, y - hgt + 6 * u);
  ctx.lineTo(x + 17 * u, y - hgt + 12 * u);
  ctx.lineTo(x + u, y - hgt + 12 * u);
  ctx.closePath();
  ctx.fillStyle = MARK_TEAL;
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8 * u;
  ctx.stroke();
}

/** A ring round a glyph: `pulse` 0..1 for the found ones, steady for the one the card is about. */
export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, colour: string, pulse: number | null): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.6 * u;
  ctx.stroke();
  if (pulse === null) return;
  ctx.beginPath();
  ctx.arc(x, y, r + pulse * 9 * u, 0, Math.PI * 2);
  ctx.globalAlpha = 0.6 * (1 - pulse);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
