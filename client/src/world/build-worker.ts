import type { WorldData } from '../domain/types';
import { unpackCourse, type LaidOut, type PackedCourse } from '../sea/course-dressing';
import type { IsleShape } from '../sea/isle-shapes';
import type { Placement, Rim } from './dressing';
import type { Circle } from './layout';
import type { BakedModel } from './model-library';
import type { ModelSource, PrepInput, Prepped } from './district-prep';
import { packGeometry, type PackedGeometry } from './geometry-pack';
import type { Meadow } from './planting';
import type { SeaMaps } from './sea-maps';

/** Prepares district dressing (placement, colours, merge, collision BVH) somewhere other than the main thread. */
export interface DistrictPrepper {
  /** The district's merged meshes and solids tree; models it uses are read from `lib`. */
  prep(input: PrepInput, lib: ModelSource): Promise<Prepped>;
  /** `prep` posted in parts of about PART_BYTES, yielding between them: a big district costs no long frame to send. */
  prepParts(input: PrepInput, lib: ModelSource): Generator<void, Promise<Prepped>>;
  /** Sends models ahead (at boot): a job posted mid-play then carries only its own district. */
  share(ids: readonly string[], lib: ModelSource): void;
  /** Lays a whole course out (islands, ports and all that stands on them); `named`: the main island's arch carries its name. */
  layOut(world: WorldData, named: boolean): Promise<LaidOut>;
  /** The tile every sea's waves are read from (made once a page). */
  waves(): Promise<WaveTile>;
  /** The maps of the sea round `islands`. */
  seaMaps(islands: readonly Circle[]): Promise<SeaMaps>;
  /** The islands' shapes on the horizon. */
  isles(shapes: readonly IsleShape[]): Promise<PackedGeometry[]>;
}

type WaveTile = Uint8Array<ArrayBuffer>;

/** Messages to the build worker: a course to lay out, what a sea is drawn from, the models a job needs (each sent once), then the job itself. */
export type WorkerRequest =
  | { readonly kind: 'course'; readonly id: number; readonly world: WorldData; readonly named: boolean }
  | { readonly kind: 'waves'; readonly id: number }
  | { readonly kind: 'sea'; readonly id: number; readonly islands: readonly Circle[] }
  | { readonly kind: 'isles'; readonly id: number; readonly shapes: readonly IsleShape[] }
  | { readonly kind: 'models'; readonly models: readonly { readonly id: string; readonly width: number; readonly height: number; readonly geometry: PackedGeometry }[] }
  | { readonly kind: 'part'; readonly id: number; readonly part: PackedPart }
  | { readonly kind: 'prep'; readonly id: number; readonly input: PackedInput };

/** The build worker's answer to a job. */
export type WorkerReply = { readonly id: number; readonly prepped: Prepped } | { readonly id: number; readonly course: PackedCourse } | { readonly id: number; readonly waves: WaveTile } | { readonly id: number; readonly sea: SeaMaps } | { readonly id: number; readonly isles: PackedGeometry[] };

/** A slice of a job's terrain, placements and blockers, sent ahead of the job (the job appends its own). */
export interface PackedPart {
  readonly terrain: PackedInput['terrain'];
  readonly placements: readonly Placement[];
  readonly blockers: readonly PackedGeometry[];
}

/** Bytes of geometry (or PART_PLACEMENTS placements) per posted part: about 1 ms of structured clone on a slow laptop core. */
export const PART_BYTES = 128 * 1024;
export const PART_PLACEMENTS = 200;

/** A prep input with its geometries packed. */
export interface PackedInput {
  readonly terrain: readonly { readonly geometry: PackedGeometry; readonly solid: boolean; readonly detail: boolean; readonly shadeless?: boolean | undefined; readonly rim?: Rim | undefined; readonly lod?: 'near' | 'far' | undefined; readonly place?: string | undefined }[];
  readonly placements: readonly Placement[];
  readonly blockers: readonly PackedGeometry[];
  readonly meadows?: readonly Meadow[] | undefined;
  readonly minor: boolean;
  readonly rich: boolean;
  readonly apart?: boolean | undefined;
  readonly wide?: boolean | undefined;
}

/** The build worker behind a promise per job (one worker, jobs in order). */
export class WorkerPrep implements DistrictPrepper {
  private readonly worker: Worker;
  private readonly waiting = new Map<number, { resolve: (r: WorkerReply) => void; reject: (e: Error) => void }>();
  private readonly sent = new Set<string>();
  private next = 0;
  private tile: Promise<WaveTile> | null = null;
  /** False once the worker failed (blocked or crashed): callers build inline from then on. */
  ok = true;

