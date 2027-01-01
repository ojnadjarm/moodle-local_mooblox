import { Group, MathUtils, Vector3 } from 'three';
import type { SfxId } from '../../audio/sounds';
import type { Collider } from '../../player/collider';
import type { FollowCamera } from '../../player/follow-camera';
import { smooth, type Climate } from '../../world/climate';
import { GROUND_UNIFORMS } from '../../world/climate-look';
import type { Lamp } from '../../world/night';
import type { RareMoment } from './rare';
import { crystal, glint, MELT, spring, trail, wayDown } from './star-shapes';

type Point = { readonly x: number; readonly y: number; readonly z: number };
/** Seconds: it brightens in the sky, comes down, its trail cools, the snow melts, it lies there, it is lifted, and the spring goes: by itself, or for a child who left. */
const TIME = { wake: 3.2, fall: 3.6, trail: 6, melt: 4.5, lie: 90, lift: 1.1, close: 12, leave: 4 } as const;
/** The dusk, the snow and the sky it takes. */
const CAUSE = { dark: 0.35, lying: 0.3, cloud: 0.35 } as const;
/** How far (m) and high it comes from, and how far (rad) beside the child's view of its place. */
const FROM = { far: 190, high: 165, aside: 0.42 } as const;
/** How near (m) a hand reaches it. */
export const TAKE = 2.3;
/** Its light (linear), and how far it reaches (m). */
const LIGHT = [0.34, 0.66, 0.92] as const;
const REACH = 9.5;

/** How near (m) the line of sight passes a pine, and any other tree, without being in its way. */
const BY = { pine: 2, tree: 0.8 } as const;
/** How far (m) behind the child the view is, and the height (m) of the child's head. */
const VIEW = { back: 5, head: 1.5 } as const;

/** Whether what lies at `to` can be seen by the child at `from`, and by the view behind them. */
export function inSight(from: Point, to: Point, trees: readonly { readonly x: number; readonly z: number; readonly pine: boolean }[], solid: Collider): boolean {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const d = Math.hypot(dx, dz);
  const [ux, uz] = [dx / d, dz / d];
  const hidden = trees.some((t) => {
    const k = MathUtils.clamp((t.x - from.x) * ux + (t.z - from.z) * uz, -VIEW.back, d);
    return Math.hypot(t.x - from.x - ux * k, t.z - from.z - uz * k) < (t.pine ? BY.pine : BY.tree);
  });
  if (hidden) return false;
  const head = new Vector3(from.x, from.y + VIEW.head, from.z);
  const way = new Vector3(to.x, to.y + 1, to.z).sub(head);
  return !solid.cast?.(head, way.clone().normalize(), way.length());
}

export interface StarWorld {
  readonly climate: Climate;
  readonly camera: FollowCamera;
  readonly low: boolean;
  /** The player asked for less movement: the view does not turn by itself. */
  readonly still: boolean;
  /** The child on foot, null anywhere else. */
  kid(): Point | null;
  /** The open lawn before the home of the island's own animals, null when it has none near. */
  lawn(): Point | null;
  /** The size (px) of something 1 m wide, 1 m away. */
  px(): number;
  splash(at: Point, n: number, s: number): void;
  play(id: SfxId, at: Point, hear: number): void;
  /** What lies there for the animals to come and look at. */
  wonder(at: Point | null): void;
  /** The child took it. */
  taken(at: Point): void;
}

/** A clear winter night over the snow: one of the stars comes down on the lawn, where the snow melts round it and it is spring; the animals come to look, and the child can take it along. */
export class FallenStar implements RareMoment {
  readonly id = 'star';
  readonly group = new Group();
  readonly lamp: Lamp & { light: [number, number, number] } = { x: 0, y: 0, z: 0, reach: REACH, light: [0, 0, 0], first: 20 };
  /** It lies there to be taken: where. */
  spot: Point | null = null;
  met = false;
  private readonly star = crystal();
  private readonly shine = glint();
  private readonly trail: ReturnType<typeof trail>;
  private readonly spring = spring();
  private phase: 'wake' | 'fall' | 'lie' | 'lift' | 'close' = 'close';
  private t = 0;
  private time = 0;
  private melt = 0;
  private cool = 0;
  private near = 0;
  private bright = 0;
  private hasty = false;
  private look = -1;
  private readonly to = new Vector3();
  private readonly from = new Vector3();

