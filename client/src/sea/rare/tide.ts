import { Group, MathUtils, Mesh, MeshBasicMaterial, Vector3, type BufferGeometry, type Camera, type Material, type ShaderMaterial } from 'three';
import type { SfxId } from '../../audio/sounds';
import type { ColliderPart } from '../../player/composite-collider';
import type { FollowCamera } from '../../player/follow-camera';
import { smooth, type Climate } from '../../world/climate';
import { WATER_Y } from '../../world/dressing';
import { tideWaterGeometry } from '../../world/water';
import type { RareMoment } from './rare';
import { glint } from './star-shapes';
import { bedGeometry, TideBed } from './tide-bed';
import { EBB, ROAD, seen, spotAt, type TidePlace } from './tide-plan';
import { dayMoon, MACHINE_TALL, pearl, road, roadAt, sand, StarMachine, steps } from './tide-shapes';

type Point = { readonly x: number; readonly y: number; readonly z: number };
/** Seconds: the moon comes out, the sea draws back, it waits, the rings turn into line, the pearl comes down, it is taken, the bell has rung before the sea moves, the sea comes back: to a child out there, and to none. */
const TIME = { wake: 3, ebb: 13, wait: 100, turn: 4, give: 2.6, lift: 1.1, call: 5, flood: 20, leave: 6, met: 2 } as const;
/** The day it takes: how dark it is at most, how much cloud and snow, and how long (s) before the dusk. */
const CAUSE = { dark: 0.04, cloud: 0.35, lying: 0.03, left: 200 } as const;
/** How near (m) the child is to where the road leaves the grass. */
const NEAR = 25;
/** How high (m) over the sea the machine must be in sight. */
const VIEW_UP = 4;
/** How far (m) past the edge of the grass a child is safely up. */
const ASHORE = -0.7;
/** How near (m) a hand reaches the ring, and the pearl. */
export const TURN = 3;
export const PEARL = 2.3;
/** Where the pearl comes down (m): before the child who turned the ring, over their head. */
const HAND = { before: 1.5, up: 2.9 } as const;
/** The day moon: how far (m), high and right of the road (rad) it hangs, and its size (m). */
const MOON = { far: 700, high: 0.3, aside: 0.34, size: 74 } as const;

export interface TideWorld {
  readonly climate: Climate;
  readonly camera: FollowCamera;
  readonly eye: Camera;
  readonly low: boolean;
  /** The player asked for less movement: the view does not turn by itself. */
  readonly still: boolean;
  /** The sea as it is drawn. */
  readonly sea: Mesh<BufferGeometry, ShaderMaterial>;
  readonly material: Material;
  /** The child on foot, null anywhere else. */
  kid(): Point | null;
  /** Where the sea can draw back behind the child's island, null where it cannot. */
  place(): TidePlace | null;
  /** Whether the child sees what stands at a place. */
  sees(at: Point): boolean;
  /** How high the grass is at a place. */
  ground(x: number, z: number): number;
  /** Adds what the child walks on; returns its remover. */
  solid(parts: readonly ColliderPart[]): () => void;
  /** The child is walked up from the bed onto the grass, unless they go by themself. */
  home(): void;
  /** The bell that calls them back. */
  call(): void;
  px(): number;
  splash(at: Point, n: number, s: number): void;
  play(id: SfxId, at: Point, hear: number): void;
  taken(at: Point): void;
}

/** A fair noon with the moon up: the sea draws back behind an island and bares an old road to a great star machine. The child turns its ring, takes its pearl; a bell calls, and the water comes back slowly and brings them to the beach. */
export class TideOut implements RareMoment {
  readonly id = 'tide';
  readonly group = new Group();
  met = false;
  /** The ring waits for a hand, or the pearl does: where. */
  ring: Point | null = null;
  spot: Point | null = null;
  /** The bed a child can walk on now, null while the sea lies over it. */
  bed: TideBed | null = null;
  private readonly machine: StarMachine;
  private readonly floor: Mesh;
  private readonly steps: Mesh;
  private readonly slope: Mesh;
  private readonly stones: Mesh;
  /** What stops a child: the posts and rocks by the road, and the machine. */
  private readonly solids: readonly Mesh[];
  private readonly site = new Group();
  private readonly pearl = pearl();
  private readonly shine = glint();
  private readonly moon = dayMoon();
  private phase: 'wake' | 'ebb' | 'open' | 'turn' | 'give' | 'lift' | 'call' | 'flood' | 'home' = 'home';
  private t = 0;
  private time = 0;
  private sun = 0;
  private ebb = 0;
  private rise = 0;
  private open = 0;
  private line = 0;
  private lit = 0;
  private up = 0;
  private spun = 0;
  private near = 0;
  private sprayed = 0;
  private idle = 0;
  private alone = false;
  private remove: (() => void) | null = null;
  /** The sea's own geometry, while a finer one lies in its place. */
  private flat: BufferGeometry | null = null;
  private lawnY = 0;
  private readonly hand = new Vector3();

