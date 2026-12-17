import { DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry, type Material, type Raycaster } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Slot } from './horizon-plan';
import { archGeometry, cloudBankGeometry, NameAtlas, nameGeometry, skyTint, type ArchState } from './rainbow-arch-art';
import { ALL_ARCHES, ARCH, archCourses, archSpot, crossed, type ArchSpot } from './rainbow-arch-plan';

/** Seconds an arch takes to rise out of the sea (or sink back) when the pick moves it. */
const RISE_S = 1.1;
/** Light of its own each band keeps (0-1): a rainbow glows, it is never in shade. */
const GLOW = 0.55;
/** The gold cups' own light: they shine against the sky whichever way the sun falls. */
const CUP_GLOW = 1.1;
/** Seconds of the bright sweep after the boat sails under an arch. */
const PULSE_S = 1.6;
/** Most the far haze tints the bands and clouds, and the names (kept lower so they read). */
const HAZE = 0.45;
const NAME_HAZE = 0.3;
/** Instances over 10 courses: the arch rising and the one sinking. */
const FEW = 2;

/** What an arch shows for its course. */
export interface ArchSource {
  name(course: number): string;
  state(course: number): ArchState;
  /** The course colour: the ring round its open name. */
  colour(course: number): number;
}

/** One drawn arch: its spot, how far up it is (0-1), its rise target, its name cell and its last crossing pulse. */
interface Live {
  readonly spot: ArchSpot;
  rise: number;
  up: boolean;
  readonly cell: number;
  pulse: number;
}

/**
 * The hub's course arches: a rainbow arch standing in open water on each course's slot, a cloud bank on its crest, the
 * course name over the clouds (gold with two gold cups when finished, grey with a padlock when locked). Up to 10 courses
 * every arch stands; over 10 only the picked (else Next) course's, rising out of the sea when the pick moves. Bands, clouds
 * and names are 3 instanced, depth-tested meshes (3 draw calls): islands, the boat and nearer arches cover them. The marked
 * arch shimmers; sailing under an arch sweeps it bright and calls `onCross` (the hook for entering the course, plan L5).
 */
