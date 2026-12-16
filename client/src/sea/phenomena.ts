import { Group, type ShaderMaterial } from 'three';
import { Sail } from './boat-motion';
import { Geyser } from './geyser';
import type { BoatHooks, PhenomenonArt, PhenomenonDeps } from './phenomenon';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';
import { StormCell } from './storm-cell';
import { SwellField } from './swell';
import { Waterspout } from './waterspout';
import { view, type Weather, type WeatherWorld } from './weather';
import { PHENOMENA, placePhenomenon, type PhenomenonKind, type PhenomenonSpot, type WeatherPlan } from './weather-plan';

/** Seconds a phenomenon fades in and out; the slowest boat a new one waits for (m/s). */
const FADE_S = 3;
const MOVING = 3;
/** Big waves: crest height (m), the most a ride adds to the speed (m/s), how long a ride lasts and rests (s). */
const CREST = { lots: 1.6, calm: 0.7 } as const;
const SURF = { lift: 3, push: 5, ride: 0.6, rest: 3.5 } as const;

/** Big waves: a swell set rolls the way the boat sails; running down a crest's face gives a short speed lift. */
class Swell implements PhenomenonArt {
  readonly group = new Group();
  private calm = false;
  private ride = 0;
  private rest = 0;
  private told = false;
  private readonly slope = { x: 0, z: 0 };

  constructor(private readonly deps: PhenomenonDeps) {}

  start(spot: PhenomenonSpot, _ctx: SeaContext, calm: boolean): void {
    this.calm = calm;
    this.ride = 0;
    this.rest = 0;
    this.told = false;
    this.deps.swell.yaw = spot.yaw;
    this.deps.env.play('wave', spot);
  }

  update(ctx: SeaContext, dt: number, fade: number): boolean {
    const { swell, hooks, env } = this.deps;
    swell.want((this.calm ? CREST.calm : CREST.lots) * fade);
    const b = hooks.boat;
    swell.slope(b.x, b.z, this.slope);
    const down = -(this.slope.x * Math.sin(b.yaw) + this.slope.z * Math.cos(b.yaw));
    const withIt = Math.cos(b.yaw - swell.yaw) > 0.5;
    this.rest = Math.max(0, this.rest - dt);
    if (this.ride === 0 && this.rest === 0 && withIt && down > 0.06 && b.speed > 4 && b.hop === 0 && ctx.afloat) {
      this.ride = SURF.ride;
      if (!this.told) {
        this.told = true;
        env.events.emit({ kind: 'toast', text: 'Big waves! Ride down a wave for a speed boost.' });
      }
    }
    if (this.ride > 0) {
      this.ride = Math.max(0, this.ride - dt);
      b.speed = Math.min(Sail.boost + SURF.lift, b.speed + SURF.push * dt);
      if (Math.random() < dt * 10) env.splash(b.x + Math.sin(b.yaw) * 2.6, swell.height(b.x, b.z), b.z + Math.cos(b.yaw) * 2.6, 2, 0.5);
      if (this.ride === 0) this.rest = SURF.rest;
    }
    return true;
  }
}

/**
 * The sea's phenomena: big waves, a storm cell, a waterspout, a sea geyser. One at a time, rarely (the shared `WeatherPlan`'s
 * sea lane, metres sailed), only on open water while no other sea moment runs; each fades in, plays, passes and fades out.
 * The swell field lives here (the boat rides it); the storm asks the sky (`Weather`) to darken and flash.
 */
export class Phenomena implements SeaSystem {
  readonly swell: SwellField;
  /** The Demo runs: no journal lines. */
  silent = false;
  private readonly arts: Record<PhenomenonKind, PhenomenonArt>;
  private spot: PhenomenonSpot | null = null;
  private t = 0;
  private out = 0;
  private forced = false;
  private readonly was = { x: NaN, z: NaN };

  constructor(
    private readonly env: SeaEnv,
    private readonly plan: WeatherPlan,
    private readonly world: WeatherWorld,
    sky: Weather,
    hooks: BoatHooks,
    sea: ShaderMaterial | null,
    colours: { deep: number; foam: number; sun: readonly [number, number, number] },
  ) {
    this.swell = new SwellField(world.islands, sea, colours, env.tier === 'low');
    env.add(this.swell.mesh);
    const deps: PhenomenonDeps = { env, swell: this.swell, sky, hooks };
    this.arts = { swell: new Swell(deps), storm: new StormCell(deps), spout: new Waterspout(deps), geyser: new Geyser(deps) };
    for (const [k, a] of Object.entries(this.arts)) {
      a.group.visible = false;
      a.group.name = `phenomenon-${k}`;
      env.add(a.group);
    }
  }

  /** The running phenomenon, if any. */
  get running(): PhenomenonKind | null {
    return this.spot?.kind ?? null;
  }

  /** Starts `kind` now ahead of the boat (the Demo, shots), past the timetable and the pacer. */
  force(kind: PhenomenonKind, ctx: SeaContext): boolean {
    const spot = placePhenomenon(kind, ctx.boat, null, this.world.islands, [], Math.random, view(ctx));
    if (!spot) return false;
    this.stop();
    this.forced = true;
    this.begin(spot, ctx);
    return true;
  }

  /** Fades the running phenomenon out now. */
  release(): void {
    if (this.spot && this.out === 0) this.out = 0.001;
  }

  update(ctx: SeaContext, dt: number): void {
    const b = ctx.boat;
    const moved = Number.isNaN(this.was.x) ? 0 : Math.hypot(b.x - this.was.x, b.z - this.was.z);
    this.was.x = b.x;
    this.was.z = b.z;
    if (!this.spot) {
      const busy = ctx.quiet || b.speed < MOVING || !this.env.pacer.may(ctx.quiet);
      const fresh = this.plan.stepSea({ afloat: ctx.afloat, busy, moved, boat: b, target: this.world.target(), islands: this.world.islands, ports: this.world.ports, half: view(ctx) });
      if (fresh) {
        this.forced = false;
        this.env.pacer.begin(`sea:${fresh.kind}`);
        this.begin(fresh, ctx);
      }
    }
    const s = this.spot;
    if (s) {
      const art = this.arts[s.kind];
      this.t += dt;
      const fade0 = Math.min(1, this.t / FADE_S, Math.max(0, 1 - this.out / FADE_S));
      const alive = art.update(ctx, dt, fade0, this.t);
      if (this.out === 0 && (!alive || !ctx.afloat || this.t > s.seconds - FADE_S)) this.out = 0.001;
      if (this.out > 0) this.out += dt;
      if (this.out >= FADE_S) this.stop();
    }
    this.swell.update(b.x, b.z, dt);
  }

  dispose(): void {
    this.swell.dispose();
    for (const a of Object.values(this.arts)) {
      a.group.removeFromParent();
      (a as { dispose?: () => void }).dispose?.();
    }
  }

  private begin(spot: PhenomenonSpot, ctx: SeaContext): void {
    this.spot = spot;
    this.plan.sea = spot;
    this.t = 0;
    this.out = 0;
    const art = this.arts[spot.kind];
    art.start(spot, ctx, this.plan.level === 'calm');
    art.group.visible = true;
    if (!this.silent) this.env.events.emit({ kind: 'spot', what: PHENOMENA[spot.kind].name, x: spot.x, z: spot.z });
  }

  private stop(): void {
    const s = this.spot;
    if (!s) return;
    this.arts[s.kind].group.visible = false;
    this.spot = null;
    if (this.forced) this.plan.sea = null;
    else {
      this.plan.endSea();
      this.env.pacer.end(`sea:${s.kind}`);
    }
  }
}
