import { BufferGeometry, BufferAttribute, Color, Matrix4, Quaternion, Vector3, type InterleavedBufferAttribute } from 'three';
import type { Placement, TerrainPart } from './dressing';
import type { BakedModel } from './model-library';
import { plantZone, type Meadow, type PlantCell } from './planting';
import { hangingCloth } from './flag-cloth';
import { bakeAo } from './landmarks/shapes';
import { aimRipples } from './water-motion';
import { tagSurface } from './surfaces';
import { MeshMerge, SolidsMerge, solidsTree, transferables, type MeshArrays, type PartArrays, type SolidsTree } from './district-merge';
import { weldChunks, type WeldedMesh } from './chunk-weld';
import { sealedPlacement } from './model-seal';

/** Where placed models come from: the page's `ModelLibrary`, or its copy in the build worker. */
export interface ModelSource {
  get(id: string): BakedModel;
}

/** What one district's dressing is prepared from (pure data: the same on the main thread and in the build worker). */
export interface PrepInput {
  readonly terrain: readonly TerrainPart[];
  readonly placements: readonly Placement[];
  readonly blockers: readonly BufferGeometry[];
  readonly meadows?: readonly Meadow[] | undefined;
  /** Keep the minor dressing (all tiers but low). */
  readonly minor: boolean;
  /** Keep the rich dressing and tag surfaces (xhigh). */
  readonly rich: boolean;
  /** Small parts in a mesh of their own, for the tiers that draw them near only and without a shadow. */
  readonly apart?: boolean | undefined;
  /** Merge by place (`District.wide`). */
  readonly wide?: boolean | undefined;
}

/** Meshes a district's parts are merged into, by what they are. */
export const KINDS = 7;
/** What a place of a wide island holds, in the order its one mesh draws them: detail, small parts, what throws no shadow, big shapes, the plain far trees. */
const RUNS = [[1, 2], [4], [3], [0], [6]] as const;
/** Metres each way of a place on a wide island. */
const PLACE = 18;

/** A district's merged meshes (big shapes, detail, minor, what throws no shadow, small parts; a run of a wide one's rim; a wide one's places each one mesh; welded per chunk), each chunk's bounding sphere and the collision tree. */
export interface Prepped {
  readonly meshes: readonly (WeldedMesh | null)[];
  /** A wide island's places: where each of `RUNS` starts in the mesh and where the last ends (indices), by mesh. */
  readonly runs?: ReadonlyMap<number, readonly number[]> | undefined;
  /** Per mesh: x, y, z, radius of each CHUNK_VERTICES chunk. */
  readonly spheres: readonly Float32Array[];
  readonly tree: SolidsTree | null;
  readonly plants: readonly PlantCell[];
}

/** Vertices per district mesh chunk: one short upload, and small enough that what stands behind the player is not drawn. */
export const CHUNK_VERTICES = 3 * 1024;
/** Vertices a place of a wide island may hold: what a 16-bit index reaches. */
const PLACE_VERTICES = 65535;

/**
 * Places, colours and merges a district's dressing and builds its collision BVH: one yield per placed part, so the main
 * thread can run it in frame slices; the build worker runs it straight through.
 */