  constructor(private readonly world: StarWorld) {
    this.trail = trail(world.low);
    this.group.name = 'fallen-star';
    this.group.visible = false;
    this.group.add(this.star, this.shine, this.trail.ribbon, this.trail.bits, this.spring.lawn, this.spring.rim);
  }

  /** How far round the child shadows fall (m): nearer in its light, which pays for the spring. */
  get shadow(): number {
    return 30 - 10 * smooth(this.near);
  }

  /** The sky and the snow are right for it. */
  get due(): boolean {
    const { season, now, falling } = this.world.climate;
    return season === 'winter' && now.dark > CAUSE.dark && now.lying > CAUSE.lying && now.cloud < CAUSE.cloud && now.sky === 'fair' && !falling;
  }

  cause(): boolean {
    return this.due && this.world.kid() !== null && this.world.lawn() !== null;
  }

  begin(): void {
    const [kid, at] = [this.world.kid()!, this.world.lawn()!];
    const yaw = Math.atan2(at.x - kid.x, at.z - kid.z) + FROM.aside;
    this.to.set(at.x, at.y + 0.95, at.z);
    this.from.set(at.x + Math.sin(yaw) * FROM.far, at.y + FROM.high, at.z + Math.cos(yaw) * FROM.far);
    for (const o of [this.spring.lawn, this.spring.rim]) o.position.set(at.x, at.y + 0.04, at.z);
    const u = this.trail.ribbon.material.uniforms;
    (u['uTo']!.value as Vector3).copy(this.to);
    (u['uFrom']!.value as Vector3).copy(this.from);
    Object.assign(this, { phase: 'wake', t: 0, melt: 0, cool: 0, near: 0, bright: 0, met: false, hasty: false, look: 0 });
    Object.assign(this.lamp, { x: at.x, y: at.y + 1.3, z: at.z });
    this.group.visible = true;
    if (!this.world.still) this.world.camera.sight = at;
  }

  step(dt: number, leave: boolean): boolean {
    const { world } = this;
    this.t += dt;
    this.time += dt;
    leave ||= world.kid() === null;
    if (leave && !this.hasty) {
      this.hasty = true;
      if (this.phase !== 'lift') this.go('close');
    }
    if (this.phase === 'wake' && this.t >= TIME.wake) this.go('fall');
    else if (this.phase === 'fall' && this.t >= TIME.fall) this.land();
    else if (this.phase === 'lie' && this.t >= TIME.lie) this.go('close');
    else if (this.phase === 'lift' && this.t >= TIME.lift) this.go('close');
    if (this.phase === 'lie' && this.t > 1.5) this.met = true;
    world.climate.dwell = this.phase !== 'close';
    this.show(dt);
    this.lookUp(dt);
    if (this.phase !== 'close' || this.melt > 0 || this.bright > 0 || this.cool > 0 || this.near > 0) return true;
    this.drop();
    return false;
  }

  /** The child takes it. */
  take(): void {
    if (!this.spot) return;
    this.met = true;
    this.go('lift');
    this.world.play('star', this.to, 30);
    this.world.taken(this.to);
  }

  drop(): void {
    this.group.visible = false;
    this.spot = null;
    this.melt = this.cool = this.bright = this.near = 0;
    this.world.climate.dwell = false;
    this.world.wonder(null);
    this.lamp.light.fill(0);
    GROUND_UNIFORMS.uDry.value.set(0, 0, 0, 0);
  }

  private go(phase: FallenStar['phase']): void {
    this.phase = phase;
    this.t = 0;
    if (phase === 'lie') return;
    this.spot = null;
    this.world.wonder(null);
  }

