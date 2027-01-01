import { Box3, BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RedFormat, Vector3, type Object3D } from 'three';
import { BvhCollider, type Collider } from '../../player/collider';
import type { ColliderPart } from '../../player/composite-collider';
import { WATER_Y } from '../../world/dressing';
import { BED_MAP, TIDE, TIDE_ROOM } from '../../world/tide-level';
import type { Leg } from '../ashore';
import { bedAt, depthAt, reach, ROAD, seen, spotAt, wadeAt, type TidePlace } from './tide-plan';

/** Rows (m past the grass) and columns (rad off the road, to one side) of the bed as it is drawn and walked on. */
const ROWS = [-3, 0, 3, 7, 11, 16, 21, 26, 31, 36, 40, 44, 49, 56] as const;
const COLS = [0, 0.06, 0.12, 0.19, 0.27, 0.35, 0.44, 0.54, 0.65, 0.77, 0.9, 1.04, 1.18, 1.34, 1.5, 1.7, 1.95] as const;
/** The bed's map for the sea: cells to the sides and outwards. */
const MAP = [96, 64] as const;
/** The most (m) the water moves a child in one step of the body: faster than they run. */
const SHOVE = 0.25;
/** Dry sand, wet sand. */
const SAND = [0xe9cf98, 0xcdb188] as const;
/** How far (m) beside the machine's middle the way round it goes. */
const ROUND = 9;
const NONE = new Vector3();

/** The sea's bed behind an island: what is seen of it, what the sea reads of it, and what a child walks on, whom the water never lets in deeper than it may. */
export class TideBed {
  /** The bed and the solids on it, and the water: the camera passes through that. */
  readonly parts: readonly ColliderPart[];
  /** The steps stand: they carry. */
  steps = false;
  /** The sea is taking the machine, the posts and the rocks back: they stop nobody any more. */
  gone = false;
  private readonly map: DataTexture;

  constructor(readonly place: TidePlace, geometry: BufferGeometry, solids: readonly Object3D[], stairs: Object3D) {
    fill(geometry, place);
    this.map = mapOf(place);
    TIDE.uTide.value.set(place.c.x, place.c.z, place.c.radius, 0);
    TIDE.uTideWay.value.set(place.dx, place.dz);
    TIDE.uBed.value = this.map;
    const out = place.c.radius + BED_MAP.to;
    const bounds = new Box3(new Vector3(place.c.x - out, -12, place.c.z - out), new Vector3(place.c.x + out, 9, place.c.z + out));
    const [bed, stand, climb] = [BvhCollider.fromMeshes([new Mesh(geometry)]), BvhCollider.fromMeshes(solids), BvhCollider.fromMeshes([stairs])];
    const loose = (c: Collider, on: () => boolean): Collider => ({
      resolve: (a, b, r) => (on() ? c.resolve(a, b, r) : NONE.set(0, 0, 0)),
      cast: (o, d, far) => (on() ? c.cast!(o, d, far) : null),
    });
    /** The steps carry straight up, so a child who stands on them does not slide down. */
    const level: Collider = {
      resolve: (a, b, r) => {
        const push = climb.resolve(a, b, r);
        return push.y > 0.5 * push.length() ? push.set(0, push.lengthSq() / push.y, 0) : push;
      },
      cast: (o, d, far) => climb.cast(o, d, far),
    };
    const water: Collider = { resolve: (a) => this.shove(a.x, a.z) };
    this.parts = [{ collider: bed, bounds }, { collider: loose(stand, () => !this.gone), bounds }, { collider: loose(level, () => this.steps), bounds }, { collider: water, bounds, open: () => true }];
  }

  /** How far the sea is down in the middle of it. */
  get drop(): number {
    return TIDE.uTide.value.w;
  }
  set drop(m: number) {
    TIDE.uTide.value.w = m;
  }

  /** Whether (x, z) is out on the bed, the beach or the steps rather than on the grass, `from` metres past its edge. */
  out(x: number, z: number, from = 0.3): boolean {
    const { a, d } = seen(this.place, x, z);
    return d > from && Math.abs(a) < TIDE_ROOM.side[1] && d < 60;
  }

  /** Whether the sea has left (x, z). */
  dry(x: number, z: number): boolean {
    return this.out(x, z) && depthAt(this.place, x, z, this.drop) < 0.2;
  }

  /** Whether the water stands too deep for a child there. */
  held(x: number, z: number): boolean {
    return this.over(x, z) > 0;
  }