  constructor(private readonly world: TideWorld) {
    const hidden = new MeshBasicMaterial();
    const mesh = (g: BufferGeometry, m: Material): Mesh => {
      const o = new Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      o.raycast = () => undefined;
      return o;
    };
    const way = road(world.low);
    const stair = steps();
    this.machine = new StarMachine(world.low, world.material);
    this.floor = mesh(bedGeometry(), sand());
    this.floor.castShadow = false;
    this.stones = mesh(way.all, world.material);
    this.steps = mesh(stair.all, world.material);
    this.slope = new Mesh(stair.slope, hidden);
    this.site.add(this.stones, this.steps, this.machine.group);
    this.solids = [new Mesh(way.solid, hidden), new Mesh(this.machine.solid, hidden)];
    this.moon.renderOrder = 1.5;
    this.group.name = 'tide';
    this.group.visible = false;
    this.group.add(this.floor, this.site, this.pearl, this.shine, this.moon);
  }

  /** How far round the child shadows fall (m): nearer while it is out, which pays for what the sea bares. */
  get shadow(): number {
    return 30 - 8 * smooth(this.near);
  }

  /** The circle the haze stays off: the machine and the bed round it. */
  get clear(): Point & { readonly r: number } {
    return { ...spotAt(this.bed!.place, 0, ROAD.machine), y: roadAt(ROAD.machine) - 2, r: 34 * smooth(this.near) };
  }

  /** The day is right for it. */
  get due(): boolean {
    const { now, falling, dwell } = this.world.climate;
    return !dwell && now.sky === 'fair' && now.dark < CAUSE.dark && !now.night && now.turn > CAUSE.left && now.cloud < CAUSE.cloud && now.lying < CAUSE.lying && !falling;
  }

  cause(): boolean {
    const kid = this.world.kid();
    const place = this.due && kid ? this.world.place() : null;
    if (!place || !kid) return false;
    const top = spotAt(place, 0, ROAD.lawn);
    return Math.hypot(top.x - kid.x, top.z - kid.z) < NEAR && this.world.sees({ ...spotAt(place, 0, ROAD.machine), y: VIEW_UP });
  }

  begin(): void {
    const { world, site, machine } = this;
    const place = world.place();
    if (!place) return;
    const edge = spotAt(place, 0, 0);
    const top = spotAt(place, 0, ROAD.lawn);
    const yaw = Math.atan2(place.dx, place.dz);
    for (const o of [site, ...this.solids, this.slope]) o.position.set(edge.x, 0, edge.z), (o.rotation.y = yaw);
    this.lawnY = Math.max(0, world.ground(top.x, top.z));
    this.slope.position.y = this.lawnY;
    machine.group.position.set(0, roadAt(ROAD.machine), ROAD.machine);
    const solid = this.solids[1]!;
    solid.position.set(...spotOf(place, ROAD.machine));
    this.bed = new TideBed(place, this.floor.geometry, this.solids, this.slope);
    this.remove = world.solid(this.bed.parts);
    Object.assign(this, { phase: 'wake', t: 0, sun: 0, ebb: 0, rise: 0, open: 0, line: 0, lit: 0, up: 0, spun: 0, near: 0, sprayed: 0, idle: 0, met: false, alone: false });
    if (!world.low) {
      this.flat = world.sea.geometry;
      world.sea.geometry = tideWaterGeometry(place.c, WATER_Y);
    }
    this.group.visible = true;
    this.show(0);
    if (!world.still) world.camera.sight = spotAt(place, 0, ROAD.machine);
  }

  step(dt: number, leave: boolean): boolean {
    const { world, bed } = this;
    if (!bed) return false;
    this.t += dt;
    this.time += dt;
    const kid = world.kid();
    const back = kid !== null && Math.hypot(kid.x - bed.place.c.x, kid.z - bed.place.c.z) < bed.place.c.radius + 90;
    this.alone = !back;
    if ((leave || !back) && this.before) this.go('call');
    this.next();
    const out = back && bed.out(kid.x, kid.z);
    world.climate.dwell = this.phase !== 'home';
    this.move(dt);
    bed.drop = EBB * smooth(this.ebb);
    if (!bed.steps) bed.steps = this.up === 1 && !(kid && this.onSteps(kid));
    this.show(dt);
    this.lookUp(dt);
    bed.gone = this.phase === 'home' || (this.phase === 'flood' && (bed.gone || this.rise < 1 || (out && bed.held(kid.x, kid.z))));
    if (out) this.bring(kid, dt);
    if (this.phase !== 'home') return true;
    // The steps stand until the child is well on the grass, and come up again for one who went back down.
    const below = back && bed.out(kid.x, kid.z, ASHORE);
    if (below) {
      this.up = Math.min(1, this.up + dt / 2);
      return true;
    }
    bed.steps = false;
    this.up = Math.max(0, this.up - dt / 2);
    this.near = Math.max(0, this.near - dt / 2);
    if (back && this.up > 0) return true;
    this.drop();
    return false;
  }

