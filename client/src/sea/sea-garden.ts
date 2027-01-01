import { WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { tideDrop } from '../world/tide-level';
import { growCoral, KINDS, SHAPES, type Kind, type Part, type Shape } from './coral';
import { lilyClump, lilyFar } from './reef-art';
import { Herd, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

/** Reef clumps per bloom level per island, per tier. */
const PER_LEVEL: TierCount = [2, 4, 5, 6];
/** Metres kept between two clumps' middles, and a clump's own reach. */
const APART = 5.5;
export const CLUMP = 1.9;
/** From how far (m) a clump is drawn in few triangles, per tier. */
const FAR: TierCount = [16, 26, 40, 60];

/** A coral clump: its pieces, each with its slot in the herds of its shape, and how it was last drawn. */
interface Coral {
  readonly spot: number;
  readonly lead: Kind;
  readonly pieces: readonly (readonly [part: Part, slot: number])[];
  at: number;
  drop: number;
}

/**
 * The sea wakes up: corals and water lilies round each island's shore, more the more of its section is done (bloom 0-4).
 * Nothing ever leaves: a clump that showed stays for the visit. Each coral grows from its own seed, in its island's colours.
 */
export class SeaGarden implements SeaSystem {
  private readonly lilies: readonly [near: Herd, far: Herd];
  private readonly shapes = new Map<Shape, readonly [near: Herd, far: Herd]>();
  readonly corals: Coral[] = [];
  readonly spots: { x: number; z: number; yaw: number; size: number; island: number; level: number }[] = [];
  private readonly shown: number[];
  private readonly far: number;

  constructor(env: SeaEnv, islands: readonly { index: number; x: number; z: number; radius: number; section?: { readonly id: number } | null }[], keepClear: (x: number, z: number) => boolean, course: number) {
    const per = tierCount(PER_LEVEL, env.tier);
    this.far = tierCount(FAR, env.tier);
    const rand = seededRandom(77);
    for (const i of islands) {
      for (let level = 1; level <= 4; level++) {
        for (let k = 0; k < per; k++) {
          for (let tries = 0; tries < 30; tries++) {
            const a = rand() * Math.PI * 2;
            const r = i.radius + 5 + rand() * 11;
            const x = i.x + Math.cos(a) * r;
            const z = i.z + Math.sin(a) * r;
            if (!keepClear(x, z) || this.spots.some((s) => Math.hypot(x - s.x, z - s.z) < APART)) continue;
            this.spots.push({ x, z, yaw: rand() * 6.28, size: 1.05 + rand() * 0.35, island: i.index, level });
            break;
          }
        }
      }
    }
    this.shown = islands.map(() => 0);
    const reefOf = new Map(islands.map((i) => [i.index, course * 31 + (i.section?.id ?? i.index)]));
    const count = new Map<Shape, number>();
    const own = new Map<number, number>();
    this.spots.forEach((s, k) => {
      if (k % 2) return;
      const reef = reefOf.get(s.island)!;
      const n = own.get(s.island) ?? 0;
      own.set(s.island, n + 1);
      const seed = reef * 1009 + n;
      // Its two nearest neighbours are led by other kinds.
      const near = this.corals.filter((c) => this.spots[c.spot]!.island === s.island).sort((a, b) => this.away(a, s) - this.away(b, s)).slice(0, 2).map((c) => c.lead);
      const free = KINDS.filter((kind) => !near.includes(kind));
      const lead = free[Math.floor(seededRandom(seed)() * free.length)]!;
      const pieces = growCoral(seed, reef, lead).map((part) => {
        const slot = count.get(part.shape) ?? 0;
        count.set(part.shape, slot + 1);
        return [part, slot] as const;
      });
      this.corals.push({ spot: k, lead, pieces, at: -1, drop: 0 });
    });
    for (const [shape, n] of count) this.shapes.set(shape, [false, true].map((far) => new Herd(SHAPES[shape](far), env.kit.sceneryTinted, n)) as [Herd, Herd]);
    for (const { pieces } of this.corals) for (const [part, slot] of pieces) for (const h of this.shapes.get(part.shape)!) h.tint(slot, part.colour);
    this.lilies = [lilyClump, lilyFar].map((g) => new Herd(g(), env.kit.sceneryInstanced, this.spots.length)) as [Herd, Herd];
    for (const { mesh } of this.herds) {
      mesh.name = 'reef';
      env.add(mesh);
    }
  }

  private get herds(): Herd[] {
    return [...this.lilies, ...[...this.shapes.values()].flat()];
  }

  private away(c: Coral, to: { readonly x: number; readonly z: number }): number {
    const s = this.spots[c.spot]!;
    return Math.hypot(s.x - to.x, s.z - to.z);
  }

  /** Which of its two herds draws clump `k` now, -1 for none. */
  private lod(ctx: SeaContext, k: number): number {
    const s = this.spots[k]!;
    const eye = ctx.camera.position;
    return s.level > (this.shown[s.island] ?? 0) || !ctx.sees(s.x, s.z) ? -1 : Math.hypot(s.x - eye.x, s.z - eye.z) < this.far ? 0 : 1;
  }

  update(ctx: SeaContext): void {
    for (const i of ctx.islands) this.shown[i.index] = Math.max(this.shown[i.index] ?? 0, i.bloom);
    // A lily rides the swell; a coral stands on its stone, so it is laid again only when it changes.
    for (let k = 1; k < this.spots.length; k += 2) {
      const s = this.spots[k]!;
      const at = this.lod(ctx, k);
      this.lilies.forEach((h, lod) => (lod === at ? h.set(k, s.x, WATER_Y + Math.sin(ctx.time * 0.8 + k) * 0.04, s.z, s.yaw, 0, 0, s.size) : h.hide(k)));
    }
    for (const h of this.lilies) h.commit();
    let changed = false;
    for (const c of this.corals) {
      const s = this.spots[c.spot]!;
      const at = this.lod(ctx, c.spot);
      const drop = tideDrop(s.x, s.z);
      if (at === c.at && drop === c.drop) continue;
      Object.assign(c, { at, drop });
      changed = true;
      const [sin, cos] = [Math.sin(s.yaw) * s.size, Math.cos(s.yaw) * s.size];
      for (const [p, slot] of c.pieces) {
        this.shapes.get(p.shape)!.forEach((h, lod) => (lod === at ? h.set(slot, s.x + p.x * cos + p.z * sin, WATER_Y + p.y * s.size, s.z - p.x * sin + p.z * cos, s.yaw + p.yaw, p.lean, 0, p.wide * s.size, p.high * s.size) : h.hide(slot)));
      }
    }
    if (changed) for (const pair of this.shapes.values()) for (const h of pair) h.commit();
  }

  dispose(): void {
    for (const h of this.herds) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
