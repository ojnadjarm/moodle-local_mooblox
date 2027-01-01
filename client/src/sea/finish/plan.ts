import { CatmullRomCurve3, Vector3 } from 'three';

/** An island as the show sees it. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

/** A clear circle in the haze. */
export interface Clear {
  x: number;
  z: number;
  r: number;
}

/** Where a show goes: from the finished island's hill to the dock of the island that opened (the same island when none did), and back to the child's own view. */
export interface Route {
  readonly from: Spot;
  readonly hill: { readonly x: number; readonly z: number };
  readonly to: Spot;
  /** The rim point of its port and the yaw it faces out to sea. */
  readonly dock: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly eye: Vector3;
  readonly look: Vector3;
  readonly clear: Clear;
  /** Width of the picture to its height: a narrow one is seen from further away. */
  readonly aspect: number;
  /** Reduced motion: the camera stays and the animal stands in the child's sky. */
  readonly still: boolean;
}

/** Seconds: until the animal leaps, its flight (and how far it goes in one), its dive, the colour's run, the calm after it, the way home, and until the sky is the day's again. */
const TIME = { leap: 2.8, flight: [3.4, 5.2], pace: 32, dive: 1.5, spread: 3.6, rest: 0.5, home: [2.8, 4], homePace: 42, sky: 2.2 } as const;
/** The same with the camera still: how long the animal stands in the sky. */
const STILL = { stand: 5, home: 0.6 } as const;
/** Heights (m) of the flight and of the loop over the child's own island. */
const HIGH = { over: 34, loop: 27, dive: 30 } as const;
/** The camera beside the flying animal (m): how far off, how far behind it at the leap and ahead of it at the dive, and never nearer than this before the dive. */
const BESIDE = { off: 46, behind: 22, ahead: 20, near: 50 } as const;
/** The animal's nose is in the dock this long before the rest of it: the colour starts there. */
const NOSE = 0.5;
/** How much nearer the camera comes while the colour runs. */
const PUSH = 0.12;
/** Before the colour starts its front lies out at sea. */
const BEFORE = -10;

const clamp = (v: number, [a, b]: readonly [number, number]): number => Math.min(b, Math.max(a, v));
/** 0 before `a`, 1 after `b`, soft at both ends. */
export function ease(t: number, a: number, b: number): number {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * k * (k * (k * 6 - 15) + 10);
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Yaw and pitch from `a` to `b`. */
const aim = (a: Vector3, b: Vector3): [number, number] => [Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))];

/** One show laid out in time: where its animal, its light and the camera are at every second. Pure. */
export class FinishPlan {
  /** When the animal leaps, touches the dock and is gone into it, the colour is over, the camera turns home, the child has the controls back, and the sky is the day's again. */
  readonly at: { readonly leap: number; readonly touch: number; readonly land: number; readonly spread: number; readonly home: number; readonly end: number; readonly over: number };
  /** Whether the animal stays over one island. */
  readonly own: boolean;
  /** How far the colour runs (m). */
  readonly reach: number;
  private readonly path: CatmullRomCurve3;
  private readonly fly: number;
  private readonly ahead = new Vector3();
  private readonly leapEye: Vector3;
  private readonly dockEye: Vector3;
  private readonly heart: Vector3;
  private readonly p = new Vector3();
  private readonly q = new Vector3();
  /** From hill to dock, and square to it on the camera's side. */
  private readonly along: Vector3;
  private readonly beside: Vector3;
  private readonly wide: number;
  /** Where the camera looks at the leap and as it turns home. */
  private readonly first: [number, number];
  private readonly last: [number, number];

