import { Vector3, type PerspectiveCamera } from 'three';
import type { Collider } from './collider';
import { damp, Feel, zoom } from './game-feel';

const DISTANCE = 10;
const HEIGHT = 3.8;
const LOOK_HEIGHT = 2.1;
const FOLLOW = 8;
const DRAG_SPEED = 0.008;
/** How fast (1/s) the camera swings behind a guided walk, and the seconds a mouse turn holds that off. */
const BEHIND_RATE = 2.5;
const BEHIND_HOLD = 1.5;
/** Metres over the look point it looks when all the way `up`. */
const LOOK_UP = 2.6;
/** How much steeper and further back (m) it goes as it rises. */
const RISE = { pitch: 0.17, back: 8 } as const;
/** How far (rad) inside the picture's edge `sight` comes. */
const SIGHT = 0.12;
/** Camera height per metre of distance, between looking up at landmarks and looking down on the map. */
const PITCH_MIN = 0.12;
const PITCH_MAX = 0.85;
const LOOK_AHEAD_RATE = 3;
/** Share of the half-width the look-ahead may shift the player off centre across the view. */
const FRAME = 0.5;
/** Views narrower than this (tan of the half-angle across) swing round behind a sideways run, the narrower the more (a portrait phone 0.74). */
const WIDE = 1;
/** Collision: samples along the sight line, the clearance kept from walls, how fast it eases back out, the closest it comes, the fan. */
const PROBES = 10;
const CLEARANCE = 0.3;
const EASE_OUT = 2.5;
/** How fast it glides in when a wall cuts the sight line: a dolly of a few frames, not a cut. */
const PULL_IN = 20;
/** The most a glide in moves in one frame, so a slow frame stays a glide, not a cut. */
const PULL_STEP = 1.6;
const NEAREST = 2.2;
const SIDE = 1.2;
/** A player mostly hidden this many seconds after a run or a turn brings the camera in; their half width, and their head and belly under the look point (m). */
const REST = 0.3;
const HALF = 0.35;
const BODY_AT = [0.2, 1.2] as const;
/** Radius of the camera itself, pushed out of anything it touches every frame. */
const BODY = 0.25;
/** Seconds between sight-line probes (10 a second is plenty for an eased camera); a blocked one checks one side line per frame after. */
const PROBE_EVERY = 0.1;
/** Seconds ahead along the run the sight line is probed from, so a pull-in glide starts before the wall cuts in. */
const LEAD = 0.15;

/** Third-person camera behind the player: a drag or the pointer's travel turns and tilts it, the wheel zooms, it looks ahead and stays out of walls. */
export class FollowCamera {
  yaw = 0;
  /** Whether it swings round behind the player's run (a guided walk). */
  behind = false;
  /** A spot it softly turns towards until that is in the picture; the player's own turn or run ends it. */
  sight: { readonly x: number; readonly z: number } | null = null;
  /** How far (0-1) it lowers itself to look up over the player at something tall; below zero how far it rises to look over something wide. */
  up = 0;
  /** The player's own turning speed, times the usual one. */
  speed = 1;
  private sinceTurn = Infinity;
  private sinceRun = Infinity;
  private distance = DISTANCE;
  private pitch = HEIGHT / DISTANCE;
  /** Distance after collision, eased: pulled in fast, let out slowly. */
  private reach = DISTANCE;
  private clear = DISTANCE;
  private sinceProbe = 0;
  /** Probe in progress: 0 = none, 1 / 2 = the centre line was blocked at `centre`, the +SIDE / -SIDE line is next. */
  private pending = 0;
  private centre = 0;
  private aheadX = 0;
  private aheadZ = 0;
  private dragging = false;
  /** Look-ahead along the view when the last probe started. */
  private probedAlong = 0;
  /** Where the run takes the look point in LEAD seconds, relative to it now. */
  private leadX = 0;
  private leadZ = 0;
  /** Look-ahead along the view this frame (the look point now, without the lead). */
  private alongNow = 0;
  private readonly goal = new Vector3();
  private readonly dir = { x: 0, z: 0 };
  private readonly look = new Vector3();
  private readonly probe = new Vector3();
  private readonly probeA = new Vector3();
  private readonly spot = new Vector3();

  /** Where the camera is. */
  get eye(): Vector3 {
    return this.camera.position;
  }