export class RainbowArches {
  readonly group = new Group();
  readonly bands: InstancedMesh;
  readonly clouds: InstancedMesh;
  readonly names: InstancedMesh;
  /** Called when the boat sails under an arch: +1 out to sea, -1 back towards the hub. */
  onCross: (course: number, way: 1 | -1) => void = () => undefined;
  private readonly atlas: NameAtlas;
  private readonly materials: Material[] = [];
  private readonly states: InstancedBufferAttribute;
  private readonly fx: InstancedBufferAttribute;
  private readonly cellUv: InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private readonly spots = new Map<number, ArchSpot>();
  private live: Live[] = [];
  private readonly freeCells: number[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private boat: { x: number; z: number } | null = null;
  private dirty = true;

  constructor(
    private readonly slots: readonly Slot[],
    mouth: { readonly x: number; readonly z: number },
    private readonly source: ArchSource,
  ) {
    for (const s of slots) this.spots.set(s.course, archSpot(s, mouth));
    const all = slots.length <= ALL_ARCHES;
    const n = all ? Math.max(1, slots.length) : FEW;
    this.atlas = new NameAtlas(n);
    this.freeCells = Array.from({ length: n }, (_, i) => n - 1 - i);

    const arch = archGeometry();
    this.states = new InstancedBufferAttribute(new Float32Array(n), 1);
    this.fx = new InstancedBufferAttribute(new Float32Array(n * 2), 2);
    arch.setAttribute('state', this.states);
    arch.setAttribute('fx', this.fx);
    const bandMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    bandMaterial.onBeforeCompile = (shader) => {
      shader.uniforms['archTime'] = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float part;\nattribute float state;\nattribute vec2 fx;\nvarying float vAlong;\nvarying float vPart;\nvarying vec2 vFx;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
if (part > 0.5 && (state < 1.5 || state > 2.5)) transformed = vec3(0.0);
vAlong = atan(position.y + ${ARCH.sink.toFixed(2)}, position.x) / PI;
vFx = fx;
vPart = part;`,
        )
        .replace('#include <color_vertex>', '#include <color_vertex>\nif (state > 0.5 && state < 1.5) vColor.rgb = mix(vColor.rgb, vec3(dot(vColor.rgb, vec3(0.3, 0.59, 0.11))), 0.8);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float archTime;\nvarying float vAlong;\nvarying float vPart;\nvarying vec2 vFx;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
float sweep = vFx.x > 0.5 ? exp(-pow((vAlong - fract(archTime * 0.42) * 1.6 + 0.3) * 7.0, 2.0)) : 0.0;
vec3 sheen = vFx.x > 1.5 ? vec3(1.0, 0.62, 0.25) : vec3(1.0);
totalEmissiveRadiance += diffuseColor.rgb * (vPart > 0.5 ? ${CUP_GLOW.toFixed(2)} : ${GLOW.toFixed(2)}) + sheen * (sweep * 0.55 + vFx.y * 0.7) * (0.35 + diffuseColor.rgb);`,
        );
      skyTint(shader, HAZE);
    };
    this.bands = this.mesh(arch, bandMaterial, n, 'rainbow-arches');

    const cloudMaterial = new MeshBasicMaterial({ vertexColors: true, fog: false });
    cloudMaterial.onBeforeCompile = (shader) => skyTint(shader, HAZE);
    this.clouds = this.mesh(cloudBankGeometry(), cloudMaterial, n, 'arch-clouds');

    const name = nameGeometry();
    this.cellUv = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
    name.setAttribute('cell', this.cellUv);
    // Depth-tested and depth-writing: alpha-tested letters, so nearer arches and islands cover them and they cover nothing on the HUD.
    const nameMaterial = new MeshBasicMaterial({ map: this.atlas.texture, alphaTest: 0.5, side: DoubleSide, fog: false, toneMapped: false });
    nameMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 cell;\nvarying vec4 vCell;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = mix(cell.xy, cell.zw, uv);\nvCell = cell;');
      // From behind the panel the cell is read mirrored back, so the name reads the right way round from both sides.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vCell;')
        .replace(
          '#include <map_fragment>',
          'vec2 nameUv = gl_FrontFacing ? vMapUv : vec2(vCell.x + vCell.z - vMapUv.x, vMapUv.y);\ndiffuseColor *= texture2D(map, nameUv);',
        );
      skyTint(shader, NAME_HAZE);
    };
    this.names = this.mesh(name, nameMaterial, n, 'arch-names');
    this.group.name = 'course-arches';

