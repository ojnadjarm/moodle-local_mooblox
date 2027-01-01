import { MathUtils, type Object3D } from 'three';
import type { FollowCamera } from '../../player/follow-camera';
import { BREEZE, CALM_NIGHT, smooth, type Climate } from '../../world/climate';
import type { Stage } from '../../world/stage';
import type { Circle } from '../../world/layout';
import type { BoatState } from '../boat-motion';
import type { IsleShadows } from '../isle-shadows';
import { inMirror, Mirror } from './mirror';
import type { RareMoment } from './rare';
import { StarWhale } from './star-whale';
import { glide, landNear, WhaleWay } from './still-plan';

/** Seconds: the wind drops, the sea stills, the whale comes up, goes down, its stars after it, the sea lies empty before the wind is back, and how many it looks for room for the whale. */
const S = { lull: 4, still: 6, up: 4, down: 3, stars: 5, empty: 3, tries: 10 } as const;
/** The boat's pace without wind, as a share of its plain one. */
const GLIDING = 0.32;
/** How far round the boat islands stand in the mirror (m). */
const REACH = 150;
/** Metres from any land it begins at least, and ends below. */
const OPEN = 45;
const SHORE = 25;

export interface StillWorld {
  readonly climate: Climate;
  readonly camera: FollowCamera;
  readonly stage: Stage;
  readonly boat: BoatState;
  readonly shadows: IsleShadows | null;
  /** What else the mirror shows: the boat, the child, the night's lights. */
  seen(): readonly Object3D[];
  /** The water itself, not drawn under the mirror. */
  readonly water: readonly (Object3D | null)[];
  /** The points drawn by size in pixels. */
  dots(ratio: number): void;
  /** At the helm or under way on its own, on the open sea. */
  afloat(): boolean;
  /** The boat's own pace (1: plain), and whether full sail is set. */
  pace(): number;
  full(): boolean;
  /** The sea's way to the marked place, else the next. */
  way(): readonly { readonly x: number; readonly z: number }[] | null;
  lands(): readonly Circle[];
  /** Sights and rocks out at sea. */
  rocks(): readonly Circle[];
  /** The ports' mouths, and how far off them it may be (m). */
  readonly ports: readonly { readonly x: number; readonly z: number }[];
  readonly quiet: number;
  readonly post: boolean;
  readonly samples: number;
  /** The player asked for less movement. */
  readonly still: boolean;
}

/** A clear night without a breath of wind: the sea lies so still that the stars are in it, and one of its whales, the stars on its back, swims ahead towards the place the child is bound for. */
export class StillSea implements RareMoment {
  readonly id = 'still';
  met = false;
  readonly mirror: Mirror;
  readonly whale = new StarWhale();
  private way: WhaleWay | null = null;
  private lull = 0;
  private k = 0;
  private time = 0;
  private empty = 0;
  private wait = 0;
  private tries = 0;
  private on = false;
  private ring = 99;
  private full = false;
  private held: readonly Object3D[] = [];

  constructor(private readonly world: StillWorld) {
    this.mirror = new Mirror(world.stage, world.post, world.samples);
    if (world.still) this.mirror.stir.value = 0;
  }

  /** How far round the child shadows fall (m): on the still sea only the boat's own, which pays for the mirror. */
  get shadow(): number {
    return 30 - 18 * this.mirror.k.value;
  }

  /** How near islands cast shadows (m): none while the sea is still. */
  get casts(): number | undefined {
    return this.mirror.k.value > 0 ? 0 : undefined;
  }

  /** What the calm leaves of the boat's pace. */
  get pace(): number {
    return 1 - (1 - GLIDING / this.world.pace()) * smooth(this.lull);
  }

  soon(): boolean {
    const { dark, sky, cloud, wind, left } = this.world.climate.now;
    return this.world.afloat() && dark > (this.world.climate.calm ? 0.9 * CALM_NIGHT : 0.9) && sky === 'fair' && cloud < 0.08 && wind < BREEZE + 0.08 && left > 20 && !this.world.climate.falling;
  }

  cause(): boolean {
    return this.soon() && this.land() > OPEN && this.room(glide(this.world.pace()));
  }

  begin(): void {
    Object.assign(this, { met: false, way: null, empty: 0, wait: 0, tries: 0, on: true, full: this.world.full() });
    this.held = this.world.seen();
    for (const o of this.held) inMirror(o);
  }

