import { Vector4, type Material, type ShaderMaterial } from 'three';
import type { KerbPiece } from '../world/dressing';
import type { MarkLight } from './mark-light';
import { ARROW, WAVE, WAY_GRASS, WAY_SEA, WAY_SLOTS, wayLand } from './way-glsl';

type Spot = { readonly x: number; readonly z: number };
/** Finds the ground under (x, z) near a height; null where there is none (yet). */
type Ground = (x: number, z: number, near: number) => number | null;

/** Where a way leads: `ring`: the radius of the ring of stones there, 0 for a dock's compass rose. */
export interface WayGoal extends Spot {
  readonly ring: number;
}

/**
 * On land and at sea (m): between arrows, how far ahead they lie, how long after its tip is passed one stays, the first one ahead of the kid
 * and the last one before the goal, the line's corners rounded over, its points' spacing, and how far off it the way is planned again.
 */
export const LAND = { every: 3.6, reach: 34, past: 2.4, first: -1, last: 3, round: 1.6, step: 0.6, off: 2.6 } as const;
export const SEA = { every: 17, reach: 125, past: -4, first: 5, last: 1, round: 26, step: 3, off: 7 } as const;
/** Waves slow down and grow smaller over the last metres to the berth, down to this share. */
const CALM = { from: 60, least: 0.4 } as const;
/** Seconds an arrow takes to wake or go out, seconds between two that wake, the waves' speed (m/s). */
const FADE = 0.5;
const NEXT = 0.07;
const RUN = 4.5;
/** Ground looked up a frame at most, an arrow that lies this near (m) to where the new way has it is the same one. */
const LOOKS = 2;
const SAME = 0.3;
/** Paving lies this near (m) to even. */
const FLAT = 0.045;
/** An arrow over ground that strays more (m), a wall's pillar or a lookout's edge, is left out; stairs and a pad's edge stray less. */
const LEDGE = 0.45;
/** An arrow moves this far (m) along the way at most to lie clear of a kerb, else it is left out; what of it has to be clear (aside, back), and by how much of the kerb's middle. */
const SLIDES = [0, 0.35, -0.35, 0.7, -0.7];
const BODY = [[0, 0.1], [0, 0.6], [0, 1.05], [0.49, 1.11], [-0.49, 1.11], [0.84, 1.5], [-0.84, 1.5]] as const;
const CLEAR = 0.3;

/** A way as laid: its points from the goal back, `step` apart, and the ground's height at each once looked up. */
interface Line {
  readonly pts: readonly Spot[];
  readonly y: (number | undefined)[];
  readonly sea: boolean;
  readonly kerbs: readonly KerbPiece[];
  /** How far each arrow moved for the kerbs, null: left out. */
  readonly slid: Map<number, number | null>;
}
/** How an arrow lies: its tip, the way it points (along its own length of the way, so it never bends), its height (NaN: not known yet), rise a metre back, and how far the ground between strays from that. */
interface Pose extends Spot {
  readonly s: number;
  readonly c: number;
  readonly y: number;
  readonly rise: number;
  readonly give: number;
}
interface Arrow {
  line: Line;
  /** On land it never moves. */
  pose: Pose;
  /** Its place in the row, counted from the goal, so that a new way from elsewhere leaves it where it is. */
  readonly k: number;
  woke: number;
  out: boolean;
}

/** The way in the world: arrows of the ground's own stones that wake ahead of the kid, waves that run ahead of the boat. The ground's and the sea's shaders paint them; no mesh, no draw call. */
export class Way {
  private readonly at = new Vector4();
  private readonly goalAt = new Vector4();
  private readonly tips = new Float32Array(WAY_SLOTS * 4);
  private readonly lit = new Float32Array(WAY_SLOTS * 4);
  private readonly give = new Float32Array(WAY_SLOTS);
  private readonly uniforms = { uWayN: { value: 0 }, uWayAt: { value: this.at }, uWay: { value: this.tips }, uWayLit: { value: this.lit }, uWayGive: { value: this.give }, uWayGoal: { value: this.goalAt }, uWayRing: { value: 0 } };
  private readonly slots: (Arrow | null)[] = new Array<Arrow | null>(WAY_SLOTS).fill(null);
  private line: Line | null = null;
  private goal: WayGoal | null = null;
  /** The goal's mark on show, which outlives its way while it goes out. */
  private mark: WayGoal | null = null;
  private left = 0;
  private run = 0;
  private since = 0;

  constructor(private readonly light: Pick<MarkLight, 'pool' | 'on'>) {}

