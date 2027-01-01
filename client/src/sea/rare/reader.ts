import { Group, MathUtils, Mesh, MeshLambertMaterial, type Vector3 } from 'three';
import { focus } from '../../player/attention';
import type { FollowCamera } from '../../player/follow-camera';
import { WAVE } from '../../player/idle-acts';
import { smooth, type Climate } from '../../world/climate';
import { WATER_Y } from '../../world/dressing';
import { SKY_GLSL } from '../../world/sky';
import type { Haze, HazeBand } from '../../world/haze';
import type { FarIsles } from '../far-isles';
import type { IsleShadows } from '../isle-shadows';
import type { RareMoment } from './rare';
import { Mist } from './mist';
import type { LostPage } from './lost-page';
import { GAIT, Visit, type Wade } from './reader-plan';
import { gull, JOINT, readerParts } from './reader-shapes';

/** Seconds the mist takes to come and to lift, and it waits for the child to come to a beach; the light of day it waits in. */
const MIST = { come: 30, lift: 26, wait: 120, light: 0.3 } as const;
/** A dawn in which it may begin: how dark it still is. */
const DAWN = [0.28, 0.9] as const;
/** The haze round the island in the mist: it lies over the shore too. */
const CLOSE: HazeBand = { near: -26, far: 56 };
/** How far past facing the child its body stays turned (rad); its head does the rest, at most so far. */
const ASIDE = 0.42;
const NECK = 1.05;
/** The gulls that live in its tree: metres round it and over the water, rad/s, where on their ring. */
const GULLS = [[24, 124, 0.3, 0], [31, 132, 0.24, 1.9], [20, 117, -0.33, 3.4], [37, 126, 0.21, 4.4], [28, 138, -0.27, 5.5]] as const;

export interface ReaderWorld {
  readonly climate: Climate;
  readonly camera: FollowCamera;
  readonly far: FarIsles | null;
  readonly shadows: IsleShadows | null;
  readonly haze: Haze;
  readonly page: LostPage;
  /** The child on foot, null anywhere else. */
  kid(): Vector3 | null;
  /** Where it can wade past the child now. */
  wade(): Wade | null;
  /** Islands finished so far, and when it last came. */
  finished(): number;
  read: number;
  /** The player asked for less movement: the view does not turn by itself. */
  readonly still: boolean;
}

/** A foggy dawn after an island was finished: the giant that sits reading on the horizon has done with its book and wades past to fetch the next, and waves back. */
export class Reader implements RareMoment {
  readonly id = 'reader';
  readonly group = new Group();
  /** Where it is, for a click on it; null while it is not there. */
  spot: { readonly x: number; readonly z: number } | null = null;
  met = false;
  private readonly giant = new Group();
  private readonly parts: Readonly<Record<'head' | 'left' | 'right' | 'upper' | 'fore', Group>>;
  private readonly gulls: readonly Mesh[];
  private readonly mist = new Mist();
  private readonly here = { value: 0 };
  private readonly material = inMist(this.here);
  private phase: 'gather' | 'visit' | 'lift' = 'lift';
  private k = 0;
  private time = 0;
  private waited = 0;
  private look = 0;
  private visit: Visit | null = null;
  private wade: Wade | null = null;
  private hail = 0;
  private readonly band: HazeBand;

  constructor(private readonly world: ReaderWorld) {
    this.band = world.haze.band;
    const g = readerParts();
    const part = (shape: keyof typeof g, [x, y, z]: readonly [number, number, number], to: Group = this.giant): Group => {
      const pivot = new Group();
      pivot.position.set(x, y, z);
      pivot.add(this.mesh(g[shape]));
      to.add(pivot);
      return pivot;
    };
    part('body', [0, 0, 0]);
    const [x, y, z] = JOINT.hip;
    const upper = part('upper', JOINT.shoulder);
    this.parts = { head: part('head', JOINT.neck), left: part('left', [x, y, z]), right: part('right', [-x, y, z]), upper, fore: part('fore', [0, -JOINT.arm, 0], upper) };
    const wings = gull();
    this.gulls = GULLS.map(() => this.mesh(wings));
    this.giant.add(...this.gulls);
    this.giant.visible = false;
    this.group.name = 'reader';
    this.group.add(this.giant, this.mist.group);
  }

  cause(): boolean {
    const { night, dark, sky, cloud, left } = this.world.climate.now;
    return !night && dark > DAWN[0] && dark < DAWN[1] && sky === 'fair' && cloud < 0.25 && left > 20 && !this.world.climate.falling && this.world.finished() > this.world.read && this.world.kid() !== null;
  }

  begin(): void {
    Object.assign(this, { phase: 'gather', waited: 0, met: false, visit: null, hail: focus.cueId });
  }

  step(dt: number, leave: boolean): boolean {
    const { climate, far, haze, shadows } = this.world;
    this.time += dt;
    leave ||= this.world.kid() === null;
    if (leave && this.phase === 'gather') this.phase = 'lift';
    const thick = this.phase !== 'lift';
    this.k = MathUtils.clamp(this.k + (thick ? dt / MIST.come : -dt / MIST.lift), 0, 1);
    climate.veil.mist = this.k;
    const near = smooth(this.k);
    haze.band = { near: MathUtils.lerp(this.band.near, CLOSE.near, near), far: MathUtils.lerp(this.band.far, CLOSE.far, near) };
    climate.dwell = this.phase !== 'lift' && climate.now.dark <= MIST.light;
    const full = this.k === 1;
    if (this.phase === 'gather' && full && climate.dwell) this.wait(dt);
    if (this.visit) this.wadeOn(this.visit, this.wade!, dt, leave);
    if (far) {
      far.hidden = full;
      far.away = full || (!thick && this.k > 0.35) ? 'reader' : null;
    }
    if (shadows) shadows.hidden = full;
    this.lookUp(dt);
    this.mist.show(this.k, this.visit?.here ?? 0, this.time);
    return this.k > 0 || thick;
  }