export function* prepDistrict(input: PrepInput, lib: ModelSource): Generator<void, Prepped> {
  const tag = (g: BufferGeometry, id: string) => (input.rich && !g.getAttribute('surface') ? tagSurface(g, id) : g);
  // Each part is appended to its mesh as it is placed: no merge pass, nothing big left for one slice.
  const meshes = Array.from({ length: KINDS }, () => new MeshMerge());
  const places = new Map<string, number>();
  const solid = new SolidsMerge();
  let rims = 0;
  const add = (g: BufferGeometry, mesh: number, isSolid: boolean, place?: string) => {
    const p = partArrays(g);
    const kind = mesh === 0 ? baseMesh(p.position, input.apart === true) : mesh;
    for (const [key, some] of mesh === 5 ? [[`rim${rims++}`, p] as const] : input.wide ? (place ? [[place, p] as const] : byPlace(p)) : [['', p] as const]) {
      if (!places.has(key)) {
        places.set(key, places.size);
        if (places.size > 1) meshes.push(...Array.from({ length: KINDS }, () => new MeshMerge()));
      }
      meshes[places.get(key)! * KINDS + kind]!.add(some);
    }
    if (isSolid) solid.add(p.position);
  };
  // A tree's shadow is its plain twin's where small parts throw none.
  const twins = input.wide || (input.apart && input.minor);
  for (const t of input.terrain) {
    if (t.lod === 'far' && !twins) continue;
    add(tag(withSway(t.geometry, false, 1), ''), t.rim ? 5 : t.lod === 'far' ? 6 : t.lod === 'near' && twins ? (input.wide ? 4 : 3) : t.detail ? 1 : t.shadeless ? 3 : 0, t.solid, t.place);
    yield;
  }
  for (const p of input.placements) {
    if ((p.minor && !input.minor) || (p.rich && !input.rich)) continue;
    const kind = p.minor || p.rich ? 2 : p.detail ? 1 : 0;
    const model = tag(placeModel(p, lib), p.id);
    // A stall stays whole: without its small parts it loses its legs.
    if (input.wide && input.apart && kind === 0 && !/stall-(red|green)|cart/.test(p.id)) {
      const { body, small } = byTouch(model);
      if (body) add(body, 0, p.solid);
      if (small) add(small, 4, p.solid);
    } else add(model, kind, p.solid);
    yield;
  }
  for (const b of input.blockers) solid.add(floats((b.index ? b.toNonIndexed() : b).getAttribute('position')));
  const position = solid.finish();
  if (position) yield;
  const runs = input.wide ? new Map<number, number[]>() : undefined;
  const merged = runs ? joinPlaces(meshes, runs) : meshes.map((m) => m.finish());
  yield;
  const chunk = runs ? PLACE_VERTICES : CHUNK_VERTICES;
  if (!runs) {
    for (const [k, m] of merged.entries()) {
      // A rim's run stays as it is: it is one piece already.
      if (!m || k % KINDS === 5) continue;
      merged[k] = yield* nearTogether(m, chunk);
    }
  }
  const spheres = merged.map((m) => chunkSpheres(m, chunk));
  const welded: (WeldedMesh | null)[] = [];
  for (const m of merged) welded.push(m ? yield* weldChunks(m, chunk) : null);
  const plants: PlantCell[] = [];
  for (const m of input.meadows ?? []) {
    yield;
    plants.push(...plantZone(m));
  }
  return { meshes: welded, runs, spheres, tree: position ? solidsTree(position) : null, plants };
}

/** A wide island's meshes, `KINDS` to a place, joined to one for each place and one for each run of its rim. */
function joinPlaces(meshes: readonly MeshMerge[], runs: Map<number, number[]>): (MeshArrays | null)[] {
  const out: (MeshArrays | null)[] = [];
  for (let at = 0; at < meshes.length; at += KINDS) {
    const list = meshes.slice(at, at + KINDS).map((m) => m.finish());
    const place = new MeshMerge();
    const starts = [0];
    for (const kinds of RUNS) {
      let n = starts.at(-1)!;
      for (const k of kinds) if (list[k]) place.add(list[k]!), (n += list[k]!.sway.length);
      starts.push(n);
    }
    if (starts.at(-1)! > PLACE_VERTICES) throw new Error('mooblox: a place too full for one mesh');
    if (starts.at(-1)!) runs.set(out.length, starts);
    out.push(place.finish(), null, null, null, null, list[5]!, null);
  }
  return out;
}

