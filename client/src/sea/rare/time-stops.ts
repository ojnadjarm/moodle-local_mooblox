import { Group, MathUtils } from 'three';
import type { SfxId } from '../../audio/sounds';
import type { FollowCamera } from '../../player/follow-camera';
import { smooth, type Climate } from '../../world/climate';
import type { HomeWorks, WorksSpot } from '../../world/clockwork';
import { settingWheel } from '../../world/landmarks/timekeeper';
import { HungRain } from './hung-rain';
import type { RareMoment } from './rare';

type Point = { readonly x: number; readonly y: number; readonly z: number };
/** Seconds time takes to stop and to go on, it stands still until the works free themselves, the child needs to take it in, and the wheel turns under its hand. */
const TIME = { stop: 1.6, go: 1.8, wait: 75, met: 2, push: 0.9 } as const;
/** The rain it takes, how dark it may be, and how near (m) the clock has to be. */
const CAUSE = { rain: 0.5, dark: 0.35, near: 34 } as const;
/** Seconds between two tries of the works to go on, heard this far (m). */
const TRY = 1.9;
const HEAR = 26;
/** How near (m) before the wheel a hand reaches it. */
export const PUSH = 1.9;

export interface StoppedWorld {
  readonly climate: Climate;
  readonly camera: FollowCamera;
  readonly works: HomeWorks;
  readonly low: boolean;
  /** The player asked for less movement: the view does not turn by itself. */
  readonly still: boolean;
  /** The child on foot on the clock's island, null anywhere else. */
  kid(): Point | null;
  clock(): WorksSpot | null;
  /** How high the ground is at a place near height `y`, null where there is none. */
  ground(x: number, z: number, y: number): number | null;
  /** The size (px) of something 1 m wide, 1 m away. */
  px(): number;
  splash(at: Point, n: number, s: number): void;
  play(id: SfxId, at: Point, hear: number): void;
}

/** Well into a shower a great drop gets into the Timekeeper's works: his clock stops, and time with it. Only the child goes on, and can push the wheel free. */
export class TimeStops implements RareMoment {
  readonly id = 'time';
  readonly group: Group;
  /** How fast the world goes (0..1). */
  pace = 1;
  met = false;
  /** The wheel waits for a push: its middle, and where to stand before it. */
  wheel: { readonly at: Point; readonly stand: Point } | null = null;
  private readonly rain: HungRain;
  private place: ReturnType<typeof settingWheel> | null = null;
  private phase: 'stop' | 'still' | 'push' | 'go' = 'go';
  private t = 0;
  private stuck = 0;
  private tried = 0;
  /** Seconds the wheel has turned under the hand, and from where. */
  private spin: number = TIME.push;
  private from = 0;

  constructor(private readonly world: StoppedWorld) {
    this.rain = new HungRain(world.low);
    this.group = this.rain.group;
  }

  cause(): boolean {
    const { climate, kid, clock } = this.world;
    const [{ rain, dark, sky }, c, p] = [climate.now, clock(), kid()];
    return sky === 'rain' && rain > CAUSE.rain && dark < CAUSE.dark && !!c && !!p && Math.hypot(c.x - p.x, c.z - p.z) < CAUSE.near;
  }

  begin(): void {
    const kid = this.world.kid()!;
    const place = (this.place = settingWheel(this.world.clock()!));
    Object.assign(this, { phase: 'stop', t: 0, tried: 0, met: false });
    this.rain.lay(this.splashes(kid, place.stand), place.drop, kid);
    if (!this.world.still) this.world.camera.sight = place.at;
  }

  step(dt: number, leave: boolean): boolean {
    const { climate, works, kid, px } = this.world;
    this.t += dt;
    const p = kid();
    if ((leave || !p) && this.phase !== 'go') this.goOn();
    const stopping = this.phase === 'stop' || this.phase === 'still';
    this.pace = MathUtils.clamp(this.pace + (stopping ? -dt / TIME.stop : this.phase === 'go' ? dt / TIME.go : 0), 0, 1);
    this.stuck = MathUtils.clamp(this.stuck + (stopping ? dt / 0.5 : -dt / 0.25), 0, 1);
    if (this.phase === 'stop' && this.pace === 0) Object.assign(this, { phase: 'still', t: 0 });
    if (this.phase === 'still') this.stand();
    if (this.spin < TIME.push) {
      this.spin = Math.min(TIME.push, this.spin + dt);
      works.jam.turned = this.from + 1.3 * smooth(this.spin / TIME.push);
    }
    if (this.phase === 'push' && this.t > TIME.push * 0.5) this.goOn();
    const hung = 1 - this.pace;
    climate.veil.hang = smooth(hung * 1.4);
    for (const at of this.rain.step(dt, smooth(hung), this.pace, this.stuck, p, px())) this.world.splash(at, 5, 0.25);
    return this.phase !== 'go' || this.pace < 1;
  }

  /** The child pushes the wheel: the drop bursts out and time goes on. */
  push(): void {
    if (!this.wheel) return;
    const { works, splash, play } = this.world;
    this.from = works.jam.turned;
    Object.assign(this, { phase: 'push', t: 0, spin: 0, wheel: null });
    works.jam.k = 0;
    splash(this.place!.drop, 12, 0.5);
    play('lift', this.place!.at, HEAR);
  }

  drop(): void {
    this.pace = 1;
    this.wheel = null;
    this.world.climate.veil.hang = this.world.works.jam.k = 0;
    this.group.visible = false;
  }

  /** Time stands still: only the works try, again and again, to go on. */
  private stand(): void {
    const { works, play } = this.world;
    const { at, stand } = this.place!;
    this.wheel = { at, stand };
    this.met ||= this.t > TIME.met;
    const k = (this.t % TRY) / TRY;
    works.jam.k = k < 0.16 ? smooth(k / 0.16) : 1 - smooth(Math.min(1, (k - 0.16) / 0.3));
    const tries = Math.floor(this.t / TRY + 0.9);
    if (tries > this.tried) {
      this.tried = tries;
      play('click', at, HEAR);
    }
    if (this.t <= TIME.wait) return;
    this.world.splash(this.place!.drop, 8, 0.4);
    this.goOn();
  }

  private goOn(): void {
    this.phase = 'go';
    this.wheel = null;
    this.world.works.jam.k = 0;
  }

  /** Where drops had just come down: round the child, and on its way to the wheel. */
  private splashes(kid: Point, to: Point): Point[] {
    const out: Point[] = [];
    const yaw = Math.atan2(to.x - kid.x, to.z - kid.z);
    for (let i = 0; i < 40 && out.length < 12; i++) {
      const [a, r] = [yaw + ((i * 0.618) % 1 - 0.5) * (i < 20 ? 1.9 : 6.2), 2.4 + ((i * 0.381) % 1) * 6.5];
      const [x, z] = [kid.x + Math.sin(a) * r, kid.z + Math.cos(a) * r];
      const y = this.world.ground(x, z, kid.y);
      if (y !== null && Math.abs(y - kid.y) < 1 && out.every((o) => Math.hypot(o.x - x, o.z - z) > 1.1)) out.push({ x, y: y + 0.02, z });
    }
    return out;
  }
}
