import { layOut } from '../sea/course-dressing';
import { isleShape } from '../sea/isle-shapes';
import type { PackedPart, WorkerReply, WorkerRequest } from './build-worker';
import { prepDistrict, preppedTransferables, runPrep, type ModelSource, type Prepped } from './district-prep';
import type { BakedModel } from './model-library';
import { packGeometry, unpackGeometry } from './geometry-pack';
import { seaMaps, waveTile } from './sea-maps';

/** Build worker: lays courses out, draws the maps of their sea, places, merges and builds the collision BVH of a district's dressing off the main thread. */
const reply = (m: WorkerReply, transfer: Transferable[] = []): void => (self as unknown as Worker).postMessage(m, transfer);
const models = new Map<string, BakedModel>();
const lib: ModelSource = {
  get(id) {
    const m = models.get(id);
    if (!m) throw new Error(`mooblox: build worker has no model ${id}`);
    return m;
  },
};

/** The result with every mesh array copied to its own exact-size buffer (the merges grow theirs by doubling). */
function trimmed(p: Prepped): Prepped {
  const fit = (a: Float32Array) => (a.byteLength === a.buffer.byteLength ? a : a.slice());
  const meshes = p.meshes.map((m) => m && { ...m, position: fit(m.position), normal: fit(m.normal), color: fit(m.color), sway: fit(m.sway), surface: m.surface && fit(m.surface) });
  return { ...p, meshes, tree: p.tree && { ...p.tree, position: fit(p.tree.position) } };
}

/** Parts of jobs still being sent, by job id; a job this many ids behind the newest is dropped. */
const STALE_JOBS = 64;
/** Parts of jobs still being sent, by job id. */
const parts = new Map<number, PackedPart[]>();

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const m = e.data;
  if (m.kind === 'models') {
    for (const k of m.models) models.set(k.id, { geometry: unpackGeometry(k.geometry), width: k.width, height: k.height });
    return;
  }
  if (m.kind === 'course') {
    reply({ id: m.id, course: layOut(m.world, m.named) });
    return;
  }
  if (m.kind === 'waves') {
    const waves = waveTile();
    reply({ id: m.id, waves }, [waves.buffer]);
    return;
  }
  if (m.kind === 'sea') {
    const sea = seaMaps(m.islands);
    reply({ id: m.id, sea }, [sea.shore.px.buffer, sea.shade.px.buffer]);
    return;
  }
  if (m.kind === 'isles') {
    reply({ id: m.id, isles: m.shapes.map((s) => packGeometry(isleShape(s))) });
    return;
  }
  if (m.kind === 'part') {
    const list = parts.get(m.id) ?? [];
    list.push(m.part);
    parts.set(m.id, list);
    return;
  }
  const sent = [...(parts.get(m.id) ?? []), m.input];
  parts.delete(m.id);
  // Jobs are numbered in order: parts of one far older than this were abandoned mid-send (the district was freed).
  for (const id of parts.keys()) if (id < m.id - STALE_JOBS) parts.delete(id);
  const i = { ...m.input, terrain: sent.flatMap((p) => p.terrain), placements: sent.flatMap((p) => p.placements), blockers: sent.flatMap((p) => p.blockers) };
  const prepped = runPrep(
    prepDistrict(
      {
        terrain: i.terrain.map((t) => ({ geometry: unpackGeometry(t.geometry), solid: t.solid, detail: t.detail, ...(t.shadeless ? { shadeless: true } : {}), ...(t.rim ? { rim: t.rim } : {}), ...(t.lod ? { lod: t.lod } : {}), ...(t.place ? { place: t.place } : {}) })),
        placements: i.placements,
        blockers: i.blockers.map(unpackGeometry),
        meadows: i.meadows,
        minor: i.minor,
        rich: i.rich,
        apart: i.apart,
        wide: i.wide,
      },
      lib,
    ),
  );
  const exact = trimmed(prepped);
  reply({ id: m.id, prepped: exact }, preppedTransferables(exact));
};