  /** The child sets the ring turning. */
  turn(): void {
    const kid = this.world.kid();
    if (!this.ring || !kid) return;
    this.met = true;
    const to = this.heart();
    const k = HAND.before / Math.hypot(to.x - kid.x, to.z - kid.z);
    this.hand.set(kid.x + (to.x - kid.x) * k, kid.y + HAND.up, kid.z + (to.z - kid.z) * k);
    this.go('turn');
    this.world.play('lift', this.heart(), 45);
  }

  /** The child takes the pearl. */
  take(): void {
    if (!this.spot) return;
    const at = this.pearl.position.clone();
    this.go('lift');
    this.world.play('star', at, 30);
    this.world.taken(at);
  }

  drop(): void {
    const { world } = this;
    this.group.visible = false;
    this.ring = this.spot = null;
    this.remove?.();
    this.remove = null;
    this.bed?.dispose();
    this.bed = null;
    this.near = 0;
    world.climate.dwell = false;
    if (this.flat) {
      world.sea.geometry.dispose();
      world.sea.geometry = this.flat;
      this.flat = null;
    }
  }

  /** It has not been called back yet. */
  private get before(): boolean {
    return !['call', 'flood', 'home'].includes(this.phase);
  }

  private go(phase: TideOut['phase']): void {
    const { world, bed } = this;
    this.phase = phase;
    this.t = 0;
    this.ring = this.spot = null;
    const at = (d: number, y: number): Point => ({ ...spotAt(bed!.place, 0, d), y: roadAt(d) + y });
    if (phase === 'open') this.ring = at(ROAD.machine - 8.2, 1.9);
    if (phase === 'give') world.play('crystal', this.heart(), 60);
    if (phase === 'call') world.call();
  }

  /** One part of it gives way to the next. */
  private next(): void {
    const { phase, t } = this;
    if (phase === 'wake' && t >= TIME.wake) this.go('ebb');
    else if (phase === 'ebb' && this.ebb === 1 && this.rise === 1) this.go('open');
    else if (phase === 'open' && t >= TIME.wait) this.go('call');
    else if (phase === 'turn' && t >= TIME.turn) this.go('give');
    else if (phase === 'give' && t >= TIME.give && !this.spot) this.spot = { ...this.pearl.position };
    else if (phase === 'give' && t >= TIME.wait / 2) this.go('call');
    else if (phase === 'lift' && t >= TIME.lift) this.go('call');
    else if (phase === 'call' && (t >= TIME.call || this.alone)) this.go('flood');
    else if (phase === 'flood' && this.ebb === 0 && this.rise === 0 && this.sun === 0) this.go('home');
    this.met ||= this.phase === 'open' && this.t > TIME.met;
  }

  private move(dt: number): void {
    const { phase } = this;
    const to = (v: number, on: boolean, s: number, off = s): number => MathUtils.clamp(v + (on ? dt / s : -dt / off), 0, 1);
    const [flood, home] = [phase === 'flood', phase === 'home'];
    const s = this.alone ? TIME.leave : TIME.flood;
    this.sun = to(this.sun, !flood && !home, TIME.wake, s * 0.6);
    this.near = home ? this.near : to(this.near, true, TIME.wake);
    if (phase !== 'wake' && phase !== 'call') this.ebb = to(this.ebb, !flood && !home, TIME.ebb, s);
    // It stands in deep water when it comes up, and is gone before the water is still again.
    if (phase === 'ebb' || ((flood || home) && this.ebb < 0.75)) this.rise = to(this.rise, phase === 'ebb', TIME.ebb * 0.7, s * 0.6);
    if (phase === 'ebb' && this.ebb > 0.3) this.up = to(this.up, true, 5);
    this.open = this.rise > 0.55 ? to(this.open, !flood, 5, 4) : to(this.open, false, 4);
    this.line = to(this.line, phase === 'turn' || phase === 'give' || phase === 'lift' || phase === 'call', TIME.turn, 6);
    this.lit = to(this.lit, phase === 'give' || phase === 'lift' || (phase === 'call' && this.lit > 0) || (phase === 'turn' && this.t > TIME.turn * 0.6), 1.8, 5);
    this.spun += dt * (0.05 + 1.3 * Math.sin(Math.PI * MathUtils.clamp(this.line, 0, 1)) + 0.3 * this.line);
  }