  /** The child waves. */
  wave(): void {
    this.visit?.wave();
  }

  drop(): void {
    Object.assign(this.world.climate, { dwell: false });
    this.world.climate.veil.mist = 0;
  }

  dispose(): void {
    this.mist.dispose();
    this.group.removeFromParent();
    this.group.traverse((o) => (o as Mesh).geometry?.dispose());
    this.material.dispose();
  }

  private wait(dt: number): void {
    this.waited += dt;
    const wade = this.world.wade();
    if (!wade) {
      if (this.waited > MIST.wait) this.phase = 'lift';
      return;
    }
    const kid = this.world.kid()!;
    this.wade = wade;
    this.visit = new Visit();
    this.phase = 'visit';
    this.hail = focus.cueId;
    this.mist.lay(wade.at.x, wade.at.z, kid.x, kid.z);
    this.look = 0;
    if (!this.world.still) this.world.camera.sight = wade.at;
  }

  private wadeOn(v: Visit, { at, along }: Wade, dt: number, leave: boolean): void {
    if (focus.cueId !== this.hail) {
      this.hail = focus.cueId;
      if (focus.cue === WAVE) v.wave();
    }
    v.update(dt, leave);
    const [x, z] = [at.x + along.x * v.s, at.z + along.z * v.s];
    if (v.phase === 'stand') {
      this.met = true;
      if (v.page) this.world.page.fall({ x, y: WATER_Y + 46, z }, this.world.kid());
    }
    this.here.value = smooth(v.here);
    this.giant.visible = v.here > 0;
    this.spot = v.here > 0.5 ? { x, z } : null;
    this.pose(v, x, z, Math.atan2(along.x, along.z));
    if (v.phase !== 'gone') return;
    this.visit = null;
    this.giant.visible = false;
    this.phase = 'lift';
  }

  private pose(v: Visit, x: number, z: number, ahead: number): void {
    const { head, left, right, upper, fore } = this.parts;
    const to = wrap(Math.atan2(focus.x - x, focus.z - z) - ahead);
    const turn = smooth(v.turn);
    const yaw = (to - Math.sign(to) * ASIDE) * turn;
    const stride = Math.sin(v.step);
    this.giant.position.set(x, WATER_Y + Math.abs(stride) * 1.4 * (1 - turn) - 1, z);
    this.giant.rotation.y = ahead + yaw;
    const near = smooth(1 - (Math.abs(v.s) - 20) / 40);
    head.rotation.set(0.14 * Math.max(near * 0.6, turn) + 0.02 * Math.sin(this.time * 1.1), MathUtils.clamp(wrap(to - yaw), -NECK, NECK) * Math.max(near * 0.7, turn), 0.05 * turn * Math.sin(this.time * 0.8));
    left.rotation.x = -0.4 * stride;
    right.rotation.x = 0.36 * stride;
    const arm = smooth(v.arm);
    upper.rotation.set(0.3 * stride * (1 - arm) * (1 - turn), 0, -0.12 - 1.88 * arm);
    fore.rotation.set(-0.25 * (1 - arm), 0, -0.95 * arm + v.swing);
    this.gulls.forEach((g, i) => {
      const [r, y, w, a0] = GULLS[i]!;
      const a = a0 + w * this.time;
      g.position.set(Math.sin(a) * r, y + Math.sin(a * 1.7) * 2, Math.cos(a) * r);
      g.rotation.set(0, a + Math.sign(w) * (Math.PI / 2), -0.25 * Math.sign(w));
    });
  }

  /** The view looks up at it until the child turns it themself; slowly for a child who asked for less movement. */
  private lookUp(dt: number): void {
    const { camera, still } = this.world;
    if (camera.untouched < dt * 2) this.look = -1;
    const on = this.visit && this.visit.phase !== 'go' && this.look >= 0 && Math.abs(this.visit.s) < GAIT.stride && this.world.kid();
    if (this.look >= 0) this.look = MathUtils.clamp(this.look + (on ? dt : -dt) / (still ? 9 : 3.5), 0, 1);
    const want = smooth(Math.max(0, this.look));
    camera.up += (want - camera.up) * Math.min(1, dt * 4);
    if (!this.visit && camera.up < 0.001) camera.up = 0;
  }

  private mesh(geometry: Mesh['geometry']): Mesh {
    const m = new Mesh(geometry, this.material);
    m.renderOrder = 3.5;
    m.frustumCulled = false;
    m.raycast = () => undefined;
    return m;
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Stone in the mist, `here` of it there: it fades into the sky behind it, most at the water. Drawn after the mist, which it stands in. */
function inMist(here: { value: number }): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true });
  m.onBeforeCompile = (s) => {
    s.uniforms['uHere'] = here;
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uHere;\n${SKY_GLSL}\nvoid main() {`).replace('#include <fog_fragment>', `
      vec3 air = pow(skyColour(normalize(vHazeWorld - cameraPosition)), vec3(2.2));
      float k = mix(1.0, 0.28, uHere * smoothstep(-46.0, 50.0, vHazeWorld.y)) + 0.02;
      gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(air, 1.0)).rgb, min(1.0, k));
      gl_FragColor.a = smoothstep(0.0, 0.25, uHere);`);
  };
  m.customProgramCacheKey = () => 'reader';
  return m;
}