    if (all) for (const s of slots) this.raise(s.course, 1);
    this.pose();
  }

  /** The courses whose arch stands or is rising. */
  get courses(): number[] {
    return this.live.filter((l) => l.up).map((l) => l.spot.course);
  }

  /** The arch spots drawn now (standing, rising or sinking). */
  get standing(): readonly ArchSpot[] {
    return this.live.map((l) => l.spot);
  }

  /** The arch of `course`, whether or not it stands. */
  spot(course: number): ArchSpot | null {
    return this.spots.get(course) ?? null;
  }

  /** How far up `course`'s arch is (0-1), its name cell and its crossing pulse (checks). */
  state(course: number): { rise: number; cell: number; pulse: number } | null {
    const l = this.live.find((x) => x.spot.course === course);
    return l ? { rise: l.rise, cell: l.cell, pulse: l.pulse } : null;
  }

  /** Repaints every standing name (fonts arrived, or a course's values changed). */
  repaint(): void {
    for (const l of this.live) this.paint(l);
  }

  /**
   * One frame: which arches stand for the pick (`picked`, `next`; only over 10 courses does it move them), their rise and
   * shimmer, and the crossing check for the boat at `boat` (null on foot). Returns true while anything moved.
   */
  update(dt: number, picked: number | null, next: number | null, boat: { x: number; z: number } | null): boolean {
    this.time.value += dt;
    const want = new Set(archCourses(this.slots, picked, next));
    for (const l of this.live) l.up = want.has(l.spot.course);
    for (const c of want) if (!this.live.some((l) => l.spot.course === c)) this.raise(c, 0);
    let moved = this.dirty;
    for (const l of this.live) {
      const target = l.up ? 1 : 0;
      if (l.rise !== target) {
        l.rise = target > l.rise ? Math.min(1, l.rise + dt / RISE_S) : Math.max(0, l.rise - dt / RISE_S);
        moved = true;
      }
      if (l.pulse > 0) {
        l.pulse = Math.max(0, l.pulse - dt / PULSE_S);
        moved = true;
      }
    }
    for (const l of this.live.filter((x) => !x.up && x.rise === 0)) this.drop(l);
    if (boat && this.boat) {
      for (const l of this.live) {
        const way = l.rise > 0.5 ? crossed(l.spot, this.boat, boat) : 0;
        if (way !== 0) {
          l.pulse = 1;
          this.onCross(l.spot.course, way);
        }
      }
    }
    this.boat = boat ? { x: boat.x, z: boat.z } : null;
    if (moved) this.pose();
    this.mark(picked, next);
    this.dirty = false;
    return moved;
  }

  /** The course of the arch `ray` hits first (bands, clouds or name), and how far. */
  hit(ray: Raycaster): { course: number; distance: number } | null {
    for (const mesh of [this.bands, this.clouds, this.names]) mesh.computeBoundingSphere();
    const h = ray.intersectObjects([this.bands, this.clouds, this.names], false)[0];
    const l = h?.instanceId === undefined ? undefined : this.live[h.instanceId];
    return l ? { course: l.spot.course, distance: h!.distance } : null;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.bands, this.clouds, this.names]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const m of this.materials) m.dispose();
    this.atlas.dispose();
  }

  private mesh(geometry: BufferGeometry, material: Material, n: number, name: string): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, n);
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.materials.push(material);
    this.group.add(mesh);
    return mesh;
  }

  /** Adds `course`'s arch at `rise`, on a free name cell (the oldest sinking one gives its cell up when none is free). */
  private raise(course: number, rise: number): void {
    const spot = this.spots.get(course);
    if (!spot) return;
    if (this.freeCells.length === 0) {
      const gone = this.live.find((l) => !l.up);
      if (!gone) return;
      this.drop(gone);
    }
    const l: Live = { spot, rise, up: true, cell: this.freeCells.pop()!, pulse: 0 };
    this.live.push(l);
    this.paint(l);
    this.dirty = true;
  }

  private drop(l: Live): void {
    this.live = this.live.filter((x) => x !== l);
    this.freeCells.push(l.cell);
    this.dirty = true;
  }

  private paint(l: Live): void {
    const c = l.spot.course;
    this.atlas.paint(l.cell, this.source.name(c), this.source.state(c), this.source.colour(c));
  }

  /** Every drawn arch on its spot, risen out of the sea by an ease with a little overshoot. */
  private pose(): void {
    this.live.forEach((l, k) => {
      const t = l.rise;
      const grow = t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      this.q.setFromAxisAngle(this.up, l.spot.yaw);
      this.m.compose(this.p.set(l.spot.x, WATER_Y, l.spot.z), this.q, this.s.setScalar(Math.max(1e-4, grow)));
      for (const mesh of [this.bands, this.clouds, this.names]) mesh.setMatrixAt(k, this.m);
      const state = this.source.state(l.spot.course);
      this.states.setX(k, state === 'locked' ? 1 : state === 'done' ? 2 : 0);
      const [u0, v0, u1, v1] = this.atlas.uv(l.cell);
      this.cellUv.setXYZW(k, u0, v0, u1, v1);
    });
    for (const mesh of [this.bands, this.clouds, this.names]) {
      mesh.count = this.live.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.states.needsUpdate = true;
    this.cellUv.needsUpdate = true;
  }

  /** The shimmer: 1 on the picked arch, 2 (orange) on the Next one; and each arch's crossing pulse. */
  private mark(picked: number | null, next: number | null): void {
    this.live.forEach((l, k) => {
      const c = l.spot.course;
      this.fx.setXY(k, c === picked ? 1 : c === next ? 2 : 0, l.pulse);
    });
    this.fx.needsUpdate = true;
  }
}
