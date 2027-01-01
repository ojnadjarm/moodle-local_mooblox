import { DoubleSide, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Sphere, Vector3, type BufferGeometry, type Camera, type Material, type Raycaster } from 'three';
import { ofTheDay } from '../world/climate-look';
import type { WorldSign } from '../interaction/pointing';
import { WATER_Y } from '../world/dressing';
import type { Slot } from './horizon-plan';
import { NAME, NameAtlas, nameColour, nameGeometry, type ArchPill, type ArchState } from './arch-name';
import { archGeometry, cloudBankGeometry, cupGeometry, glass, GLASS_ORDER, glassTail, skyTint } from './rainbow-arch-art';
import { ALL_ARCHES, ARCH, archCourses, archSpot, crossed, type ArchSpot } from './rainbow-arch-plan';
import { ArchPortal, portalLight } from './portal';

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
/** Instances over 10 courses: the arch rising, the one a boat came back through and the one sinking. */
const FEW = 3;
/** How much the lit portal brightens its arch's bands. */
const PORTAL_SHEEN = 0.6;

/** The sphere round an arch, its clouds and its name (m), wide enough that a quick turn never shows a gap. */
const AROUND = { y: 16, r: 27 } as const;

/** What an arch shows for its course. */
export interface ArchSource {
  name(course: number): string;
  state(course: number): ArchState;
  /** The pill over the name: the path's Next course, a Later one, or none. */
  tag?(course: number): ArchPill | null;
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
 * course name over the clouds in plain letters (two gold cups beside it when finished, grey with a padlock when locked). Up to 10 courses
 * every arch stands; over 10 only the picked (else Next) course's, rising out of the sea when the pick moves. Bands, clouds
 * and names are 3 instanced, depth-tested meshes, the cups of the finished ones a 4th: islands and the boat cover them; the bands are see-through
 * light, drawn far to near before any other see-through thing. The marked
 * arch shimmers; the open arch a boat heads for lights up as a portal; sailing under an arch sweeps it bright and calls
 * `onCross` (the crossing into the course).
 */
export class RainbowArches {
  readonly group = new Group();
  /** The one portal, lit inside the arch the boat sails for. */
  readonly portal = new ArchPortal();
  readonly bands: InstancedMesh;
  readonly cups: InstancedMesh;
  readonly clouds: InstancedMesh;
  readonly names: InstancedMesh;
  /** Called when the boat sails under an arch: +1 out to sea, -1 back towards the hub. */
  onCross: (course: number, way: 1 | -1) => void = () => undefined;
  private readonly atlas: NameAtlas;
  private readonly materials: Material[] = [];
  private readonly states: InstancedBufferAttribute;
  private readonly fx: InstancedBufferAttribute;
  private readonly cupFx: InstancedBufferAttribute;
  private readonly cellUv: InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private readonly spots = new Map<number, ArchSpot>();
  private live: Live[] = [];
  /** The arches out of the camera's view, last in `live`: not drawn. */
  private away = new Set<Live>();
  private readonly view = new Frustum();
  private readonly ball = new Sphere();
  private readonly freeCells: number[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private boat: { x: number; z: number } | null = null;
  private dirty = true;
  private marked: [number | null, readonly number[]] = [null, []];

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
    const cups = cupGeometry();
    this.cupFx = new InstancedBufferAttribute(new Float32Array(n * 2), 2);
    cups.setAttribute('state', new InstancedBufferAttribute(new Float32Array(n).fill(2), 1));
    cups.setAttribute('fx', this.cupFx);
    const bandMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    bandMaterial.onBeforeCompile = (shader) => {
      shader.uniforms['archTime'] = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float part;\nattribute float state;\nattribute vec2 fx;\nvarying float vAlong;\nvarying float vPart;\nvarying vec2 vFx;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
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
totalEmissiveRadiance += diffuseColor.rgb * (vPart > 0.5 ? ${CUP_GLOW.toFixed(2)} : ${GLOW.toFixed(2)}) + sheen * (sweep * 0.55 + vFx.y * 0.7) * (0.12 + diffuseColor.rgb);
diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + (sweep * 0.3 + vFx.y * 0.35) * (1.0 - vPart)));`,
        );
      skyTint(shader, HAZE, glassTail('vPart'));
    };
    glass(bandMaterial);
    this.bands = this.mesh(arch, bandMaterial, n, 'rainbow-arches');
    // See-through bands blend over what is behind them: drawn first of the see-through things (the horizon is behind the
    // hub's smoke, beams and sparks), the arches far to near from the camera of each frame.
    this.bands.renderOrder = GLASS_ORDER;
    this.cups = this.mesh(cups, bandMaterial, n, 'finish-cups');
    this.cups.renderOrder = GLASS_ORDER - 1;
    this.bands.onBeforeRender = (_r, _s, camera) => {
      this.inView(camera);
      this.fold(camera);
    };

    const cloudMaterial = ofTheDay(new MeshBasicMaterial({ vertexColors: true, fog: false }));
    cloudMaterial.onBeforeCompile = (shader) => skyTint(shader, HAZE);
    this.clouds = this.mesh(cloudBankGeometry(), cloudMaterial, n, 'arch-clouds');

    const name = nameGeometry();
    this.cellUv = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
    name.setAttribute('cell', this.cellUv);
    // Depth-tested and depth-writing: alpha-tested letters, so nearer arches and islands cover them and they cover nothing on the HUD.
    const nameMaterial = new MeshBasicMaterial({ map: this.atlas.texture, alphaTest: 0.5, side: DoubleSide, fog: false, toneMapped: false });
    nameMaterial.onBeforeCompile = (shader) => {
      shader.uniforms['archTime'] = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 cell;\nattribute float layer;\nvarying vec4 vCell;\nvarying float vLayer;\nvarying vec2 vLocal;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = mix(cell.xy, cell.zw, uv);\nvCell = cell;\nvLayer = layer;\nvLocal = uv;');
      // From behind the panel the cell is read mirrored back, so the name reads the right way round from both sides.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float archTime;\nvarying vec4 vCell;\nvarying float vLayer;\nvarying vec2 vLocal;')
        .replace(
          '#include <map_fragment>',
          `vec2 nameUv = gl_FrontFacing ? vMapUv : vec2(vCell.x + vCell.z - vMapUv.x, vMapUv.y);\nvec4 tex = texture2D(map, nameUv);\n${nameColour()}`,
        );
      skyTint(shader, NAME_HAZE);
    };
    this.names = this.mesh(name, nameMaterial, n, 'arch-names');
    this.group.add(this.portal.group);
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

  /** Where the name (and its pill) of the arch at `a` stands. */
  sign(a: ArchSpot): WorldSign {
    return { x: a.x + Math.sin(a.yaw) * NAME.z, y: WATER_Y + NAME.y, z: a.z + Math.cos(a.yaw) * NAME.z, w: NAME.w, h: NAME.h };
  }

  /** How far up `course`'s arch is (0-1), its name cell and its crossing pulse (checks). */
  state(course: number): { rise: number; cell: number; pulse: number } | null {
    const l = this.live.find((x) => x.spot.course === course);
    return l ? { rise: l.rise, cell: l.cell, pulse: l.pulse } : null;
  }

  /** Stands `course`'s arch at once, risen (the arch a boat comes back through); `update` keeps it while asked to. */
  stand(course: number): void {
    const l = this.live.find((x) => x.spot.course === course);
    if (l) l.rise = 1;
    else this.raise(course, 1);
    this.dirty = true;
  }

  /** Repaints every standing name (fonts arrived, or a course's values changed). */
  repaint(): void {
    for (const l of this.live) this.paint(l);
  }

  /**
   * One frame: which arches stand for the pick (`picked`, `next`, and `keep`, the course a boat came back from; only over 10
   * courses does it move them), their rise and shimmer, the portal lit for the boat at `boat` (null on foot) and its
   * crossing check. Returns true while anything moved.
   */
  update(dt: number, picked: number | null, next: readonly number[], boat: { x: number; z: number } | null, keep: number | null = null): boolean {
    this.time.value += dt;
    const want = new Set(archCourses(this.slots, picked, next));
    if (keep !== null && this.spots.has(keep)) want.add(keep);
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
    let lit: Live | null = null;
    let light = 0;
    if (boat) {
      for (const l of this.live) {
        const v = l.rise > 0.5 && this.source.state(l.spot.course) !== 'locked' ? portalLight(l.spot, boat) : 0;
        if (v > light) [lit, light] = [l, v];
      }
    }
    if (this.portal.update(dt, lit?.spot ?? null, light)) moved = true;
    if (moved) this.pose();
    this.marked = [picked, next];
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
    this.portal.dispose();
    for (const mesh of [this.bands, this.cups, this.clouds, this.names]) {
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

  /** A portrait view gets narrower names (two lines sooner), so a name stays whole on a phone in front of its arch. */
  private fold(camera: Camera): void {
    const narrow = (camera as Camera & { aspect?: number }).aspect !== undefined && (camera as Camera & { aspect: number }).aspect < 1;
    if (narrow === this.atlas.narrow) return;
    this.atlas.narrow = narrow;
    this.repaint();
  }

  /** Puts the arches `camera` sees first, far to near, and leaves the others out (the instances follow from the next frame on). */
  private inView(camera: Camera): void {
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position;
    const away = new Set(this.live.filter(({ spot }) => !this.view.intersectsSphere(this.ball.set(this.p.set(spot.x, AROUND.y, spot.z), AROUND.r))));
    const same = away.size === this.away.size && [...away].every((l) => this.away.has(l));
    this.away = away;
    const d = (l: Live): number => (away.has(l) ? 1 : -Math.hypot(l.spot.x - eye.x, l.spot.z - eye.z));
    if (same && this.live.every((l, k) => k === 0 || d(this.live[k - 1]!) <= d(l))) return;
    this.live.sort((a, b) => d(a) - d(b));
    this.pose();
    this.mark(...this.marked);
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
    this.atlas.paint(l.cell, this.source.name(c), this.source.state(c), this.source.tag?.(c) ?? null);
  }

  /** Every drawn arch on its spot, risen out of the sea by an ease with a little overshoot. */
  private pose(): void {
    let done = 0;
    this.live.forEach((l, k) => {
      const t = l.rise;
      const grow = t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      this.q.setFromAxisAngle(this.up, l.spot.yaw);
      this.m.compose(this.p.set(l.spot.x, WATER_Y, l.spot.z), this.q, this.s.setScalar(Math.max(1e-4, grow)));
      for (const mesh of [this.bands, this.clouds, this.names]) mesh.setMatrixAt(k, this.m);
      const state = this.source.state(l.spot.course);
      if (state === 'done' && !this.away.has(l)) this.cups.setMatrixAt(done++, this.m);
      this.states.setX(k, state === 'locked' ? 1 : state === 'done' ? 2 : 0);
      const [u0, v0, u1, v1] = this.atlas.uv(l.cell);
      this.cellUv.setXYZW(k, u0, v0, u1, v1);
    });
    for (const mesh of [this.bands, this.clouds, this.names]) {
      mesh.count = this.live.filter((l) => !this.away.has(l)).length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.cups.count = done;
    this.cups.instanceMatrix.needsUpdate = true;
    this.states.needsUpdate = true;
    this.cellUv.needsUpdate = true;
  }

  /** The shimmer: 1 on the picked arch, 2 (orange) on each path's Next one; each arch's crossing pulse, and the lit portal's sheen. */
  private mark(picked: number | null, next: readonly number[]): void {
    const portal = this.portal.course;
    let done = 0;
    this.live.forEach((l, k) => {
      const c = l.spot.course;
      const [shimmer, pulse] = [c === picked ? 1 : next.includes(c) ? 2 : 0, Math.max(l.pulse, c === portal ? this.portal.glow * PORTAL_SHEEN : 0)];
      this.fx.setXY(k, shimmer, pulse);
      if (this.source.state(c) === 'done' && !this.away.has(l)) this.cupFx.setXY(done++, shimmer, pulse);
    });
    this.cupFx.needsUpdate = true;
    this.fx.needsUpdate = true;
  }
}