  private land(): void {
    this.go('lie');
    this.spot = this.to;
    this.world.wonder(this.to);
    this.world.splash({ x: this.to.x, y: this.to.y - 0.8, z: this.to.z }, 14, 0.5);
    this.world.play('crystal', this.to, 45);
  }

  private show(dt: number): void {
    const { phase, t, star, shine, to, from, world } = this;
    const k = phase === 'wake' ? 1 : phase === 'fall' ? 1 - (t / TIME.fall) ** 1.25 : 0;
    const close = this.hasty ? TIME.leave : TIME.close;
    const lit = phase === 'wake' || phase === 'fall' || phase === 'lie';
    this.bright = MathUtils.clamp(this.bright + (lit ? dt / TIME.wake : -dt / (phase === 'lift' ? TIME.lift : close * 0.4)), 0, 1);
    this.melt = MathUtils.clamp(this.melt + (phase === 'lie' ? dt / TIME.melt : phase === 'close' ? -dt / close : 0), 0, 1);
    this.near = MathUtils.clamp(this.near + (phase !== 'close' ? dt / TIME.wake : this.melt > 0 ? 0 : -dt / 1.5), 0, 1);
    this.cool = phase === 'fall' ? 1 : Math.max(0, this.cool - dt / (this.hasty ? TIME.leave : TIME.trail));
    const shown = smooth(this.bright);
    wayDown(to, from, k, star.position);
    const kid = world.kid();
    if (phase === 'lift' && kid) star.position.lerp(AT.set(kid.x, kid.y + 1.2, kid.z), smooth(t / TIME.lift));
    else if (phase === 'lie') star.position.y += 0.05 * Math.sin(this.time * 1.3);
    star.rotation.set(0.25, 0.5 + this.time * (k > 0 ? 2.4 : 0.25), 0.35);
    star.scale.setScalar(Math.max(0.001, 1.15 * (phase === 'close' && !this.met ? shown : phase === 'lift' ? 1 - 0.75 * smooth(t / TIME.lift) : shown)));
    star.visible = k < 0.4 && shown > 0.01;
    shine.position.copy(star.position);
    const s = shine.material.uniforms;
    s['uPx']!.value = world.px();
    s['uShine']!.value = shown;
    s['uWide']!.value = 5 + 34 * k * shown;
    const u = this.trail.ribbon.material.uniforms;
    u['uK']!.value = k;
    u['uFade']!.value = this.cool;
    u['uPx']!.value = world.px();
    this.trail.ribbon.visible = this.trail.bits.visible = this.cool > 0;
    // The snow goes first and the green comes after; on the way back the green sinks before the snow lies again.
    const [bare, green] = [smooth(Math.min(1, this.melt * 1.5)), smooth(this.melt * 1.5 - 0.5)];
    const { lawn, rim } = this.spring;
    lawn.visible = rim.visible = this.melt > 0;
    lawn.scale.set(Math.max(0.01, bare * 0.98), Math.max(0.01, green), Math.max(0.01, bare * 0.98));
    rim.scale.set(Math.max(0.01, bare), Math.max(0.01, smooth(this.melt * 3)), Math.max(0.01, bare));
    GROUND_UNIFORMS.uDry.value.set(to.x, to.z, MELT * bare, to.y + 0.6);
    const near = (1 - k) ** 3 * shown;
    for (let i = 0; i < 3; i++) this.lamp.light[i] = LIGHT[i]! * near;
  }

  /** The view looks up at it until it is down, or the child turns it themself. */
  private lookUp(dt: number): void {
    const { camera, still } = this.world;
    if (camera.untouched < dt * 2) this.look = -1;
    const up = this.phase === 'wake' || (this.phase === 'fall' && this.t < TIME.fall * 0.6);
    if (this.look >= 0) this.look = MathUtils.clamp(this.look + (up && !still ? dt / 2.2 : -dt / 1.8), 0, 1);
    const want = smooth(Math.max(0, this.look));
    camera.up += (want - camera.up) * Math.min(1, dt * 4);
    if (!up && camera.up < 0.001) camera.up = 0;
  }
}

const AT = new Vector3();