  constructor(readonly route: Route) {
    const { from, hill, to, dock, eye, aspect, still } = route;
    this.own = from.x === to.x && from.z === to.z;
    this.reach = to.radius * 2 + 10;
    const [ox, oz] = [Math.sin(dock.yaw), Math.cos(dock.yaw)];
    const far = Math.hypot(dock.x - hill.x, dock.z - hill.z);
    this.fly = (this.own ? TIME.flight[1] : clamp(far / TIME.pace, TIME.flight)) + TIME.dive;
    const way = this.own ? this.loop() : this.crossing();
    this.path = new CatmullRomCurve3(way, false, 'centripetal');
    this.path.arcLengthDivisions = 120;
    // Narrow pictures step back until the island fits across.
    const wide = Math.min(1.7, Math.max(1, 1.15 / aspect));
    this.wide = wide;
    // Off to the side the animal does not come from, so that its dive crosses the picture.
    const last = way[way.length - 2]!;
    const side = Math.sign((last.x - dock.x) * oz - (last.z - dock.z) * ox) || 1;
    const out = 32 * wide;
    // A dock that faces where the animal comes from is seen from further aside, out of its way.
    const [fx, fz] = [last.x - dock.x, last.z - dock.z];
    const aside = 13 + 22 * Math.max(0, (fx * ox + fz * oz) / (Math.hypot(fx, fz) || 1));
    this.dockEye = new Vector3(dock.x + ox * out - oz * side * aside, 13 + 7 * (wide - 1) + to.radius * 0.18, dock.z + oz * out + ox * side * aside);
    this.heart = new Vector3(dock.x + (to.x - dock.x) * 0.55, 5, dock.z + (to.z - dock.z) * 0.55);
    this.along = new Vector3(dock.x - hill.x, 0, dock.z - hill.z).normalize();
    this.beside = new Vector3(-this.along.z, 0, this.along.x);
    if (this.beside.x * (this.dockEye.x - dock.x) + this.beside.z * (this.dockEye.z - dock.z) < 0) this.beside.negate();
    // Before the leap on the child's side of the hill, as far as that is the side it flies past.
    const away = new Vector3(eye.x - hill.x, 0, eye.z - hill.z).normalize().multiplyScalar(0.6).add(this.beside).normalize();
    this.leapEye = new Vector3(hill.x, 15 * wide, hill.z).addScaledVector(away, 44 * wide);
    const leap = TIME.leap;
    const land = still ? leap + 1.6 : leap + this.fly;
    const spread = land + TIME.spread;
    const home = still ? leap + STILL.stand : spread + TIME.rest;
    const end = home + (still ? STILL.home : clamp(this.dockEye.distanceTo(eye) / TIME.homePace, TIME.home));
    this.at = { leap, touch: still ? land : land - NOSE, land, spread, home, end, over: end + TIME.sky };
    this.first = aim(this.leapEye, new Vector3(hill.x, 7, hill.z));
    this.last = aim(this.p.copy(this.dockEye).lerp(this.heart, PUSH), this.heart);
  }

  /** From hill to dock over the sea. */
  private crossing(): Vector3[] {
    const { hill, dock } = this.route;
    const way = (k: number, y: number): Vector3 => new Vector3(hill.x + (dock.x - hill.x) * k, y, hill.z + (dock.z - hill.z) * k);
    const [ox, oz] = [Math.sin(dock.yaw), Math.cos(dock.yaw)];
    return [
      way(0, 1), way(0.14, 23), way(0.5, HIGH.over),
      new Vector3(dock.x + (hill.x - dock.x) * 0.14 + ox * 8, HIGH.dive, dock.z + (hill.z - dock.z) * 0.14 + oz * 8),
      new Vector3(dock.x + ox * 3, -5, dock.z + oz * 3),
    ];
  }

  /** From the hill once round the island, out over the sea, and in to its dock. */
  private loop(): Vector3[] {
    const { hill, to, dock } = this.route;
    const [ox, oz] = [Math.sin(dock.yaw), Math.cos(dock.yaw)];
    const a = Math.atan2(hill.x - to.x, hill.z - to.z);
    let turn = Math.atan2(Math.sin(dock.yaw - a), Math.cos(dock.yaw - a));
    // The longer way round.
    turn -= Math.sign(turn || 1) * 2 * Math.PI;
    const r = to.radius * 0.95;
    const round = [0.3, 0.52, 0.74].map((k) => new Vector3(to.x + Math.sin(a + turn * k) * r, HIGH.loop, to.z + Math.cos(a + turn * k) * r));
    const before = round[2]!;
    return [new Vector3(hill.x, 1, hill.z), ...round, new Vector3(dock.x + (before.x - dock.x) * 0.5 + ox * 10, HIGH.dive - 3, dock.z + (before.z - dock.z) * 0.5 + oz * 10), new Vector3(dock.x + ox * 3, -5, dock.z + oz * 3)];
  }

  /** Which way the camera looks as the animal dives (a yaw). */
  get facing(): number {
    const { route, heart, dockEye } = this;
    return route.still ? Math.atan2(route.look.x - route.eye.x, route.look.z - route.eye.z) : Math.atan2(heart.x - dockEye.x, heart.z - dockEye.z);
  }

  /** Where the animal is `s` seconds after its leap: it gathers way out of the hill and falls faster than it flew. */
  place(s: number, out: Vector3): Vector3 {
    const k = Math.min(1, Math.max(0, s / this.fly));
    return this.path.getPointAt(Math.pow(k, 1.22), out);
  }

  /** The way it heads then. */
  heading(s: number, out: Vector3): Vector3 {
    this.place(Math.min(s, this.fly - 0.06) + 0.05, out);
    return out.sub(this.place(Math.min(s, this.fly - 0.06) - 0.05, this.ahead)).normalize();
  }

  /** How bright the animal is: it lights up out of the hill and goes out into the dock. */
  light(t: number): number {
    const { leap, land, home } = this.at;
    if (this.route.still) return ease(t, leap - 0.4, leap + 1.4) * (1 - ease(t, home - 1.6, home));
    return ease(t, leap - 0.1, leap + 1) * (1 - ease(t, land - 0.35, land + 0.15));
  }

  /** How dark the sky is for the show (0..1). */
  dark(t: number): number {
    return ease(t, 0, this.at.leap) * (1 - ease(t, this.at.home + 0.3, this.at.over));
  }

  /** How much northern light hangs in it. */
  glow(t: number): number {
    return ease(t, this.at.leap - 1, this.at.leap + 1.8) * (1 - ease(t, this.at.home - 0.3, this.at.end + 0.4));
  }