  constructor(
    private readonly camera: PerspectiveCamera,
    canvas: HTMLElement,
    private readonly collider: Collider | null = null,
  ) {
    let id: number | null = null;
    let lastX: number | null = null;
    let lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      // A held pointer turns the view by itself, and cannot be captured.
      if (id !== null || (e.pointerType === 'mouse' && document.pointerLockElement)) return;
      id = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      this.dragging = true;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (lastX !== null && e.pointerId === id) {
        this.yaw -= (e.clientX - lastX) * DRAG_SPEED * this.speed;
        this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + (e.clientY - lastY) * DRAG_SPEED * this.speed * 0.5));
        if (e.clientX !== lastX) this.sinceTurn = 0;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = null;
      lastX = null;
      this.dragging = false;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.distance = zoom(this.distance, e.deltaY);
      },
      { passive: false },
    );
  }

  /** Camera height per metre of distance (how far it looks down), kept inside its range. */
  get tilt(): number {
    return this.pitch;
  }

  set tilt(v: number) {
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, v));
  }

  /** Turns and tilts by the mouse's travel (px), as far as a drag does; the camera goes round at once instead of easing after. */
  turn(dx: number, dy: number): void {
    const a = -dx * DRAG_SPEED * this.speed;
    const was = this.pitch;
    this.yaw += a;
    this.tilt = was + dy * DRAG_SPEED * this.speed * 0.5;
    this.sinceTurn = 0;
    // A quick turn meets a wall sooner than the next probe would.
    this.sinceProbe += Math.abs(a);
    const cam = this.camera.position;
    const x = cam.x - this.look.x;
    const z = cam.z - this.look.z;
    const s = Math.sin(a);
    const c = Math.cos(a);
    cam.set(this.look.x + x * c + z * s, cam.y + (this.pitch - was) * this.reach, this.look.z + z * c - x * s);
  }

  /** Seconds since the player's own last turn. */
  get untouched(): number {
    return this.sinceTurn;
  }

  /** Moves towards the spot behind `target`, looking ahead along `velocity` (a narrow view also turns with it); `snap` jumps there at once. */
  follow(target: Vector3, dt: number, snap = false, velocity?: { readonly x: number; readonly z: number }): void {
    const [pitch, distance] = [this.pitch, this.distance];
    if (this.up > 0) this.pitch += (PITCH_MIN - pitch) * this.up;
    else if (this.up < 0) {
      this.pitch -= RISE.pitch * this.up;
      this.distance -= RISE.back * this.up;
    }
    this.move(target, dt, snap, velocity);
    this.pitch = pitch;
    this.distance = distance;
  }

  private move(target: Vector3, dt: number, snap: boolean, velocity?: { readonly x: number; readonly z: number }): void {
    const k = snap ? 1 : 1 - Math.exp(-LOOK_AHEAD_RATE * dt);
    this.aheadX += ((velocity ? velocity.x * Feel.lookAhead : 0) - this.aheadX) * k;
    this.aheadZ += ((velocity ? velocity.z * Feel.lookAhead : 0) - this.aheadZ) * k;
    const wide = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    const swing = 1 - wide / WIDE;
    this.sinceTurn += dt;
    this.sinceRun = velocity && velocity.x * velocity.x + velocity.z * velocity.z > 0.01 ? 0 : this.sinceRun + dt;
    if (this.behind && velocity && !snap && !this.dragging && this.sinceTurn > BEHIND_HOLD && velocity.x * velocity.x + velocity.z * velocity.z > 1) {
      const want = Math.atan2(-velocity.x, -velocity.z);
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-BEHIND_RATE * dt));
    } else if (velocity && !snap && !this.dragging && swing > 0) {
      // A leash on a narrow view: it turns by part of the angle a sideways run sweeps round it.
      this.yaw -= (swing * (velocity.x * Math.cos(this.yaw) - velocity.z * Math.sin(this.yaw)) * dt) / this.distance;
    }
    this.turnToSight(target, dt, wide, velocity);
    // Across the view the look-ahead stays inside the frame (narrow screens, a pulled-in camera).
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const across = this.aheadX * rx + this.aheadZ * rz;
    const half = FRAME * wide;
    // Soft cap: nearly unchanged well inside it; recapped below once the reach is known.
    const was = across / (half * this.reach);
    const kept = across / Math.sqrt(Math.sqrt(1 + was * was * was * was)) - across;
    // A camera pulled in closer than the default looks ahead (and lags) in proportion, so it never ends up beside or past the player.
    const near = Math.min(1, this.reach / DISTANCE);
    const ahead = this.aheadX * rz - this.aheadZ * rx;
    const along = ahead * near;
    const trim = ahead - along;
    this.look.set(target.x + this.aheadX + rx * kept - rz * trim, target.y + LOOK_HEIGHT, target.z + this.aheadZ + rz * kept + rx * trim);
    this.sinceProbe += dt;
    this.alongNow = along;
    const probing = snap || this.pending > 0 || this.sinceProbe >= PROBE_EVERY;
    if (snap) {
      this.pending = 0;
      this.sinceProbe = 0;
      this.leadX = 0;
      this.leadZ = 0;
      this.probedAlong = along;
      this.clear = this.clearDistance(this.distance);
    } else if (this.pending > 0) {
      this.probeSide();
    } else if (this.sinceProbe >= PROBE_EVERY) {
      this.sinceProbe = 0;
      this.leadX = velocity ? velocity.x * LEAD : 0;
      this.leadZ = velocity ? velocity.z * LEAD : 0;
      this.probedAlong = along + this.leadX * rz - this.leadZ * rx;
      this.probeCentre();
    }
    if (probing && this.pending === 0) this.clear = this.uncovered(this.clear);
    // A blocked probe holds the wall where it found it: a look point moved since then moves the clear reach with it.
    // The floor counts from the player, who stands the look-ahead behind the look point.
    const clear = this.clear < this.distance ? Math.max(NEAREST + Math.max(0, along), this.clear + along - this.probedAlong) : this.clear;
    this.reach = snap ? clear : Math.max(this.reach - PULL_STEP, damp(this.reach, clear, clear < this.reach ? PULL_IN : EASE_OUT, dt));
    const d = this.reach;
    const now = across / (half * d);
    const pulled = across / Math.sqrt(Math.sqrt(1 + now * now * now * now)) - across - kept;
    // The lead along the view is recapped with this frame's reach, so a pull-in never leaves the camera beside or past the player.
    const nearNow = Math.min(1, d / DISTANCE);
    const retrim = ahead - ahead * nearNow - trim;
    this.look.set(this.look.x + rx * pulled - rz * retrim, this.look.y, this.look.z + rz * pulled + rx * retrim);
    // On the probed sight line, so a pulled-in camera rises towards the look point instead of dropping below what was probed.
    const y = this.look.y + ((this.pitch * this.distance - LOOK_HEIGHT) * d) / this.distance;
    this.goal.set(this.look.x + Math.sin(this.yaw) * d, y, this.look.z + Math.cos(this.yaw) * d);
    const cam = this.camera.position.lerp(this.goal, snap ? 1 : 1 - Math.exp((-FOLLOW * dt) / nearNow));
    // The eased camera lags its goal; it never trails further out than the clear reach.
    // Math.hypot allocates its argument list; the sum of squares does not.
    const ox = cam.x - this.look.x;
    const oz = cam.z - this.look.z;
    const out = Math.sqrt(ox * ox + oz * oz);
    if (out > d) {
      const k = d / out;
      cam.set(this.look.x + (cam.x - this.look.x) * k, this.look.y + (cam.y - this.look.y) * k, this.look.z + (cam.z - this.look.z) * k);
    }
    if (this.collider) cam.add(this.collider.resolve(cam, cam, BODY));
    this.look.y += LOOK_UP * Math.abs(this.up);
    this.camera.lookAt(this.look);
  }

  /** One frame of the turn towards `sight`, only as far as it takes to see it. */
  private turnToSight(target: Vector3, dt: number, wide: number, velocity?: { readonly x: number; readonly z: number }): void {
    if (!this.sight) return;
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const x = this.sight.x - target.x - s * this.reach;
    const z = this.sight.z - target.z - c * this.reach;
    const off = Math.atan2(x * c - z * s, -x * s - z * c);
    const past = Math.abs(off) - Math.atan(wide) + SIGHT;
    if (past <= 0 || this.dragging || this.sinceTurn < BEHIND_HOLD || (velocity && Math.hypot(velocity.x, velocity.z) > 1)) this.sight = null;
    else this.yaw -= Math.sign(off) * (past + 0.05) * (1 - Math.exp(-BEHIND_RATE * dt));
  }

  /** First step of a spread-out probe: the centre line; a blocked one leaves the side lines to the next frames. */
  private probeCentre(): void {
    if (!this.collider) return;
    const d = this.distance;
    const centre = this.lineClear(d, 0);
    if (centre >= d) {
      this.release(0);
    } else if (centre >= (d * (PROBES - 1)) / PROBES || !this.spotFree(d)) {
      this.clear = Math.max(NEAREST, centre);
    } else {
      this.centre = centre;
      this.pending = 1;
    }
  }

  /** Next step of a spread-out probe: one side line; a clear one means a thin occluder (stay out), both blocked pull in. */
  private probeSide(): void {
    const d = this.distance;
    const side = this.pending === 1 ? SIDE : -SIDE;
    if (this.lineClear(d, side) >= d) {
      this.pending = 0;
      this.release(side);
    } else if (this.pending === 1) {
      this.pending = 2;
    } else {
      this.clear = Math.max(NEAREST, this.centre);
      this.pending = 0;
    }
  }

  /** The led line `side` metres over is clear: a pulled-in camera backs out only if that line from the look point now is clear too, else only as far as its centre line allows. */
  private release(side: number): void {
    const d = this.distance;
    if (this.clear >= d) return;
    const now = this.lineClear(d, side, false);
    if (now >= d) {
      this.clear = d;
      return;
    }
    this.clear = Math.max(NEAREST, side === 0 ? now : this.lineClear(d, 0, false));
    this.probedAlong = this.alongNow;
  }

  /**
   * How far back the camera can sit before a solid, all lines at once. A blocked sight line pulls it in unless the line SIDE metres to either
   * side is clear all the way (a lamp post or thin trunk the player stays visible past) and the camera spot is clear.
   */
  private clearDistance(distance: number): number {
    if (!this.collider) return distance;
    const centre = this.lineClear(distance, 0);
    if (centre >= distance) return distance;
    const thin = centre < (distance * (PROBES - 1)) / PROBES && this.spotFree(distance) && (this.lineClear(distance, SIDE) >= distance || this.lineClear(distance, -SIDE) >= distance);
    return thin ? distance : Math.max(NEAREST, centre);
  }

  /** How far back (at most `distance`) a resting player shows from: half of their head and belly, or the camera comes in before what hides them. */
  private uncovered(distance: number): number {
    if (!this.collider?.cast || this.sinceRun <= REST || this.sinceTurn <= REST) return distance;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const rise = ((this.pitch * this.distance - LOOK_HEIGHT) * distance) / this.distance;
    const spot = this.spot.set(this.look.x + s * distance, this.look.y + rise, this.look.z + c * distance);
    // What it touches there pushes it aside, maybe round the back.
    spot.add(this.collider.resolve(spot, spot, BODY));
    let hidden = 0;
    let first = 1;
    for (let k = 0; k < 6; k++) {
      const side = ((k % 3) - 1) * HALF;
      const from = this.probeA.set(this.look.x + c * side, this.look.y - BODY_AT[k < 3 ? 0 : 1], this.look.z - s * side);
      const dir = this.probe.subVectors(spot, from);
      const far = dir.length();
      const hit = this.collider.cast(from, dir.divideScalar(far), far);
      if (!hit) continue;
      hidden++;
      first = Math.min(first, hit.distance / far);
    }
    return hidden <= 3 ? distance : Math.max(NEAREST, first * distance - CLEARANCE);
  }

  /** Whether nothing solid stands where the camera would. */
  private spotFree(distance: number): boolean {
    const p = this.probe.set(this.look.x + this.leadX + Math.sin(this.yaw) * distance, this.look.y + this.pitch * distance - LOOK_HEIGHT, this.look.z + this.leadZ + Math.cos(this.yaw) * distance);
    return this.collider!.resolve(p, p, CLEARANCE).lengthSq() <= 1e-6;
  }

  /** How far out the line from the look point (led along the run) to the camera spot, shifted `side` metres sideways, is clear. */
  private lineClear(distance: number, side: number, led = true): number {
    const collider = this.collider!;
    const rise = this.pitch * distance - LOOK_HEIGHT;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const x = this.look.x + (led ? this.leadX : 0) + c * side;
    const z = this.look.z + (led ? this.leadZ : 0) - s * side;
    const a = this.probeA.set(x, this.look.y, z);
    const b = this.probe;
    for (let i = 1; i <= PROBES; i++) {
      const f = i / PROBES;
      b.set(x + s * distance * f, this.look.y + rise * f, z + c * distance * f);
      // A capsule that cuts straight through a face gets no push, so the end point is probed on its own too.
      if (collider.resolve(a, b, CLEARANCE).lengthSq() > 1e-6 || collider.resolve(b, b, CLEARANCE).lengthSq() > 1e-6) {
        return (distance * (i - 1)) / PROBES;
      }
      a.copy(b);
    }
    return distance;
  }

  /** Camera-relative (x, z) in world axes; the object is reused by the next call. */
  toWorld(x: number, z: number): { readonly x: number; readonly z: number } {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.dir.x = x * c - z * s;
    this.dir.z = -x * s - z * c;
    return this.dir;
  }
}
