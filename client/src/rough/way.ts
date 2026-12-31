import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector2, Vector4, type Material, type ShaderMaterial } from 'three';
import { wayGlsl, type WayKind } from './way-glsl';

export interface WayPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
type Spot = { readonly x: number; readonly z: number };

/** Texels a side of the map; per surface its size (m), how far aside of the way it reads, how far ahead the way shows, the corners' rounding, the points' spacing and how far off it the way is planned again (m). */
const N = 192;
const LAND = { size: 72, aside: 2.4, reach: 32, round: 1.6, step: 0.4, off: 2.6 } as const;
const SEA = { size: 300, aside: 9, reach: 125, round: 26, step: 3, off: 7 } as const;
/** Seconds the way takes to come and go, and how fast it wakes ahead of the kid (m/s, times five at sea). */
const FADE = 0.45;
const WAKE = 26;

/** Which idea the page asks for (`?way=a|b`), null for today's trail. */
export const wayKind = (): WayKind | null => {
  const k = new URLSearchParams(location.search).get('way');
  return k === 'a' || k === 'b' ? k : null;
};

/** The way in the ground: lays the route into a small map the ground's and the sea's own shaders paint it from; no mesh, no draw call. */
export class Way {
  private readonly px = new Uint16Array(N * N * 4);
  private readonly best = new Float32Array(N * N);
  private readonly old = new Float32Array(N * N * 2);
  private readonly map = new DataTexture(this.px, N, N, RGBAFormat, HalfFloatType);
  private readonly uniforms = {
    uWayMap: { value: this.map },
    uWayAt: { value: new Vector4() },
    uWayRun: { value: new Vector4() },
    uWayGoal: { value: new Vector4() },
    uWayIn: { value: new Vector2(1, 0) },
  };
  /** The way as laid (from its start to the goal), the metres left at each point, and whether it is on the water. */
  private line: WayPoint[] = [];
  private left: number[] = [];
  private sea = false;
  private on = false;
  /** Where the map lies, and whether it holds this line. */
  private at: Spot | null = null;
  /** Milliseconds the last laying took (probes). */
  cost = 0;

  constructor(private readonly kind: WayKind) {
    this.map.magFilter = this.map.minFilter = LinearFilter;
    this.map.wrapS = this.map.wrapT = ClampToEdgeWrapping;
  }