/** The place a part stands in, or the pieces of one that runs through several. */
function byPlace(p: PartArrays): Map<string, PartArrays> {
  const at = p.position;
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < at.length; i += 3) x0 = Math.min(x0, at[i]!), x1 = Math.max(x1, at[i]!), z0 = Math.min(z0, at[i + 2]!), z1 = Math.max(z1, at[i + 2]!);
  const key = (x: number, z: number): string => `${Math.round(x / PLACE)},${Math.round(z / PLACE)}`;
  if (Math.max(x1 - x0, z1 - z0) < PLACE * 0.7) return new Map([[key((x0 + x1) / 2, (z0 + z1) / 2), p]]);
  const lists = new Map<string, number[]>();
  for (let t = 0; t < at.length / 9; t++) {
    const k = key((at[t * 9]! + at[t * 9 + 3]! + at[t * 9 + 6]!) / 3, (at[t * 9 + 2]! + at[t * 9 + 5]! + at[t * 9 + 8]!) / 3);
    if (lists.has(k)) lists.get(k)!.push(t);
    else lists.set(k, [t]);
  }
  return new Map([...lists].map(([k, tris]) => [k, someOf(p, tris)]));
}

/** The triangles `tris` of a part. */
function someOf(p: PartArrays, tris: readonly number[]): PartArrays {
  const take = (from: Float32Array, size: number): Float32Array => {
    const to = new Float32Array(tris.length * 3 * size);
    tris.forEach((t, i) => to.set(from.subarray(t * 3 * size, (t + 1) * 3 * size), i * 3 * size));
    return to;
  };
  return { position: take(p.position, 3), normal: take(p.normal, 3), color: take(p.color, p.colorSize), colorSize: p.colorSize, sway: take(p.sway, 1), surface: p.surface && take(p.surface, 1) };
}

/** A mesh with its triangles ordered so that each `chunk`-vertex run holds what stands together: what is behind the player is not drawn. */
function* nearTogether(m: MeshArrays, chunk: number): Generator<void, MeshArrays> {
  const at = m.position;
  const n = at.length / 9;
  const mid = [0, 2].map((k) => Float32Array.from({ length: n }, (_, t) => at[t * 9 + k]! + at[t * 9 + k + 3]! + at[t * 9 + k + 6]!));
  /** How far triangles reach over the ground, times how many they are. */
  const cost = (tris: readonly number[]): number => {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const t of tris) for (let i = t * 9; i < t * 9 + 9; i += 3) x0 = Math.min(x0, at[i]!), x1 = Math.max(x1, at[i]!), z0 = Math.min(z0, at[i + 2]!), z1 = Math.max(z1, at[i + 2]!);
    return Math.hypot(x1 - x0, z1 - z0) * tris.length;
  };
  const halve = function* (tris: readonly number[]): Generator<void, readonly number[]> {
    if (tris.length * 3 <= chunk) return tris;
    let best: readonly (readonly number[])[] = [];
    let least = Infinity;
    for (const along of mid) for (const way of [1, -1]) {
      const sorted = [...tris].sort((a, b) => way * (along[a]! - along[b]!) || a - b);
      for (let cut = chunk / 3; cut < tris.length; cut += chunk / 3) {
        const two = [sorted.slice(0, cut), sorted.slice(cut)];
        const c = cost(two[0]!) + cost(two[1]!);
        if (c < least) least = c, best = two;
      }
      yield;
    }
    // The run that is not full comes last.
    return [...(yield* halve(best[0]!)), ...(yield* halve(best[1]!))];
  };
  return someOf(m, yield* halve(Array.from({ length: n }, (_, t) => t)));
}

/** A part no bigger than this (m) is small: a barrel, a bucket, a window's trim. */
const SMALL = 1.75;

/** A part no higher than this (m) lies flat: paving, a step. */
const FLAT = 0.21;

