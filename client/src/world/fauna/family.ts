import { Vector3 } from 'three';
import { HOME, type Den } from './den';
import { FAMILY } from './breeds';
import { PERCHES } from './homes';
import { POSES } from './poses';
import { J, POSE, type FamilyRig, type Pose } from './rig';
import { LIVES, type Act, type Air, type Beat, type Face, type Life, type Mood, type Scene, type Spot } from './scenes';

/** The child in the den's own frame, and how fast it moves (m/s). */
export interface Visitor {
  near: boolean;
  x: number;
  z: number;
  v: number;
}
/** What the family asks of the world: white puffs of snow or water at a spot of its den, and where the painted way lies (moves `p` off it). */
export interface World {
  puff(x: number, y: number, z: number, n: number, s: number): void;
  clear(p: { x: number; z: number }): void;
}

const WALK = 0.9;
/** Seconds an animal stays at one thing while all is calm. */
const LINGER = [16, 30] as const;
/** The child: seen and looked at this near (m), stepped aside for, still this long (s) before one comes to it, running in this fast and near startles. */
const KID = { looks: 8, aside: 1.25, still: 2.6, comes: 7, by: 1.75, rush: 3.7, startle: 3.2, hush: 7 } as const;
/** How fast poses, turns and looks follow (1/s), a turn at most (rad/s). */
const RATE = { pose: 7, air: 14, look: 5, turn: 5.5 } as const;
const BODY = 0.5;

/** One animal: where it is and goes, and what its joints do. */
class Animal {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  v = 0;
  act: Act = { p: 'stand' };
  /** Seconds until it turns to something else while all is calm, and which of its list it does. */
  left = 0;
  turn = 0;
  /** Seconds it is held by the child: startled, looking, walking up. */
  held = 0;
  readonly goal = { x: 0, y: 0, z: 0 };
  going = false;
  /** A leap: seconds in, its length, where from. */
  air = -1;
  span = 1;
  readonly from = { x: 0, y: 0, z: 0 };
  pitch = 0;
  gait = 0;
  lookYaw = 0;
  lookNod = 0;
  over = 0;
  readonly now: Pose = new Float32Array(POSE);
  readonly out: Pose = new Float32Array(POSE);
  constructor(readonly i: number, readonly size: number) {}
}

const near = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (k: number): number => k * k * (3 - 2 * k);
const TROT = [0, 1, 1, 0] as const;
/** The pose being laid out, and a small turn on top of one of its joints. */
let OUT: Pose = new Float32Array(POSE);
const add = (j: number, c: 0 | 1 | 2, v: number): void => void (OUT[3 + j * 4 + c]! += v);
const [P, TOY] = [{ x: 0, y: 0, z: 0 }, new Vector3()];