  step(dt: number, leave: boolean): boolean {
    const { climate, boat, stage, water } = this.world;
    // Full sail set now: the child wants to be off.
    if (leave || !this.world.afloat() || this.land() < SHORE || this.rocky() || (this.world.full() && !this.full)) this.on = false;
    this.full = this.world.full();
    this.time += dt;
    const w = this.whale;
    const swims = this.way !== null && !this.way.over;
    // The wind drops before the sea lies still, and comes back after it stirs.
    this.lull = towards(this.lull, this.on || this.k > 0.3 ? 1 : 0, dt / S.lull);
    this.k = towards(this.k, this.on && this.lull > 0.5 ? 1 : !this.on && w.skin.value < 0.5 ? 0 : this.k, dt / S.still);
    climate.veil.lull = smooth(this.lull);
    // The view rises a little: a whale is seen from above.
    if (!this.world.still) this.world.camera.up = -smooth(this.k);
    if (this.on && this.k > 0.7 && !this.way && (this.wait -= dt) <= 0) this.comeUp();
    if (this.way) {
      this.way.update(dt, boat);
      if (!this.on) this.way.over = true;
      if (swims && this.way.over) this.ripple();
      w.skin.value = towards(w.skin.value, swims ? 1 : 0, dt / (swims ? S.up : S.down));
      w.stars.value = towards(w.stars.value, swims ? 1 : 0, dt / (swims ? S.up : S.stars));
      w.turn.value = this.way.bend;
      w.px.value = (stage.camera.projectionMatrix.elements[5]! * stage.renderer.domElement.height) / 2;
      w.place(this.way.x, this.way.z, this.way.yaw, this.world.still ? 0 : this.time);
      this.met ||= w.skin.value === 1;
      if (!swims && w.stars.value === 0 && (this.empty += dt) > S.empty) this.on = false;
    }
    this.ring += dt;
    this.mirror.ring.value.z = 2 + this.ring * 5;
    this.mirror.ring.value.w = MathUtils.clamp(1 - this.ring / 6, 0, 1);
    this.mirror.boat.value.set(boat.x, boat.z, boat.yaw, boat.speed * this.world.pace() * this.pace);
    this.mirror.lay(boat.x, boat.z, this.k, this.world.still ? 0 : this.time);
    stage.before = this.k > 0 ? this.draw : null;
    if (this.k === 1) for (const o of water) if (o) o.visible = false;
    if (this.k < 1 && water[0]) water[0].visible = true;
    const going = this.on || this.lull > 0 || this.k > 0;
    if (!going) this.letGo();
    return going;
  }

  drop(): void {
    this.letGo();
    this.lull = this.k = 0;
    this.world.climate.veil.lull = 0;
    this.world.camera.up = 0;
  }

  dispose(): void {
    this.mirror.dispose();
    this.whale.dispose();
  }

  private readonly draw = (): void => {
    const { boat, shadows, dots } = this.world;
    const go = (): void => this.mirror.draw(dots);
    if (shadows) shadows.mirrored(boat.x, boat.z, REACH, go);
    else go();
  };

  private land(): number {
    return landNear(this.world.boat, this.world.lands());
  }

  /** The boat comes up to a rock: it gets its own pace back, to sail round it. */
  private rocky(): boolean {
    const { boat } = this.world;
    const rocks = this.world.rocks();
    return [0, 15, 30].some((m) => landNear({ x: boat.x + Math.sin(boat.yaw) * m, z: boat.z + Math.cos(boat.yaw) * m }, rocks) < 6);
  }

  private plan(): WhaleWay | null {
    const way = this.world.way();
    return way && way.length > 1 ? new WhaleWay(way, this.world.lands(), this.world.stage.camera.aspect < 1, this.world.rocks()) : null;
  }

  /** Whether the whale will have room once the boat is `on` metres further, and the boat comes by no port till then. */
  private room(on: number): boolean {
    const way = this.plan();
    return !!way && way.fits(on) && way.clear(on, this.world.ports, this.world.quiet, SHORE);
  }

  /** It comes up by the boat once it has room; if it never has, there was the still sea. */
  private comeUp(): void {
    const way = this.plan();
    if (way?.fits()) {
      this.way = way;
      this.ripple();
    } else if (++this.tries > S.tries) {
      this.met = true;
      this.on = false;
    } else this.wait = 1;
  }

  private ripple(): void {
    const { x, z } = this.way!;
    this.mirror.ring.value.set(x, z, 0, 1);
    this.ring = 0;
  }

  private letGo(): void {
    this.world.stage.before = null;
    if (this.world.water[0]) this.world.water[0].visible = true;
    for (const o of this.held) inMirror(o, false);
    this.held = [];
    this.whale.group.visible = false;
  }
}

const towards = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