  constructor() {
    this.worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<WorkerReply>) => {
      const done = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      done?.resolve(e.data);
    };
    this.worker.onerror = (e) => {
      this.ok = false;
      for (const w of this.waiting.values()) w.reject(new Error(`mooblox: build worker failed: ${e.message}`));
      this.waiting.clear();
    };
  }

  prep(input: PrepInput, lib: ModelSource): Promise<Prepped> {
    const parts = this.prepParts(input, lib);
    for (;;) {
      const r = parts.next();
      if (r.done) return r.value;
    }
  }

  *prepParts(input: PrepInput, lib: ModelSource): Generator<void, Promise<Prepped>> {
    if (!this.ok) return Promise.reject(new Error('mooblox: build worker failed'));
    this.share(input.placements.map((p) => p.id), lib);
    const id = this.next++;
    let part: { terrain: PackedInput['terrain'][number][]; placements: Placement[]; blockers: PackedGeometry[] } = { terrain: [], placements: [], blockers: [] };
    let bytes = 0;
    const full = () => bytes >= PART_BYTES || part.placements.length >= PART_PLACEMENTS;
    // Every full part goes now and the next one waits for a later slice; the job carries the remainder.
    const flush = () => {
      this.post({ kind: 'part', id, part });
      part = { terrain: [], placements: [], blockers: [] };
      bytes = 0;
    };
    for (const t of input.terrain) {
      const geometry = packGeometry(t.geometry);
      part.terrain.push({ geometry, solid: t.solid, detail: t.detail, shadeless: t.shadeless, rim: t.rim, lod: t.lod, place: t.place });
      bytes += packedBytes(geometry);
      if (full()) {
        flush();
        yield;
      }
    }
    for (const p of input.placements) {
      part.placements.push(p);
      if (full()) {
        flush();
        yield;
      }
    }
    for (const b of input.blockers) {
      const geometry = packGeometry(b);
      part.blockers.push(geometry);
      bytes += packedBytes(geometry);
      if (full()) {
        flush();
        yield;
      }
    }
    if (!this.ok) return Promise.reject(new Error('mooblox: build worker failed'));
    const packed: PackedInput = { ...part, meadows: input.meadows, minor: input.minor, rich: input.rich, apart: input.apart, wide: input.wide };
    return this.ask({ kind: 'prep', id, input: packed }).then((r) => (r as { prepped: Prepped }).prepped);
  }

  share(ids: readonly string[], lib: ModelSource): void {
    const models: { id: string; width: number; height: number; geometry: PackedGeometry }[] = [];
    for (const id of ids) {
      if (this.sent.has(id)) continue;
      this.sent.add(id);
      const m: BakedModel = lib.get(id);
      models.push({ id, width: m.width, height: m.height, geometry: packGeometry(m.geometry) });
    }
    if (models.length) this.post({ kind: 'models', models });
  }

  layOut(world: WorldData, named: boolean): Promise<LaidOut> {
    return this.ask({ kind: 'course', id: this.next++, world, named }).then((r) => unpackCourse((r as { course: PackedCourse }).course));
  }

  waves(): Promise<WaveTile> {
    return (this.tile ??= this.ask({ kind: 'waves', id: this.next++ }).then((r) => (r as { waves: WaveTile }).waves));
  }

  seaMaps(islands: readonly Circle[]): Promise<SeaMaps> {
    return this.ask({ kind: 'sea', id: this.next++, islands: islands.map(({ x, z, radius }) => ({ x, z, radius })) }).then((r) => (r as { sea: SeaMaps }).sea);
  }

  isles(shapes: readonly IsleShape[]): Promise<PackedGeometry[]> {
    return this.ask({ kind: 'isles', id: this.next++, shapes }).then((r) => (r as { isles: PackedGeometry[] }).isles);
  }

  private ask(m: Extract<WorkerRequest, { id: number }>): Promise<WorkerReply> {
    return new Promise((resolve, reject) => {
      this.waiting.set(m.id, { resolve, reject });
      this.post(m);
    });
  }

  private post(m: WorkerRequest): void {
    this.worker.postMessage(m);
  }
}

function packedBytes(g: PackedGeometry): number {
  let n = g.index?.byteLength ?? 0;
  for (const a of Object.values(g.attributes)) n += a.array.byteLength;
  return n;
}

let shared: WorkerPrep | null | undefined;

/** The page's build worker, or null where workers do not exist or failed (districts are then prepared inline). */
export function sharedPrep(): DistrictPrepper | null {
  if (shared === undefined) {
    shared = typeof Worker === 'undefined' ? null : new WorkerPrep();
    // Drawn while the page still fetches its world.
    shared?.waves().catch(() => undefined);
  }
  return shared?.ok ? shared : null;
}