  private show(dt: number): void {
    const { machine, bed, world, moon, pearl, shine } = this;
    const { place } = bed!;
    const sunk = (1 - smooth(this.rise)) * (MACHINE_TALL + 0.5);
    machine.group.position.y = roadAt(ROAD.machine) - sunk;
    machine.group.visible = this.rise > 0;
    machine.pose(smooth(this.open), smooth(this.line), smooth(this.lit), world.still ? this.spun * 0.3 : this.spun);
    this.steps.position.y = this.lawnY - 3.6 * (1 - smooth(this.up));
    this.steps.visible = this.up > 0;
    // Water runs off it where it breaks the surface.
    if (this.rise > 0.02 && this.rise < 0.95 && (this.sprayed -= dt) <= 0) {
      this.sprayed = 0.35;
      const a = this.time * 2.4;
      const at = spotOf(place, ROAD.machine);
      world.splash({ x: at[0] + Math.cos(a) * 3.4, y: WATER_Y - bed!.drop, z: at[2] + Math.sin(a) * 3.4 }, 5, 0.7);
    }
    const eye = world.eye.position;
    // A narrow screen has it nearer to the road.
    const yaw = Math.atan2(place.dx, place.dz) - Math.min(MOON.aside, 0.6 * Math.atan(1 / world.eye.projectionMatrix.elements[0]!));
    moon.visible = this.sun > 0;
    moon.material.uniforms['uShow']!.value = smooth(this.sun);
    moon.position.set(eye.x + Math.sin(yaw) * MOON.far, eye.y + MOON.high * MOON.far, eye.z + Math.cos(yaw) * MOON.far);
    moon.lookAt(eye);
    moon.scale.setScalar(MOON.size);
    const shown = this.phase === 'give' || this.phase === 'lift' ? 1 : 0;
    pearl.visible = shine.visible = shown > 0;
    if (!shown) return;
    const from = this.heart();
    const kid = world.kid();
    if (this.phase === 'give') pearl.position.lerpVectors(from, AT.copy(this.hand).setY(this.hand.y + 0.05 * Math.sin(this.time * 1.3)), smooth(this.t / TIME.give));
    else if (kid) pearl.position.lerp(AT.set(kid.x, kid.y + 1.2, kid.z), smooth(this.t / TIME.lift));
    pearl.scale.setScalar(this.phase === 'lift' ? 1 - 0.75 * smooth(this.t / TIME.lift) : smooth(this.t / 0.8) || 0.001);
    shine.position.copy(pearl.position);
    const u = shine.material.uniforms;
    u['uPx']!.value = world.px();
    u['uShine']!.value = 0.8 * pearl.scale.x;
    u['uWide']!.value = 3.4;
  }

  /** A child the water has reached, or who is at the machine it takes back, is walked home when they stand still; one who goes by themself is let be. */
  private bring(kid: Point, dt: number): void {
    const { bed, phase } = this;
    const caught = phase === 'flood' && (bed!.held(kid.x, kid.z) || bed!.atMachine(kid.x, kid.z));
    this.idle = phase === 'home' ? this.idle + dt : caught ? this.idle + dt * 3 : this.idle;
    if (this.idle < 1.5) return;
    this.idle = -4;
    this.world.home();
  }

  private onSteps(p: Point): boolean {
    const { a, r, d } = seen(this.bed!.place, p.x, p.z);
    return d > -0.9 && d < ROAD.steps + 0.8 && Math.abs(a * r) < 2.3;
  }

  private heart(): Vector3 {
    const [x, y, z] = spotOf(this.bed!.place, ROAD.machine);
    return new Vector3(x, y + this.machine.heart.y, z);
  }

  /** The view lifts to the machine as it comes up, until the child turns it themself. */
  private lookUp(dt: number): void {
    const { camera, still } = this.world;
    const up = this.phase === 'ebb' && !still && camera.untouched > this.t;
    camera.up += ((up ? 0.5 : 0) - camera.up) * Math.min(1, dt * 1.5);
    if (!up && camera.up < 0.001) camera.up = 0;
  }
}

/** A spot of the road on its bed, `d` m out. */
function spotOf(p: TidePlace, d: number): [number, number, number] {
  const { x, z } = spotAt(p, 0, d);
  return [x, roadAt(d), z];
}

const AT = new Vector3();