  /** Has the lit material `m` paint the way where it is the ground; a scene without fog, like the Boatyard's, has none (call after whatever else changes its shader). */
  onGround(m: Material): void {
    const before = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, this.uniforms, { uPool: { value: this.light.pool }, uPoolOn: this.light.on });
      const plants = shader.vertexShader.includes('attribute vec4 plant;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${wayLand(plants)}\nvoid main() {`)
        .replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vHazeWorld);\n#endif\n#include <fog_fragment>');
      if (plants) {
        shader.vertexShader = shader.vertexShader
          .replace('attribute vec4 plant;', `attribute vec4 plant;${WAY_GRASS.pars}`)
          .replace('#include <project_vertex>', `${WAY_GRASS.lie}\n#include <project_vertex>`);
      }
    };
    m.customProgramCacheKey = () => `${key()}-way`;
  }

  /** Has the sea `m` paint it (before its first compile, and before the swell copies its shader). */
  onSea(m: ShaderMaterial): void {
    Object.assign(m.uniforms, this.uniforms);
    const low = !m.fragmentShader.includes('varying vec3 vWorld');
    if (low) m.vertexShader = m.vertexShader.replace('varying float vRim;', 'varying float vRim;\n      varying vec2 vWay;').replace('vec2 p = world.xz;', 'vec2 p = world.xz;\n        vWay = p;');
    const f = m.fragmentShader.replace('void main() {', `${low ? 'varying vec2 vWay;\n' : ''}${WAY_SEA}\nvoid main() {`);
    m.fragmentShader = low ? f.replace(/\}\s*$/, '  gl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vWay);\n      }') : f.replace('#include <fog_fragment>', 'gl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vWorld.xz);\n        #include <fog_fragment>');
  }

  /** Whether a way to `goal` has to be planned for the kid or boat at `p`: none leads there yet, or they left the one that does. */
  wants(p: Spot, goal: Spot, sea: boolean): boolean {
    if (!this.line || !this.goal || this.line.sea !== sea || Math.hypot(goal.x - this.goal.x, goal.z - this.goal.z) > 0.5) return true;
    return this.nearest(this.line, p).off > (sea ? SEA : LAND).off;
  }

  /** Lays the way along `route` to `goal`, its arrows clear of `kerbs`, or takes it up with null. What lies where the new way has it too stays as it is. */
  lay(route: readonly Spot[] | null, goal: WayGoal | null, sea = false, kerbs: readonly KerbPiece[] = []): void {
    const { round, step } = sea ? SEA : LAND;
    const pts = route && goal ? spaced(rounded(route, round), step) : [];
    const old = this.line;
    this.line = pts.length > 1 ? { pts, y: [], sea, kerbs, slid: new Map() } : null;
    // The ground is looked up once: the new way shares its last stretch with the old one.
    for (let j = 0; !sea && old && j < Math.min(pts.length, old.pts.length) && Math.hypot(pts[j]!.x - old.pts[j]!.x, pts[j]!.z - old.pts[j]!.z) < 0.01; j++) this.line!.y[j] = old.y[j];
    this.goal = this.line ? goal : null;
    for (const a of this.slots) {
      if (!a || a.out) continue;
      const [was, now] = [a.pose, this.line?.sea === a.line.sea && this.slide(this.line, a.k) !== null ? this.pose(this.line, a.k) : null];
      if (now && Math.hypot(now.x - was.x, now.z - was.z) < SAME && now.s * was.s + now.c * was.c > 0.97) {
        a.line = this.line!;
      } else a.out = true;
    }
  }

  /** Wakes the arrows ahead of the kid or boat at `p`, one after another, and lets those behind go out; call once per frame. */
  update(dt: number, p: Spot & { readonly y?: number }, ground: Ground): void {
    const { line, slots, at } = this;
    this.run += dt * RUN;
    this.since += dt;
    if (line) {
      this.left = this.nearest(line, p).left;
      if (!line.sea) this.look(line, p.y ?? 0, ground);
      this.wake(line);
    }
    let far = 0;
    let n = 0;
    for (let i = 0; i < WAY_SLOTS; i++) {
      const a = slots[i];
      if (a) {
        const { reach, past } = a.line.sea ? SEA : LAND;
        const { left, size } = this.place(a.line, a.k);
        const ahead = this.left - left;
        if (a.line === line && (ahead < -past * size || ahead > reach + 2 || left < 0.5)) a.out = true;
        a.woke = Math.max(0, Math.min(1, a.woke + (a.out ? -dt : dt) / FADE));
        if (a.out && a.woke === 0) slots[i] = null;
        else {
          const q = a.line.sea ? (a.pose = this.pose(a.line, a.k)) : a.pose;
          const shown = a.woke * (1 - smooth(reach * 0.7, reach, ahead)) * (a.line.sea ? smooth(4 * size, 11 * size, ahead) * smooth(0.5, 3, left) : 1);
          if (shown === 0) continue;
          this.tips.set([q.x, q.z, q.s, q.c], n * 4);
          this.lit.set([q.y, q.rise, a.out ? -shown : shown, a.line.sea ? size : left], n * 4);
          this.give[n++] = q.give;
          far = Math.max(far, Math.hypot(q.x - p.x, q.z - p.z) + (a.line.sea ? WAVE.half * (WAVE.back + 1) + WAVE.light : ARROW.long + 1));
        }
      }
    }
    this.uniforms.uWayN.value = n;
    far = Math.max(far, this.stepGoal(dt, p));
    // The shaders look no further than this.
    at.set(p.x, p.z, far ** 2, (at.w + dt) % 1000);
  }

  /** Whether a way lies there (probes). */
  get shown(): boolean {
    return this.line !== null;
  }

  /** How near (m) the way on land runs to (x, z), its nearest point written to `at`; Infinity without one. */
  near(x: number, z: number, at: { x: number; z: number }): number {
    let best = Infinity;
    for (const p of this.line && !this.line.sea ? this.line.pts : []) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < best) best = d, at.x = p.x, at.z = p.z;
    }
    return best;
  }

  /** The arrows on show, by tip and how far each woke (probes). */
  get arrows(): { readonly x: number; readonly z: number; readonly y: number; readonly woke: number }[] {
    return Array.from({ length: this.uniforms.uWayN.value }, (_, i) => ({ x: this.tips[i * 4]!, z: this.tips[i * 4 + 1]!, y: this.lit[i * 4]!, woke: this.lit[i * 4 + 2]! }));
  }

  /** The next arrow in reach that sleeps wakes, once the ground under it is known. */
  private wake(line: Line): void {
    const { every, reach, first, last } = line.sea ? SEA : LAND;
    if (this.since < NEXT) return;
    const free = this.slots.indexOf(null);
    if (free < 0) return;
    const run = line.sea ? this.run : 0;
    for (let k = Math.ceil((this.left + CALM.from + run) / every); k * every > run; k--) {
      if (this.slide(line, k) === null) continue;
      const { left, size } = this.place(line, k);
      if (this.left - left < first * size) continue;
      if (left < Math.max(last, this.left - reach)) return;
      if (this.slots.some((a) => a && a.line === line && a.k === k && !a.out)) continue;
      const pose = this.pose(line, k);
      if (Number.isNaN(pose.y)) return;
      if (pose.give > LEDGE) continue;
      this.slots[free] = { line, pose, k, woke: 0, out: false };
      this.since = 0;
      return;
    }
  }

  /** The goal's ring or rose wakes when it comes into reach; returns how far (m) from `p` it is lit. */
  private stepGoal(dt: number, p: Spot): number {
    const { goalAt: g, line, goal } = this;
    const y = line && !line.sea ? line.y[0] : undefined;
    const here = goal && y !== undefined && this.left < LAND.reach * 0.8 ? goal : null;
    if (g.w <= 0 && here) {
      this.mark = here;
      this.uniforms.uWayRing.value = here.ring;
      g.set(here.x, y!, here.z, 0);
    }
    const same = here && this.mark && Math.hypot(here.x - this.mark.x, here.z - this.mark.z) < 0.1;
    g.w = Math.max(0, Math.min(1, g.w + (same ? dt : -dt) / FADE));
    return g.w > 0 ? Math.hypot(g.x - p.x, g.z - p.z) + 2 : 0;
  }

  /** Looks up the ground along the way, from the kid on, a few points a frame. */
  private look(line: Line, y: number, ground: Ground): void {
    const from = Math.min(line.pts.length - 1, Math.round(this.left / LAND.step));
    const to = Math.max(0, from - Math.ceil(LAND.reach / LAND.step));
    let near = y;
    for (let j = from, n = 0; j >= to && n < LOOKS; j -= 1) {
      const known = line.y[j];
      if (known === undefined) {
        const p = line.pts[j]!;
        const g = ground(p.x, p.z, near);
        if (g === null) return;
        line.y[j] = g;
        n++;
      }
      near = line.y[j]!;
    }
  }

  private slide(line: Line, k: number): number | null {
    if (!line.kerbs.length) return 0;
    let by = line.slid.get(k);
    if (by === undefined) {
      by = SLIDES.find((d) => {
        const left = k * LAND.every + d;
        const [a, b] = [along(line, left / LAND.step), along(line, (left + ARROW.long) / LAND.step)];
        const len = Math.hypot(a.x - b.x, a.z - b.z) || 1;
        const [s, c] = [(a.x - b.x) / len, (a.z - b.z) / len];
        return BODY.every(([u, v]) => line.kerbs.every((q) => offKerb(q, a.x + c * u - s * v, a.z - s * u - c * v) > CLEAR));
      }) ?? null;
      line.slid.set(k, by);
    }
    return by;
  }

  /** Metres left from arrow `k` of `line`, and its size. */
  private place(line: Line, k: number): { left: number; size: number } {
    if (!line.sea) return { left: k * LAND.every + (this.slide(line, k) ?? 0), size: 1 };
    const s = Math.max(0, k * SEA.every - this.run);
    return s > CALM.from ? { left: s - CALM.from / 2, size: 1 } : { left: s ** 2 / (2 * CALM.from), size: Math.max(CALM.least, s / CALM.from) };
  }

  /** Where arrow `k` of `line` lies now. */
  private pose(line: Line, k: number): Pose {
    const { step } = line.sea ? SEA : LAND;
    const { left, size } = this.place(line, k);
    const long = line.sea ? WAVE.half * WAVE.back * size : ARROW.long;
    const [a, b] = [along(line, left / step), along(line, (left + long) / step)];
    const len = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    const rise = line.sea || Number.isNaN(b.y) ? 0 : (b.y - a.y) / len;
    let give = FLAT;
    for (let d = step; !line.sea && d < long; d += step) give = Math.max(give, FLAT + 1.5 * Math.abs((along(line, (left + d) / step).y || a.y + rise * d) - a.y - rise * d));
    return { x: a.x, z: a.z, s: (a.x - b.x) / len, c: (a.z - b.z) / len, y: line.sea ? 0 : a.y, rise, give };
  }

  /** The nearest point of the way to `p`: metres off it, and left from it. */
  private nearest({ pts, sea }: Line, p: Spot): { off: number; left: number } {
    const { step } = sea ? SEA : LAND;
    let off = Infinity;
    let left = 0;
    for (let k = 1; k < pts.length; k++) {
      const [a, b] = [pts[k - 1]!, pts[k]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
      if (d < off) [off, left] = [d, (k - 1 + t) * step];
    }
    return { off, left };
  }
}