/** A model as its main body and its small parts (a window, a flower box): those that touch no part of the body. */
function byTouch(g: BufferGeometry): Record<'body' | 'small', BufferGeometry | null> {
  const p = floats(g.getAttribute('position'));
  const n = p.length / 9;
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const top = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const corner = new Map<string, number>();
  for (let v = 0; v < p.length; v += 3) {
    const key = `${Math.round(p[v]! * 1000)},${Math.round(p[v + 1]! * 1000)},${Math.round(p[v + 2]! * 1000)}`;
    const other = corner.get(key);
    if (other === undefined) corner.set(key, Math.floor(v / 9));
    else up[top(Math.floor(v / 9))] = top(other);
  }
  const box = new Map<number, number[]>();
  for (let v = 0; v < p.length; v++) {
    const t = top(Math.floor(v / 9));
    const b = box.get(t) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    b[v % 3] = Math.min(b[v % 3]!, p[v]!), b[(v % 3) + 3] = Math.max(b[(v % 3) + 3]!, p[v]!);
    box.set(t, b);
  }
  // Turned any way: a box round it is up to 1.4 times as wide.
  const small = (t: number): boolean => [0, 1, 2].every((k) => box.get(t)![k + 3]! - box.get(t)![k]! < SMALL * 1.4);
  const pick = (want: boolean): BufferGeometry | null => {
    const mine = Array.from({ length: n }, (_, i) => i).filter((i) => small(top(i)) === want);
    if (!mine.length) return null;
    const some = someOf(partArrays(g), mine);
    const out = new BufferGeometry();
    for (const [name, a, size] of [['position', some.position, 3], ['normal', some.normal, 3], ['color', some.color, some.colorSize], ['sway', some.sway, 1], ['surface', some.surface, 1]] as const) if (a) out.setAttribute(name, new BufferAttribute(a, size));
    return out;
  };
  return { body: pick(false), small: pick(true) };
}

/** The mesh a big shape belongs to: 3 what throws no shadow to be seen (a cliff or a rock over the water, a flat part), 4 a small part, else 0. */
function baseMesh(p: Float32Array, apart: boolean): number {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < p.length; i++) low[i % 3] = Math.min(low[i % 3]!, p[i]!), high[i % 3] = Math.max(high[i % 3]!, p[i]!);
  if (low[1]! < -1 && high[1]! < 0.6) return 3;
  if (apart && high.every((h, k) => h - low[k]! < SMALL)) return 4;
  return high[1]! - low[1]! < FLAT ? 3 : 0;
}

/** The bounding sphere (centre of the box, farthest vertex) of each `chunk`-vertex run of a merged mesh. */
function chunkSpheres(m: MeshArrays | null, chunk: number): Float32Array {
  if (!m) return new Float32Array(0);
  const p = m.position;
  const n = p.length / 3;
  const out = new Float32Array(Math.ceil(n / chunk) * 4);
  for (let a = 0, k = 0; a < n; a += chunk, k += 4) {
    const b = Math.min(n, a + chunk);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = a * 3; i < b * 3; i += 3) {
      x0 = Math.min(x0, p[i]!);
      x1 = Math.max(x1, p[i]!);
      y0 = Math.min(y0, p[i + 1]!);
      y1 = Math.max(y1, p[i + 1]!);
      z0 = Math.min(z0, p[i + 2]!);
      z1 = Math.max(z1, p[i + 2]!);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    let r2 = 0;
    for (let i = a * 3; i < b * 3; i += 3) r2 = Math.max(r2, (p[i]! - cx) ** 2 + (p[i + 1]! - cy) ** 2 + (p[i + 2]! - cz) ** 2);
    out.set([cx, cy, cz, Math.sqrt(r2)], k);
  }
  return out;
}

/** Runs a prep to the end (the build worker, or a build that must finish now). */
export function runPrep(work: Generator<void, Prepped>): Prepped {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/** Every buffer of a prep result, for a zero-copy transfer. */
export function preppedTransferables(p: Prepped): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>(p.tree ? transferables(p.tree) : []);
  for (const a of [...p.spheres, ...p.plants.flatMap((c) => [c.grass, c.flowers])]) out.add(a.buffer as ArrayBuffer);
  for (const m of p.meshes) {
    if (!m) continue;
    for (const a of [m.position, m.normal, m.color, m.sway, m.surface, m.index, m.chunks]) if (a) out.add(a.buffer as ArrayBuffer);
  }
  return [...out];
}