  /** How far from the dock the colour has come (m). */
  front(t: number): number {
    const { touch, spread } = this.at;
    if (t < touch) return BEFORE;
    const k = Math.min(1, (t - touch) / (spread - touch));
    return this.reach * k * (1.35 - 0.35 * k);
  }

  /** When the colour comes to `d` metres from the dock. */
  reached(d: number): number {
    const k = Math.min(1, d / this.reach);
    return this.at.touch + (this.at.spread - this.at.touch) * ((1.35 - Math.sqrt(1.35 * 1.35 - 1.4 * k)) / 0.7);
  }

  /** How far the camera has left the child (0: not at all). */
  away(t: number): number {
    return this.route.still ? 0 : ease(t, 0.9, this.at.leap + 0.5) * (1 - ease(t, this.at.home, this.at.end));
  }

  /** Whose harbour stands clear of the haze while the camera is away, and how much of it: the child's own, then the one the dive goes to. */
  harbour(t: number): { readonly there: boolean; readonly k: number } {
    const { leap, land, home, end } = this.at;
    const there = t > leap && t < end - 1.2;
    if (!there) return { there, k: t <= leap ? 1 - ease(t, 0.9, leap) : ease(t, end - 1.2, end) };
    return { there, k: ease(t, land - 2.4, land - 0.5) * (1 - ease(t, home, end - 1.2)) };
  }

  /** The camera's own way: to the hill, beside the animal, to the sea before the dock, home. */
  camera(t: number, eye: Vector3, look: Vector3): void {
    const { route, at, own, p, q } = this;
    const { leap, land, home, end } = at;
    const [go, h] = [ease(t, 0.9, leap + 0.5), ease(t, home, end)];
    eye.copy(route.eye).lerp(this.leapEye, go);
    eye.y += 7 * Math.sin(Math.PI * go);
    this.place(t - leap, p);
    if (!own) {
      const k = ease(t, leap, land);
      q.copy(p).addScaledVector(this.beside, BESIDE.off * this.wide).addScaledVector(this.along, k * (BESIDE.ahead + BESIDE.behind) - BESIDE.behind);
      q.y = Math.max(10, p.y * 0.5);
      eye.lerp(q, ease(t, leap + 0.4, leap + (land - leap) * 0.5));
    }
    eye.lerp(this.dockEye, ease(t, leap + (land - leap) * (own ? 0.1 : 0.64), land - (own ? 1 : 0.2)));
    const near = BESIDE.near * this.wide * ease(t, leap, leap + 1.6) * (1 - ease(t, land - 2, land - 0.3));
    const off = Math.max(1, q.copy(eye).sub(p).length());
    eye.addScaledVector(q.setY(0), (1 + (near / off) ** 6) ** (1 / 6) - 1);
    eye.lerp(this.heart, PUSH * ease(t, land, home));
    eye.lerp(route.eye, h);
    eye.y += Math.min(22, this.dockEye.distanceTo(route.eye) * 0.14) * Math.sin(Math.PI * h);
    look.set(route.hill.x, 7, route.hill.z).lerp(p, ease(t, leap - 0.1, leap + 0.9));
    look.lerp(this.heart, ease(t, land - 1.3, land + 0.9));
    // To and from the child's own view it turns level, the short way round.
    const k = h > 0 ? 1 - h : ease(t, 0.9, leap);
    if (k >= 1) return;
    const [yaw, pitch] = h > 0 ? this.last : aim(eye, look);
    const ref = h > 0 ? this.last[0] : this.first[0];
    const [yaw0, pitch0] = aim(route.eye, route.look);
    const from = ref + wrap(yaw0 - ref);
    const y = from + (ref + wrap(yaw - ref) - from) * k;
    const up = pitch0 + (pitch - pitch0) * k + 0.1 * Math.sin(Math.PI * k);
    look.set(eye.x + Math.sin(y) * Math.cos(up) * 10, eye.y + Math.sin(up) * 10, eye.z + Math.cos(y) * Math.cos(up) * 10);
  }

  /** What of the sea lies clear of the haze. */
  clear(t: number, out: Clear): Clear {
    const { route, at, own, p } = this;
    const { leap, land, home, end } = at;
    Object.assign(out, route.clear);
    if (route.still) return out;
    const to = (x: number, z: number, r: number, k: number): void => {
      out.x += (x - out.x) * k;
      out.z += (z - out.z) * k;
      out.r += (r - out.r) * k;
    };
    to(route.from.x, route.from.z, route.from.radius + 12, ease(t, 0.9, leap));
    if (!own) {
      this.place(t - leap, p);
      to(p.x, p.z, route.from.radius + 12, ease(t, leap + 0.6, leap + (land - leap) * 0.5));
    }
    to(route.to.x, route.to.z, route.to.radius + 16, ease(t, leap + (land - leap) * 0.3, land - 1.1));
    to(route.clear.x, route.clear.z, route.clear.r, ease(t, home, end));
    return out;
  }
}