  /** Has the lit material `m` paint the way where it is the ground. */
  onGround(m: Material): void {
    const before = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${wayGlsl(this.kind, false)}\nvoid main() {`)
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vHazeWorld);\n#include <fog_fragment>');
      // Grass lies down along the way, as it does under the kid's feet.
      if (shader.vertexShader.includes('attribute vec4 plant;')) {
        shader.vertexShader = shader.vertexShader
          .replace('attribute vec4 plant;', 'attribute vec4 plant;\nuniform highp sampler2D uWayMap;\nuniform vec4 uWayAt, uWayRun;\nuniform vec2 uWayIn;')
          .replace('#include <project_vertex>', `if (uWayAt.w > 0.0) {
  vec4 way = texture2D(uWayMap, (plant.xy - uWayAt.xy) * uWayAt.z + 0.5);
  float ahead = uWayRun.y - way.y - uWayRun.x;
  float lie = (1.0 - smoothstep(1.1, 1.5, abs(way.x))) * smoothstep(-0.5, 0.5, ahead) * (1.0 - smoothstep(uWayIn.y - 1.0, uWayIn.y, ahead)) * (1.0 - smoothstep(uWayRun.z * 0.7, uWayRun.z, ahead));
  transformed.y -= max(0.0, position.y * plant.z - 0.05) * 0.85 * lie * uWayAt.w;
}
#include <project_vertex>`);
      }
    };
    m.customProgramCacheKey = () => `${key()}-way`;
  }

  /** Has the sea paint it (before its first compile; the swell and the low tier's surge copy this shader). */
  onSea(m: ShaderMaterial): void {
    Object.assign(m.uniforms, this.uniforms);
    const low = m.vertexShader.includes('varying float vRim;');
    if (low) m.vertexShader = m.vertexShader.replace('varying float vRim;', 'varying float vRim;\n      varying vec2 vWay;').replace('vec2 p = world.xz;', 'vec2 p = world.xz;\n        vWay = p;');
    const f = m.fragmentShader.replace('void main() {', `${low ? 'varying vec2 vWay;\n' : ''}${wayGlsl(this.kind, true)}\nvoid main() {`);
    m.fragmentShader = low ? f.replace(/\}\s*$/, '  gl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vec3(vWay.x, 0.0, vWay.y));\n      }') : f.replace('#include <fog_fragment>', 'gl_FragColor.rgb = wayPaint(gl_FragColor.rgb, vWorld);\n        #include <fog_fragment>');
  }

  /** Whether a way to `goal` has to be planned: none lies there yet, or the kid left the one that does. */
  wants(p: Spot, goal: Spot, sea: boolean): boolean {
    const end = this.line.at(-1);
    if (!this.on || !end || sea !== this.sea || !this.asked || Math.hypot(goal.x - this.asked.x, goal.z - this.asked.z) > 0.5) return true;
    return this.nearest(p).off > (sea ? SEA : LAND).off;
  }
  private asked: Spot | null = null;

  /** Lays `route` (from the kid to the goal it was `asked` for), or takes the way up; `height` finds the ground under a point near a height. */
  lay(route: readonly WayPoint[] | null, asked: Spot | null, sea: boolean, height: (x: number, z: number, near: number) => number): void {
    this.asked = asked;
    if (!route || route.length < 2) {
      this.on = false;
      return;
    }
    const t0 = performance.now();
    const again = this.on && this.sea === sea && this.line.length > 0 && Math.hypot(this.line.at(-1)!.x - route.at(-1)!.x, this.line.at(-1)!.z - route.at(-1)!.z) < 0.5;
    const { round, step } = sea ? SEA : LAND;
    let y = route[0]!.y;
    this.line = spaced(rounded(route, round), step).map((p) => ({ x: p.x, y: (y = height(p.x, p.z, y)), z: p.z }));
    this.left = new Array<number>(this.line.length).fill(0);
    for (let k = this.line.length - 2; k >= 0; k--) this.left[k] = this.left[k + 1]! + Math.hypot(this.line[k + 1]!.x - this.line[k]!.x, this.line[k + 1]!.z - this.line[k]!.z);
    this.sea = sea;
    this.on = true;
    const g = this.line.at(-1)!;
    this.uniforms.uWayGoal.value.set(g.x, g.y, g.z, 0);
    this.uniforms.uWayIn.value.set(again ? 0 : 1, again ? this.uniforms.uWayIn.value.y : 0);
    if (!again) this.uniforms.uWayAt.value.w = 0;
    this.draw(route[0]!, again);
    this.cost = performance.now() - t0;
  }

  /** Runs its light and lets it follow the kid at `p`; call once per frame. */
  update(dt: number, p: Spot): void {
    const { uWayAt, uWayRun, uWayIn, uWayGoal } = this.uniforms;
    const s = this.sea ? SEA : LAND;
    const to = this.on ? 1 : 0;
    uWayAt.value.w += Math.sign(to - uWayAt.value.w) * Math.min(Math.abs(to - uWayAt.value.w), dt / FADE);
    if (uWayAt.value.w <= 0 || !this.line.length) return;
    if (Math.hypot(p.x - this.at!.x, p.z - this.at!.z) > s.size * 0.12) this.draw(p, false, true);
    const { left } = this.nearest(p);
    uWayRun.value.set(uWayRun.value.x, left, s.reach, uWayRun.value.w + dt);
    uWayIn.value.set(Math.min(1, uWayIn.value.x + dt / FADE), Math.min(s.reach + 9, uWayIn.value.y + dt * WAKE * (this.sea ? 5 : 1)));
    uWayGoal.value.w = this.sea ? 0 : uWayAt.value.w * Math.min(1, Math.max(0, uWayIn.value.y - left) / 2);
  }

  get shown(): boolean {
    return this.on;
  }

  dispose(): void {
    this.map.dispose();
  }

  /** The nearest point of the way to `p`: metres off it, and left from it. */
  private nearest(p: Spot): { off: number; left: number } {
    let off = Infinity;
    let left = 0;
    for (let k = 1; k < this.line.length; k++) {
      const [a, b] = [this.line[k - 1]!, this.line[k]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
      if (d < off) [off, left] = [d, this.left[k - 1]! + (this.left[k]! - this.left[k - 1]!) * t];
    }
    return { off, left };
  }

  /** Writes the line into the map round `mid`: per texel the nearest point of the way. `again`: what lies as it lay before stays lit while the rest fades in. */
  private draw(mid: Spot, again: boolean, moved = false): void {
    const { size, aside } = this.sea ? SEA : LAND;
    const { px, best, old, line, left } = this;
    const cell = size / N;
    const [cx, cz] = [Math.round(mid.x / cell) * cell, Math.round(mid.z / cell) * cell];
    const [ox, oz] = this.at ? [Math.round((cx - this.at.x) / cell), Math.round((cz - this.at.z) / cell)] : [0, 0];
    const zero = this.nearest(mid).left;
    const was = this.uniforms.uWayRun.value.x;
    if (again) for (let i = 0; i < N * N; i++) old.set([DataUtils.fromHalfFloat(px[i * 4]!), DataUtils.fromHalfFloat(px[i * 4 + 1]!) + was], i * 2);
    best.fill(Infinity);
    for (let i = 0; i < N * N; i++) (px[i * 4] = FAR), (px[i * 4 + 3] = 0);
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1]!, line[k]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const len2 = dx * dx + dz * dz || 1e-6;
      const len = Math.sqrt(len2);
      const col = (v: number, c: number): number => (v - c) / cell + N / 2 - 0.5;
      const [i0, i1] = [Math.max(0, Math.ceil(col(Math.min(a.x, b.x) - aside, cx))), Math.min(N - 1, Math.floor(col(Math.max(a.x, b.x) + aside, cx)))];
      const [j0, j1] = [Math.max(0, Math.ceil(col(Math.min(a.z, b.z) - aside, cz))), Math.min(N - 1, Math.floor(col(Math.max(a.z, b.z) + aside, cz)))];
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const [x, z] = [(i + 0.5 - N / 2) * cell + cx - a.x, (j + 0.5 - N / 2) * cell + cz - a.z];
          const u = (x * dx + z * dz) / len2;
          const t = Math.max(0, Math.min(1, u));
          const d = Math.hypot(x - dx * t, z - dz * t);
          const n = j * N + i;
          if (d > aside || d >= best[n]!) continue;
          best[n] = d;
          const s = k === 1 && u < 0 ? (x * dz - z * dx) / len : Math.sign(x * dz - z * dx) * d;
          const go = left[k - 1]! - (k === line.length - 1 ? Math.max(0, u) : k === 1 ? Math.min(1, u) : t) * len;
          px[n * 4] = DataUtils.toHalfFloat(s);
          px[n * 4 + 1] = DataUtils.toHalfFloat(go - zero);
          px[n * 4 + 2] = DataUtils.toHalfFloat(this.sea ? AFLOAT : a.y + (b.y - a.y) * t);
          let same = moved;
          if (again) {
            const [oi, oj] = [i + ox, j + oz];
            const o = oi >= 0 && oi < N && oj >= 0 && oj < N ? (oj * N + oi) * 2 : -1;
            same = o >= 0 && Math.abs(old[o]! - s) < 0.12 && Math.abs(old[o + 1]! - go) < 0.12;
          }
          px[n * 4 + 3] = same ? ONE : 0;
        }
      }
    }
    // Past the way's left side the map stays on that side, so that no reading between two texels crosses its middle.
    for (let n = N; n < N * N - N; n++) {
      if (best[n] === Infinity || !(px[n * 4]! & 0x8000)) continue;
      for (const o of NEXT) if (best[n + o] === Infinity) px[(n + o) * 4] = FAR | 0x8000;
    }
    this.at = { x: cx, z: cz };
    this.uniforms.uWayAt.value.set(cx, cz, 1 / size, this.uniforms.uWayAt.value.w);
    this.uniforms.uWayRun.value.x = zero;
    this.map.needsUpdate = true;
  }
}
const FAR = DataUtils.toHalfFloat(60);
/** The height that says a way is on the water: no ground lies there, and the sea paints no other. */
const AFLOAT = -100;
const ONE = DataUtils.toHalfFloat(1);
const NEXT = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];

/** `route` with each corner rounded over `r` m at most, never past the middle of a leg. */
function rounded(route: readonly Spot[], r: number): Spot[] {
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
  out.push(pts.at(-1)!);
  return out;
}

/** Points every `step` m, counted from the end so that a new start moves none of them. */
function spaced(line: readonly Spot[], step: number): Spot[] {
  const out: Spot[] = [line.at(-1)!];
  let need = step;
  for (let k = line.length - 1; k > 0; k--) {
    const [a, b] = [line[k]!, line[k - 1]!];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let s = need;
    for (; s <= len; s += step) out.push({ x: a.x + ((b.x - a.x) * s) / len, z: a.z + ((b.z - a.z) * s) / len });
    need = s - len;
  }
  out.push(line[0]!);
  return out.reverse();
}