/** Metres from (x, z) to the middle line of a kerb. */
function offKerb(k: KerbPiece, x: number, z: number): number {
  const [dx, dz] = [x - k.x, z - k.z];
  if (k.kind === 'run') {
    const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
    return Math.hypot(dx * c - dz * s, Math.max(0, Math.abs(dx * s + dz * c) - k.len / 2));
  }
  const turn = 2 * Math.PI;
  const a = (((Math.atan2(dz, dx) - k.a0) % turn) + turn) % turn;
  if (a <= k.a1 - k.a0) return Math.abs(Math.hypot(dx, dz) - k.r);
  return Math.min(...[k.a0, k.a1].map((e) => Math.hypot(dx - Math.cos(e) * k.r, dz - Math.sin(e) * k.r)));
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The point `n` points along `line` from its goal; past its start it goes on straight. */
function along({ pts, y }: Line, n: number): { x: number; z: number; y: number } {
  const k = Math.max(0, Math.min(pts.length - 2, Math.floor(n)));
  const [a, b, t] = [pts[k]!, pts[k + 1]!, n - k];
  const [ya, yb] = [y[k], y[k + 1] ?? y[k]];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: ya === undefined ? NaN : ya + (yb! - ya) * Math.min(1, t) };
}

/** `route` with each corner rounded over `r` m at most, never past the middle of a leg. */
export function rounded(route: readonly Spot[], r: number): Spot[] {
  const pts = route.filter((p, i) => i === 0 || Math.hypot(p.x - route[i - 1]!.x, p.z - route[i - 1]!.z) > 0.05);
  const out: Spot[] = [pts[0]!];
  for (let k = 1; k < pts.length - 1; k++) {
    const [a, b, c] = [pts[k - 1]!, pts[k]!, pts[k + 1]!];
    const [la, lc] = [Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(c.x - b.x, c.z - b.z)];
    const cut = Math.min(r, la / 2, lc / 2);
    const p = { x: b.x + ((a.x - b.x) / la) * cut, z: b.z + ((a.z - b.z) / la) * cut };
    const q = { x: b.x + ((c.x - b.x) / lc) * cut, z: b.z + ((c.z - b.z) / lc) * cut };
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      out.push({ x: (1 - t) ** 2 * p.x + 2 * t * (1 - t) * b.x + t * t * q.x, z: (1 - t) ** 2 * p.z + 2 * t * (1 - t) * b.z + t * t * q.z });
    }
  }
  if (pts.length > 1) out.push(pts.at(-1)!);
  return out;
}

/** Points every `step` m from the line's end back to its start, so that a new start moves none of them. */
export function spaced(line: readonly Spot[], step: number): Spot[] {
  const out: Spot[] = [line.at(-1)!];
  let need = step;
  for (let k = line.length - 1; k > 0; k--) {
    const [a, b] = [line[k]!, line[k - 1]!];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let s = need;
    for (; s <= len; s += step) out.push({ x: a.x + ((b.x - a.x) * s) / len, z: a.z + ((b.z - a.z) * s) / len });
    need = s - len;
  }
  return out;
}