/** A family living in its den: calm by itself, aware of the air and the child, and playing one of its games when told to. Everything in the den's own frame. */
export class Family {
  readonly animals: readonly Animal[];
  mood: Mood = 'rest';
  /** The game on, its beat and the seconds in it. */
  scene: Scene | null = null;
  private beat = 0;
  private s = 0;
  private last = '';
  private t = 0;
  private stays = 0;
  private readonly life: Life;
  private readonly home: { readonly z: number; readonly r: number };
  /** What they all come to look at, in the den's frame. */
  wonder: { readonly x: number; readonly z: number } | null = null;
  private beheld = false;
  /** How much of its size the family has: it grows in where it comes into sight far off. */
  grown = 1;
  private readonly toy = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, size: 0, yaw: 0, on: false };
  private readonly water: boolean;

  constructor(readonly den: Den, private readonly rig: FamilyRig, count: number, private readonly world: World, private readonly rand: () => number = Math.random) {
    this.life = LIVES[den.kind];
    this.water = den.kind === 'whale';
    this.home = { z: -den.r * HOME.back, r: HOME.r[den.kind] };
    this.animals = FAMILY[den.kind].sizes.slice(0, count).map((size, i) => new Animal(i, size));
  }

  /** Has everyone where they would be by now: what a child finds who comes to the island. */
  settle(air: Air): void {
    this.scene = null;
    this.toy.on = false;
    this.mood = this.life.mood(air);
    for (const a of this.animals) {
      a.left = a.held = 0;
      a.turn = Math.floor(this.rand() * 3);
      this.place(a, 'bed', a);
      this.calm(a);
      a.left *= this.rand();
      if (a.going || a.air >= 0) this.land(a);
      a.going = false;
      a.yaw = this.bearing(a, a.act.face ?? [0, 1]);
      a.now.set(POSES[this.den.kind][a.act.p]);
    }
  }

  /** The games that suit the air now. */
  games(air: Air): readonly Scene[] {
    return this.life.scenes.filter((s) => s.when(air, this.mood, this.den.bank !== null));
  }

  /** Starts a game that suits the air, another than the last one when there is a choice; false when there is none. */
  play(air: Air, name?: string): boolean {
    const all = this.games(air);
    const fresh = all.filter((s) => (name ? s.name === name : s.name !== this.last));
    const from = fresh.length || name ? fresh : all;
    const scene = from[Math.floor(this.rand() * from.length)];
    if (!scene) return false;
    this.scene = scene;
    this.last = scene.name;
    this.toy.on = false;
    this.start(0);
    return true;
  }

  step(dt: number, air: Air, kid: Visitor): void {
    this.t += dt;
    const mood = this.life.mood(air);
    if (mood !== this.mood && !this.scene) {
      // One after another, not all at once.
      this.mood = mood;
      for (const a of this.animals) a.left = a.i * 1.3 + 0.2;
    }
    this.stays = kid.near && kid.v < 0.3 ? this.stays + dt : 0;
    if (this.wonder || this.beheld) this.behold(this.wonder);
    if (this.scene) this.run(dt);
    else if (!this.beheld) for (const a of this.animals) this.mind(a, dt, kid);
    else for (const a of this.animals) if ((a.left -= dt) <= 0) a.left = Infinity, this.take(a, this.watching(a), 0);
    for (const a of this.animals) {
      this.move(a, dt, kid);
      this.pose(a, dt, kid, air);
    }
    this.show(dt);
  }

  /** Leaves everything for `w`, one after another; back to what they were at once it is gone. */
  private behold(w: { readonly x: number; readonly z: number } | null): void {
    if (w) this.toy.x = w.x, this.toy.y = 0.7, this.toy.z = w.z;
    if (!!w === this.beheld) return;
    this.beheld = !!w;
    this.scene = null;
    this.toy.on = false;
    for (const a of this.animals) a.left = a.held = 0.4 + 1.1 * a.i;
  }

  /** Where and how an animal looks at the wonder: in a ring round it, on the side of its home; an owl from its perch. */
  private watching(a: Animal): Act {
    if (this.den.kind === 'owl') return { p: 'stand', face: 'toy' };
    const { toy, home, den: { r } } = this;
    const at = Math.atan2(-toy.x, home.z - toy.z) + [0.75, -0.8, 1.7, -1.75][a.i % 4]!;
    const far = 1.75 + 0.25 * (a.i % 2);
    return { p: a.i % 2 ? 'stalk' : 'sit', to: [(toy.x + Math.sin(at) * far) / r, (toy.z + Math.cos(at) * far) / r], v: 1.2, face: 'toy' };
  }

  private run(dt: number): void {
    this.s += dt;
    if (this.s < this.scene!.beats[this.beat]!.s) return;
    if (this.beat + 1 < this.scene!.beats.length) return this.start(this.beat + 1);
    this.scene = null;
    this.toy.on = false;
    for (const a of this.animals) a.left = 2 + 5 * a.i;
  }

  private start(k: number): void {
    const beat = this.scene!.beats[k]!;
    this.beat = k;
    this.s = 0;
    for (const a of this.animals) {
      const act = beat.who[Math.min(a.i, beat.who.length - 1)]!;
      this.take(a, act, beat.s);
      // Who shares another's part keeps a little behind it.
      if (a.i >= beat.who.length && typeof act.to === 'object') a.goal.x += 0.08 * this.den.r, a.goal.z -= 0.38 * this.den.r;
    }
    if (beat.puff) {
      const a = this.animals[beat.who[0]!.over || beat.who.length < 2 || beat.who[0]!.p === 'dive' || beat.who[0]!.p === 'show' ? 0 : 1] ?? this.animals[0]!;
      this.world.puff(a.x, a.y, a.z, beat.puff, 0.35);
    }
    this.toss(beat);
  }

  private toss(beat: Beat): void {
    const [t, o] = [this.toy, beat.toy];
    if (!this.scene!.toy || (!o && !t.on)) return;
    if (!t.on) {
      // A flyer or a leaf comes from over the rim, a spark from the mouth.
      t.on = true;
      t.size = 0;
      if (this.scene!.toy === 'thing') this.mouth(0, t);
      else Object.assign(t, { x: -1.4 * this.den.r, y: 2.6, z: 0.9 * this.den.r });
    }
    t.fx = t.x, t.fy = t.y, t.fz = t.z;
    const to = o?.to;
    if (!to) return;
    if (to === 'bank' || to === 'bankend') {
      const b = this.den.bank ?? { x: 0, z: 1 };
      const d = Math.hypot(b.x, b.z) || 1;
      const side = to === 'bank' ? -1 : 1;
      t.tx = b.x * (1 + 0.6 / d) + (side * b.z) / d, t.tz = b.z * (1 + 0.6 / d) - (side * b.x) / d, t.ty = -0.35;
      if (o.gone) t.x = t.fx = t.tx, t.y = t.fy = t.ty, t.z = t.fz = t.tz;
    } else if (to !== 'head') t.tx = to[0] * this.den.r, t.tz = to[1] * this.den.r, t.ty = to[2];
  }

  private mouth(i: number, t: { x: number; y: number; z: number }): void {
    const a = this.animals[i]!;
    this.rig.point(i, J.head, TOY.set(0, 0.95, 1.05));
    t.x = TOY.x || a.x, t.y = TOY.y || a.y + 0.8, t.z = TOY.z || a.z;
  }

  /** Gives an animal something to do; a leap lasts `s`. */
  private take(a: Animal, act: Act, s: number): void {
    // The beat ends within a frame of the landing.
    if (a.air >= 0) this.land(a);
    a.act = act;
    a.going = act.to !== undefined;
    if (act.to) this.place(a, act.to, a.goal);
    if (act.hop === undefined) return;
    this.splash(a, 0.4);
    a.air = 0;
    a.span = s;
    Object.assign(a.from, { x: a.x, y: a.y, z: a.z });
    a.going = false;
  }

  /** Ends a way or a leap where it leads. */
  private land(a: Animal): void {
    Object.assign(a, { x: a.goal.x, y: a.goal.y, z: a.goal.z, air: -1, v: 0 });
    this.splash(a, 0.8);
    // Down on a perch or back at rest: it goes on with what it was there for.
    if (!this.scene && this.den.kind === 'owl') a.act = { p: this.mood === 'sleep' ? 'sleep' : this.mood === 'shelter' ? 'huddle' : 'stand', face: a.act.face ?? [0, 1] };
  }

  private splash(a: Animal, s: number): void {
    if (this.water) this.world.puff(a.x, 0, a.z, 7, s);
  }

  /** What an animal does while nothing is on: its list, one after another, unless the child matters more. */
  private mind(a: Animal, dt: number, kid: Visitor): void {
    a.left -= dt;
    a.held -= dt;
    const d = kid.near ? near(a, kid) : Infinity;
    if (this.water || this.den.kind === 'owl') {
      if (a.left <= 0) this.calm(a);
      if (a.i === 0 && this.mood === 'sleep' && d < 6 && a.held < -14) a.held = 4, a.left = 4, this.take(a, { p: 'peek', face: a.act.face ?? [0, 1] }, 0);
      return;
    }
    if (this.mood === 'sleep' || this.mood === 'shelter') {
      if (a.left <= 0) return this.calm(a);
      // Someone comes close: a head goes up, then down again when nothing happens.
      const wakes = d < (kid.v > KID.rush ? KID.startle + 1 : a.i === 0 ? 3.6 : 1.9);
      if (wakes && !a.going && a.act.p === 'sleep' && a.held < -10) a.held = a.left = KID.hush * 0.7, this.take(a, { p: 'peek', face: a.act.face ?? [0, 1] }, 0);
      return;
    }
    if (d < KID.startle && kid.v > KID.rush && a.held < -4 && a.air < 0) {
      // A child that runs in: up and a hop back, then an invitation to play.
      const k = 1.5 / Math.max(0.3, d);
      P.x = clamp(a.x + (a.x - kid.x) * k, -0.8 * this.den.r, 0.8 * this.den.r);
      P.z = clamp(a.z + (a.z - kid.z) * k, -0.1 * this.den.r, 0.8 * this.den.r);
      this.take(a, { p: 'leap', hop: 0.35, to: [P.x / this.den.r, P.z / this.den.r] }, 0.45);
      a.held = a.left = 3.4;
      return;
    }
    if (a.air < 0 && a.act.p === 'leap') return this.take(a, { p: 'bow', face: 'kid', over: 'wag' }, 0);
    if (d < KID.aside && a.air < 0 && !a.going) {
      const k = 1.5 / Math.max(0.3, d);
      this.take(a, { p: 'stand', to: [(a.x + (a.x - kid.x) * k) / this.den.r, (a.z + (a.z - kid.z) * k) / this.den.r], v: 1.5, face: 'kid' }, 0);
      a.held = a.left = 3;
      return;
    }
    // One is curious: a child that stands still gets a visit.
    if (a.i === 0 && this.stays > KID.still && a.held <= 0 && Math.hypot(kid.x, kid.z) < this.den.r + KID.comes - 3.5) {
      a.held = a.left = KID.hush;
      if (a.act.to !== 'kid') this.take(a, { p: 'sit', to: 'kid', v: 1.1, face: 'kid', over: 'wag' }, 0);
      return;
    }
    if (a.left <= 0) this.calm(a);
  }

  private calm(a: Animal): void {
    const l = this.life;
    const list = this.mood === 'sleep' ? l.sleep : this.mood === 'shelter' ? l.shelter : l.rest[Math.min(a.i, l.rest.length - 1)]!;
    const act = this.mood === 'rest' ? list[a.turn++ % list.length]! : list[Math.min(a.i, list.length - 1)]!;
    a.left = LINGER[0] + this.rand() * (LINGER[1] - LINGER[0]);
    // An owl goes to its perch on the wing.
    const spot = this.den.kind === 'owl' && act.to === 'bed' && this.place(a, 'bed', P) && Math.hypot(P.x - a.x, P.y - a.y, P.z - a.z) > 0.2;
    this.take(a, spot ? { ...act, hop: 0.5, p: 'leap' } : act, 2);
  }

  /** Writes the place `to` is for `a` into `p`, clear of the home and of the painted way. */
  private place(a: Animal, to: Spot, p: { x: number; y: number; z: number }): true {
    const { r, bank, kind } = this.den;
    p.y = 0;
    if (to === 'bed') {
      const b = this.life.beds[Math.min(a.i, this.life.beds.length - 1)]!;
      if (kind === 'owl') {
        const q = PERCHES[b[2]]!;
        p.x = q[0], p.y = q[1], p.z = this.home.z + q[2];
        return true;
      }
      p.x = b[0] * r, p.z = this.home.z + this.home.r + 0.45 + b[1] * r;
    } else if (to === 'bank') {
      const b = bank ?? { x: 0, z: r };
      const k = 1 - 0.6 / Math.max(1, Math.hypot(b.x, b.z));
      p.x = b.x * k, p.z = b.z * k;
      return true;
    } else if (to === 'mate') {
      const m = this.animals[a.i ? 0 : 1] ?? a;
      const d = near(a, m) || 1;
      p.x = m.x + ((a.x - m.x) / d) * 0.55, p.z = m.z + ((a.z - m.z) / d) * 0.55;
    } else if (to === 'kid') {
      p.x = this.seen.x, p.z = this.seen.z;
      const d = near(a, p) || 1;
      const k = Math.max(0, d - KID.by) / d;
      p.x = a.x + (p.x - a.x) * k, p.z = a.z + (p.z - a.z) * k;
      const out = Math.hypot(p.x, p.z) / (r + 0.2);
      if (out > 1) p.x /= out, p.z /= out;
    } else {
      p.x = to[0] * r, p.z = to[1] * r;
      const out = Math.hypot(to[0], to[1]);
      if (out > 1.05) p.x /= out, p.z /= out;
    }
    if (!this.water) this.world.clear(p);
    return true;
  }
  /** The child where it was last frame. */
  private readonly seen = { x: 0, z: 9 };

  private bearing(a: Animal, f: Face): number {
    const { bank } = this.den;
    if (typeof f === 'object') return Math.atan2(f[0], f[1]);
    const at = f === 'kid' ? this.seen : f === 'toy' ? this.toy : f === 'mate' ? this.animals[a.i ? 0 : 1] ?? this.seen : f === 'bank' ? bank ?? this.seen : { x: 0, z: this.home.z };
    return Math.atan2(at.x - a.x, at.z - a.z);
  }

  private move(a: Animal, dt: number, kid: Visitor): void {
    if (kid.near) this.seen.x = kid.x, this.seen.z = kid.z;
    if (a.air >= 0) return this.fly(a, dt);
    const { act } = a;
    let pace = 0;
    if (act.ring !== undefined) {
      const at = Math.atan2(a.x, a.z - 0.2 * this.den.r) + Math.sign(act.ring) * 0.75;
      const r = Math.abs(act.ring) * this.den.r;
      a.goal.x = Math.sin(at) * r, a.goal.z = 0.2 * this.den.r + Math.cos(at) * r;
      pace = act.v ?? WALK;
    } else if (a.going) {
      const d = near(a, a.goal);
      if (d < 0.12) a.going = false;
      else pace = Math.min(act.v ?? WALK, 0.25 + d * 2.2);
    }
    const want = pace ? Math.atan2(a.goal.x - a.x, a.goal.z - a.z) : act.face && !act.over?.startsWith('kick') ? this.bearing(a, act.face) : a.yaw;
    const off = wrap(want - a.yaw);
    const asleep = act.p === 'sleep' || act.p === 'peek' || act.p === 'huddle' || act.p === 'lie';
    const most = (pace ? RATE.turn : this.water ? 0.9 : asleep ? 1.1 : 3.2) * dt;
    // Only a real turn moves the feet; a smaller one is the head's.
    if (pace || Math.abs(off) > 0.5 || act.over === 'wiggle') a.yaw = wrap(a.yaw + clamp(off, -most, most) * (pace ? 1 : Math.min(1, Math.abs(off) * 2)));
    a.v += (pace * Math.max(0.12, Math.cos(clamp(off, -1.5, 1.5))) - a.v) * Math.min(1, 7 * dt);
    if (!pace && a.v < 0.02) a.v = 0;
    a.x += Math.sin(a.yaw) * a.v * dt;
    a.z += Math.cos(a.yaw) * a.v * dt;
    if (a.y) a.y = this.den.kind === 'owl' ? a.y : Math.max(0, a.y - 3 * dt);
    a.gait += a.v * dt * (this.water ? 2.2 : 5.2 / a.size);
    a.pitch += -a.pitch * Math.min(1, 9 * dt);
    if (this.den.kind === 'owl') return;
    // Never through its home, nor through one another.
    this.push(a, 0, this.home.z, this.home.r + 0.28);
    for (const b of this.animals) if (b !== a) this.push(a, b.x, b.z, BODY * (a.size + b.size) * (this.water ? 1.35 : this.mood === 'rest' ? 0.92 : 0.5));
  }

  private push(a: Animal, x: number, z: number, r: number): void {
    if (!r) return;
    const d = Math.hypot(a.x - x, a.z - z);
    if (d >= r || d < 1e-4) return;
    const k = ((r - d) / d) * 0.18;
    a.x += (a.x - x) * k, a.z += (a.z - z) * k;
  }

  /** One frame of a leap, or of a flight round a loop. */
  private fly(a: Animal, dt: number): void {
    const { act, from, goal } = a;
    a.air += dt / a.span;
    const u = Math.min(1, a.air);
    const k = act.loop ? smooth(u) : u;
    const turn = act.loop ? Math.sin(Math.PI * u) * Math.abs(act.loop) : 0;
    const at = Math.sign(act.loop ?? 1) * 2 * Math.PI * u + (act.loop ? Math.PI * (act.loop > 0 ? 0 : 1) : 0);
    const [x, y, z] = [a.x, a.y, a.z];
    a.x = from.x + (goal.x - from.x) * k + Math.sin(at) * turn;
    // A loop swings out over the den's open side, never back over its home.
    a.z = from.z + (goal.z - from.z) * k + (1 - Math.cos(at)) * turn * 0.5;
    a.y = from.y + (goal.y - from.y) * k + 4 * u * (1 - u) * act.hop!;
    const d = Math.hypot(a.x - x, a.z - z);
    if (d > 0.3 * dt) {
      const off = wrap(Math.atan2(a.x - x, a.z - z) - a.yaw);
      a.yaw = wrap(a.yaw + off * Math.min(1, 9 * dt));
    }
    const nod = this.den.kind === 'owl' ? 0.25 : this.water ? 1 : 0.75;
    a.pitch += (-Math.atan2(a.y - y, Math.max(d, 0.4 * dt)) * nod - a.pitch) * Math.min(1, 12 * dt);
    if (u < 1) return;
    this.land(a);
  }

  /** Blends the animal's joints towards its pose and lays the small movements on top. */
  private pose(a: Animal, dt: number, kid: Visitor, air: Air): void {
    const { kind } = this.den;
    const flying = a.air >= 0;
    const moving = a.v > 0.25 && !flying;
    const { p } = a.act;
    const low = p === 'stalk' || p === 'dive' || (this.water && p === 'peek');
    const pose = POSES[kind][moving && !low && p !== 'show' ? 'stand' : flying ? 'leap' : this.scene && kind === 'owl' && p === 'leap' ? 'stand' : p];
    const k = 1 - Math.exp(-(flying ? RATE.air : a.act.over === 'kick' ? 9 : RATE.pose * (p === 'sleep' ? 0.35 : this.water ? 0.45 : 0.8)) * dt);
    for (let i = 0; i < POSE; i++) a.now[i]! += (pose[i]! - a.now[i]!) * k;
    const o = a.out;
    o.set(a.now);
    const t = this.t + a.i * 1.7;
    OUT = o;
    const asleep = p === 'sleep' || p === 'huddle';
    o[1]! += a.pitch;
    // Breath: slower and deeper asleep.
    o[3 + 3]! *= 1 + (asleep ? 0.035 * Math.sin(t * 1.5) : 0.014 * Math.sin(t * 2.6));
    if (!asleep && Math.sin(t * 0.9) * Math.sin(t * 2.3) > 0.93) o[3 + J.eyes * 4 + 3]! *= 0.12;
    this.look(a, dt, kid, asleep || moving || flying);
    add(J.head, 0, a.lookYaw), add(J.head, 1, a.lookNod);
    if (this.water) this.swim(a, t, o);
    else if (moving) this.gait(a, o);
    if (flying && kind === 'owl') {
      // Strokes on the way up, a glide on the way down.
      const beat = Math.sin(t * 10.5) * clamp(1.5 - a.air * 1.6, 0.12, 1);
      for (const s of [0, 1]) add(J.armL + s, 2, (s ? -1 : 1) * 0.65 * beat), add(J.legL + s, 2, (s ? -1 : 1) * 0.5 * Math.sin(t * 10.5 - 0.9) * clamp(1.5 - a.air * 1.6, 0.12, 1));
    }
    if (kind === 'dragon') {
      const open = flying ? 1 : 0;
      for (const s of [0, 1]) {
        const e = J.earL + s;
        if (open && a.act.loop) o[3 + e * 4]! *= 0.2, add(e, 2, (s ? -1 : 1) * (0.15 + 0.75 * Math.sin(t * 13)));
        else add(e, 2, (s ? -1 : 1) * 0.04 * Math.sin(t * 1.2));
      }
    } else if (!this.water && kind !== 'owl') {
      // An ear turns now and then, both lie back in the wind.
      const flick = Math.max(0, Math.sin(t * 0.7 + 1) * Math.sin(t * 1.9)) ** 14;
      add(J.earL, 0, flick * 0.9), add(J.earR, 1, flick * -0.5);
      if (air.windy) for (const s of [0, 1]) add(J.earL + s, 1, -0.25 - 0.1 * Math.sin(t * 7 + s));
    }
    if (kind !== 'owl' && !asleep) add(J.tail, 0, 0.1 * Math.sin(t * 0.8)), add(J.tip, 0, 0.14 * Math.sin(t * 0.8 - 0.7));
    this.overlay(a, t, dt, o);
    this.rig.put(a.i, a.x, a.y, a.z, a.yaw, a.size * this.grown, o);
  }

  /** The head turns to what the animal looks at, as far as a neck goes. */
  private look(a: Animal, dt: number, kid: Visitor, no: boolean): void {
    const f = a.act.face;
    const child = kid.near && near(a, kid) < KID.looks && (!this.scene || f === 'kid');
    const k = Math.min(1, RATE.look * dt);
    let [yaw, nod] = [0, 0];
    if (!no && p4(a.act.p) && (child || f === 'toy' || f === 'mate')) {
      const at = child ? this.seen : f === 'toy' ? this.toy : this.animals[a.i ? 0 : 1] ?? this.seen;
      const up = child ? 1.35 : f === 'toy' ? this.toy.y : 0.7;
      const far = Math.max(0.5, near(a, at));
      const off = wrap(Math.atan2(at.x - a.x, at.z - a.z) - a.yaw);
      const most = this.den.kind === 'owl' ? 2 : 1.05;
      if (Math.abs(off) < most + 0.8) yaw = clamp(off, -most, most), nod = -clamp(Math.atan2(up - a.y - 0.85 * a.size, far), -0.6, 0.6) * (this.water ? 0 : 0.8);
    }
    a.lookYaw += (yaw - a.lookYaw) * k;
    a.lookNod += (nod - a.lookNod) * k;
  }

  private gait(a: Animal, o: Pose): void {
    const run = clamp((a.v - 1.9) / 0.8, 0, 1);
    const wide = Math.min(0.8, 0.28 + a.v * 0.2);
    const g = a.gait;
    // A trot goes crosswise; a run is a gallop, forelegs then hind legs.
    for (let i = 0; i < 4; i++) add(J.armL + i, 1, wide * Math.sin(g + TROT[i]! * Math.PI) * (1 - run) + run * 0.95 * Math.sin(g * 0.8 + (i > 1 ? 2.5 : 0) + (i % 2) * 0.35));
    o[0]! += 0.03 * Math.abs(Math.sin(g)) * (1 - run) + run * 0.09 * Math.max(0, Math.sin(g * 0.8 + 1));
    o[1]! += run * 0.13 * Math.sin(g * 0.8 + 0.6);
    add(J.tail, 1, run * 0.25), add(J.tail, 0, 0.12 * Math.sin(g * 0.5));
    if (this.den.kind === 'bear') o[2]! += 0.07 * Math.sin(g * 0.5) * (1 - run);
  }

  private swim(a: Animal, t: number, o: Pose): void {
    o[0]! += 0.05 * Math.sin(t * 1.1);
    o[2]! += 0.04 * Math.sin(t * 0.8);
    const k = 0.07 + Math.min(0.3, a.v * 0.16);
    add(J.rump, 1, k * Math.sin(t * 1.3 + a.gait)), add(J.tail, 1, 1.5 * k * Math.sin(t * 1.3 + a.gait - 0.9));
    for (const s of [0, 1]) add(J.armL + s, 2, (s ? -1 : 1) * 0.12 * Math.sin(t * 0.9));
  }

  private overlay(a: Animal, t: number, dt: number, o: Pose): void {
    const on = a.act.over && a.v < 0.3 && a.air < 0 ? 1 : 0;
    a.over += (on - a.over) * Math.min(1, 8 * dt);
    const k = a.over;
    switch (a.act.over) {
      case 'wag': add(J.tail, 0, k * 0.5 * Math.sin(t * 11)), add(J.tip, 0, k * 0.4 * Math.sin(t * 11 - 0.8)), add(J.rump, 0, k * 0.06 * Math.sin(t * 11)); break;
      case 'shake': o[2]! += k * 0.16 * Math.sin(t * 29); add(J.head, 2, k * 0.3 * Math.sin(t * 29 - 0.9)), add(J.tail, 0, k * 0.5 * Math.sin(t * 29 - 1.6)); break;
      case 'wiggle': add(J.rump, 0, k * 0.16 * Math.sin(t * 13)), add(J.tail, 0, k * -0.2 * Math.sin(t * 13)), add(J.armL, 1, k * 0.12 * Math.sin(t * 8)), add(J.armR, 1, k * -0.12 * Math.sin(t * 8)); break;
      case 'kick': for (let i = 0; i < 4; i++) add(J.armL + i, 1, k * 0.4 * Math.sin(t * 9 + i * 1.9)); o[2]! += k * 0.18 * Math.sin(t * 3.1); break;
      case 'around': add(J.head, 0, k * 2.3 * Math.sin(t * 1.2)); break;
    }
  }

  /** Flies the toy through its beat and puts it where it is. */
  private show(dt: number): void {
    const t = this.toy;
    const kind = this.scene?.toy;
    const beat = this.scene?.beats[this.beat];
    const first = this.den.kind === 'fox' || this.den.kind === 'owl' ? 2 : 0;
    const size = kind && beat && t.on && (beat.toy || kind === 'leaf' || kind === 'thing') && !(beat.toy?.gone && this.s > beat.s * 0.55) ? 1 : 0;
    const fish = this.den.kind === 'bear';
    t.size += (size - t.size) * Math.min(1, (kind === 'spout' ? 4 : 9) * dt);
    if (fish && beat?.toy) t.size = beat.toy.gone ? 0 : 1;
    if (kind && beat && t.on) {
      const u = Math.min(1, this.s / (beat.s * (beat.toy?.to === 'head' ? 0.7 : 1)));
      const k = beat.toy?.hop || !beat.toy ? u : smooth(u);
      if (beat.toy?.to === 'head') {
        const spout = kind === 'spout';
        this.rig.point(0, spout ? J.body : J.head, spout ? TOY.set(0, 0.5, 0.5) : this.den.kind === 'owl' ? TOY.set(0, 1.4, 0.05) : TOY.set(0, 0.84, 0.98));
        t.tx = TOY.x, t.ty = TOY.y, t.tz = TOY.z;
        if (spout) t.fx = t.tx, t.fy = t.ty, t.fz = t.tz;
      }
      if (beat.toy) {
        const [x, z] = [t.x, t.z];
        const float = kind === 'flutter' && u < 1 ? 0.12 * Math.sin(this.t * 5.3) : kind === 'leaf' ? 0.1 * Math.sin(this.t * 3) * (1 - u) : 0;
        t.x = t.fx + (t.tx - t.fx) * k + float * 1.6;
        t.z = t.fz + (t.tz - t.fz) * k + float;
        t.y = t.fy + (t.ty - t.fy) * k + 4 * u * (1 - u) * (beat.toy.hop ?? 0) + float;
        if (Math.hypot(t.x - x, t.z - z) > 1e-4) t.yaw = Math.atan2(t.x - x, t.z - z);
        // A fish goes in and out of the water with a splash.
        if (fish && beat.toy.hop && (this.s <= dt * 1.5 || (u >= 1 && this.s - dt < beat.s * 0.999 && this.s + dt >= beat.s))) this.world.puff(t.x, -0.2, t.z, 5, 0.25);
      }
    }
    if (kind === 'flutter') {
      const rest = beat?.toy?.to === 'head' && this.s > beat.s * 0.7 ? 0.25 : 1;
      const beatWing = 0.35 + 0.95 * Math.sin(this.t * (rest < 1 ? 3 : 15));
      for (const s of [0, 1]) this.rig.toy(s, t.x, t.y, t.z, t.yaw, 0, (s ? -1 : 1) * beatWing, t.size * 1.25);
    } else if (first) for (const s of [0, 1]) this.rig.toy(s, 0, 0, 0, 0, 0, 0, 0);
    if (kind === 'leaf') this.rig.toy(2, t.x, t.y, t.z, this.t * 1.1, beat?.toy?.to === 'head' ? 0.5 : 0.5 * Math.sin(this.t * 3.2), 0.4 * Math.sin(this.t * 2.6), t.size * 1.3);
    else if (this.den.kind === 'fox') this.rig.toy(2, 0, 0, 0, 0, 0, 0, 0);
    if (this.den.kind === 'bear' || this.den.kind === 'dragon' || this.water) {
      const u = beat ? this.s / beat.s : 0;
      this.rig.toy(0, t.x, t.y, t.z, t.yaw, fish ? 1.1 * (2 * u - 1) : 0, 0, (this.water ? 0.9 : fish ? 1.15 : 1 + 0.12 * Math.sin(this.t * 9)) * t.size);
    }
  }
}

/** Poses in which the head is free to look. */
const p4 = (p: string): boolean => p !== 'roll' && p !== 'dive' && p !== 'leap' && p !== 'bow';