/** Keeps position, normal, colour and a builder's surface ids only, plus a `sway` weight that grows with height above the base (else a builder's own `sway` codes, `water-motion.ts`). */
export function withSway(g: BufferGeometry, sway: boolean, height: number, baseY = 0): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  const own = !sway && flat.getAttribute('sway');
  for (const name of Object.keys(flat.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'color' && name !== 'surface' && !(own && name === 'sway')) flat.deleteAttribute(name);
  }
  if (!flat.getAttribute('normal')) flat.computeVertexNormals();
  const nrm = flat.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) {
    // Degenerate triangles get zero normals, which shade as NaN and bloom over the whole frame.
    if (nrm.getX(i) === 0 && nrm.getY(i) === 0 && nrm.getZ(i) === 0) nrm.setXYZ(i, 0, 1, 0);
  }
  const pos = flat.getAttribute('position');
  if (!flat.getAttribute('color')) {
    flat.setAttribute('color', new BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3));
  }
  if (own) return flat;
  const w = new Float32Array(pos.count);
  if (sway) {
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, (pos.getY(i) - baseY) / height);
      w[i] = t * t * Math.min(1.5, height / 3);
    }
  }
  flat.setAttribute('sway', new BufferAttribute(w, 1));
  return flat;
}

/** A placed part as plain arrays for its mesh merge. */
function partArrays(g: BufferGeometry): PartArrays {
  const color = g.getAttribute('color');
  const surface = g.getAttribute('surface');
  return {
    position: floats(g.getAttribute('position')),
    normal: floats(g.getAttribute('normal')),
    color: floats(color),
    colorSize: color.itemSize,
    sway: floats(g.getAttribute('sway')),
    surface: surface ? floats(surface) : null,
  };
}

/** An attribute's values as a Float32Array (as is when it already is one; converted when normalized, interleaved or not float). */
export function floats(a: BufferAttribute | InterleavedBufferAttribute): Float32Array {
  const arr = (a as BufferAttribute).array;
  if (!(a as InterleavedBufferAttribute).isInterleavedBufferAttribute && arr instanceof Float32Array && !a.normalized && arr.length === a.count * a.itemSize) return arr;
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return out;
}

function placeModel(p: Placement, lib: ModelSource): BufferGeometry {
  const m = lib.get(p.id);
  const s = p.width ? p.width / m.width : p.height / m.height;
  const g = sealedPlacement(p, m).clone();
  if (p.tint !== undefined) tint(g, p.tint);
  if (p.roof !== undefined) repaintRoof(g, p.roof);
  g.applyMatrix4(new Matrix4().compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.yaw), new Vector3(s, s, s)));
  const out = withSway(g, p.sway === true, p.height, p.y);
  if (/fountain/.test(p.id)) aimRipples(out, p.x, p.z, 1);
  else if (/banner/.test(p.id)) hangingCloth(out);
  return p.solid && p.y > -1 ? bakeAo(out, p.y, p.height > 0 ? Math.min(1.2, Math.max(0.3, p.height * 0.5)) : 0.6, 0.24) : out;
}

/** Recolours the strongly green faces (the kit's roofs) keeping their shading. */
function repaintRoof(g: BufferGeometry, hex: number): void {
  const c = new Color(hex);
  const col = g.getAttribute('color');
  for (let i = 0; i < col.count; i++) {
    const r = col.getX(i);
    const gr = col.getY(i);
    const b = col.getZ(i);
    if (gr > r * 1.25 && gr > b * 1.1) {
      const l = gr / 0.55;
      col.setXYZ(i, c.r * l, c.g * l, c.b * l);
    }
  }
}

function tint(g: BufferGeometry, hex: number): void {
  const c = new Color(hex);
  const col = g.getAttribute('color');
  for (let i = 0; i < col.count; i++) {
    col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b);
  }
}