  /** The way between two places with the bed in it; `lawn` finds the way over the grass. Null when it is not the bed's. */
  route(from: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }, lawn: (a: Leg, b: Leg) => Leg[] | null): Leg[] | null {
    const [a, b] = [this.out(from.x, from.z), this.out(to.x, to.z)];
    const end = { x: to.x, z: to.z, r: 0.5 };
    if (!a && !b) return null;
    if (a && b) return [end];
    const over = a ? lawn(this.top, end) : lawn({ x: from.x, z: from.z, r: 0.5 }, this.top);
    return over && (a ? [...this.up(from), ...over] : [...over, this.top, this.foot, end]);
  }

  /** From out on the bed up onto the grass. */
  up(from: { readonly x: number; readonly z: number }): Leg[] {
    const { a, r, d } = seen(this.place, from.x, from.z);
    if (!this.steps) return [this.foot];
    if (d < ROAD.steps && Math.abs(a * r) < 1.5) return [this.top];
    const side = Math.sin(a) * r < 0 ? -ROUND : ROUND;
    const by = (out: number): Leg => ({ ...spotAt(this.place, side / (this.place.c.radius + out), out), r: 1 });
    return [...(this.atMachine(from.x, from.z) ? [by(Math.max(d, ROAD.machine)), by(ROAD.machine - ROUND)] : []), this.foot, this.top];
  }

  /** Whether (x, z) is on the machine's foot or behind it. */
  atMachine(x: number, z: number): boolean {
    const { a, r, d } = seen(this.place, x, z);
    return d > ROAD.machine - 7.5 && Math.abs(Math.sin(a) * r) < ROUND - 0.5;
  }

  get top(): Leg {
    return { ...spotAt(this.place, 0, ROAD.lawn), r: 0.6 };
  }
  get foot(): Leg {
    return { ...spotAt(this.place, 0, ROAD.foot), r: 0.7 };
  }

  dispose(): void {
    this.drop = 0;
    TIDE.uBed.value = null;
    this.map.dispose();
  }

  /** Metres the water stands over what a child may wade in. */
  private over(x: number, z: number): number {
    const { a, r, d } = seen(this.place, x, z);
    return d < 0 || Math.abs(a) > COLS[COLS.length - 1]! ? 0 : depthAt(this.place, x, z, this.drop) - wadeAt(a, r, this.drop);
  }

  /** The water carries a child who stands too deep up towards the beach. */
  private shove(x: number, z: number): Vector3 {
    const deep = this.over(x, z);
    if (deep <= 0) return NONE.set(0, 0, 0);
    const [dx, dz] = [this.place.c.x - x, this.place.c.z - z];
    const k = Math.min(SHOVE, deep / 0.03) / Math.hypot(dx, dz);
    return NONE.set(dx * k, 0, dz * k);
  }
}

/** The bed's own mesh, filled in where the sea draws back. */
export function bedGeometry(): BufferGeometry {
  const [n, m] = [COLS.length * 2 - 1, ROWS.length];
  const g = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['pools', 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(n * m * size), size));
  const index: number[] = [];
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < n; i++) {
    const k = j * n + i;
    index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
  }
  g.setIndex(index);
  return g;
}

function fill(g: BufferGeometry, p: TidePlace): void {
  const [pos, col, pools] = ['position', 'color', 'pools'].map((n) => g.getAttribute(n) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute];
  const cols = [...COLS.slice(1).map((a) => -a).reverse(), ...COLS];
  const [dry, wet, c] = [new Color(SAND[0]), new Color(SAND[1]), new Color()];
  ROWS.forEach((d, j) => cols.forEach((a, i) => {
    const k = j * cols.length + i;
    const at = spotAt(p, a, d);
    const r = reach(p, a) + d;
    pos.setXYZ(k, at.x, bedAt(a, r, d), at.z);
    c.lerpColors(dry, wet, Math.min(1, Math.max(0, (d - 2) / 12)));
    col.setXYZ(k, c.r, c.g, c.b);
    pools.setX(k, Math.min(1, Math.max(0, (d - 5) / 6)) * Math.min(1, Math.max(0, (Math.abs(a * r) - 4) / 3)));
  }));
  for (const a of [pos, col, pools]) a.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

/** The bed's heights over its bearings and distances, as the sea's shader reads them. */
function mapOf(p: TidePlace): DataTexture {
  const [w, h] = MAP;
  const px = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = ((i + 0.5) / w - 0.5) * 2 * TIDE_ROOM.side[1];
    const r = p.c.radius + BED_MAP.from + ((j + 0.5) / h) * (BED_MAP.to - BED_MAP.from);
    px[j * w + i] = DataUtils.toHalfFloat(Math.max(WATER_Y - 20, bedAt(a, r, r - reach(p, a))));
  }
  const t = new DataTexture(px, w, h, RedFormat, HalfFloatType);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
