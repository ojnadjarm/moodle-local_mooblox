import { Box3, Matrix4, Vector3, type Material } from 'three';
import type { Collider } from '../../player/collider';
import { portPoint, WHARF, type Harbour } from '../../sea/ports';
import { toPort } from '../../sea/harbour';
import { climate } from '../../world/climate';
import { ease, Watch } from '../../world/trades/people';
import { WIND } from '../../world/wind';
import { groundY } from '../hub-island-plan';
import { wharfY } from '../hub-wharf';
import { blend, held, pouring, stroke, STRIDE, walkPose, workPose, type Held } from './acting';
import { FolkRig, P, POSE, type Pose } from './figure';
import { FOLK, GARDENER, KEEPER, LAMPLIGHTER, FISHER, REACHES, TRADES, type Trade } from './folk';
import { Round, SIT, type Body, type Thing } from './rounds';

/** The Lobby's people: a few who work there, each on a round of their own; what the hour and the sky ask of them is in `rounds.ts`, how they move in `acting.ts`. */

/** What they need of the world about them. */
export interface Town {
  /** The floor's height under a spot, from `y` down, or null where none is built yet. */
  floor(x: number, y: number, z: number): number | null;
  /** What stands there. */
  readonly things: readonly { readonly x: number; readonly z: number; readonly r: number }[];
  puff(x: number, y: number, z: number, n: number, s: number): void;
  seen(x: number, y: number, z: number, r: number): boolean;
}

/** One pose into the next takes this long (s), a tool into the hand or away this long. */
const MIX = 0.55;
const GRAB = 0.3;
/** Farther from the eye than this (m) their shadow is too small to see. */
const SHADOW = 40;
/** Nobody comes nearer than this (m) to who stands there. */
const GIRTH = 0.45;
/** They are drawn this many frames deep under the sea (m) as the world opens: their buffers and their shadow's program are ready before they are met. */
const WARM = { frames: 3, deep: 300 } as const;

const [V, A, B] = [new Vector3(), new Vector3(), new Vector3()];
const [M, N] = [new Matrix4(), new Matrix4()];
const AIM: Pose = new Float32Array(POSE);

/** One of them: the round, the figure, and what is between the two. */
class Person {
  readonly round: Round;
  readonly rig: FolkRig;
  private readonly size: number;
  private readonly watch = new Watch();
  private readonly pose: Pose = new Float32Array(POSE);
  private readonly from: Pose = new Float32Array(POSE);
  private mix = 1;
  private doing = '';
  private readonly tools: Float32Array;
  private readonly hands: Uint8Array;
  private floor = { u: NaN, v: NaN, y: 0 };
  private spin = 0;
  private stroked = 0;
  x = 0;
  y = 0;
  z = 0;

  constructor(readonly trade: Trade, i: number, private readonly port: Harbour, private readonly town: Town, things: readonly Thing[], material: Material, shadow: boolean) {
    const folk = FOLK[trade]();
    this.size = folk.size;
    this.rig = new FolkRig(material, folk, shadow);
    this.round = new Round(trade, i / (TRADES.length - 1), things);
    this.tools = new Float32Array(folk.tools.length);
    this.hands = new Uint8Array(folk.tools.length);
    this.rig.mesh.userData = { person: this };
  }

  /** The ground under them, looked up again only once they have moved. */
  private ground(u: number, v: number, x: number, z: number): number {
    const f = this.floor;
    if (!(Math.abs(f.u - u) + Math.abs(f.v - v) < 0.04)) {
      const plan = Math.abs(v - WHARF.v) < 6 && u > WHARF.from ? wharfY(u) : groundY({ u, v });
      const y = this.town.floor(x, plan + 0.7, z);
      // A building not there yet is asked for again.
      f.u = y === null ? NaN : u, f.v = v;
      f.y = y !== null && Math.abs(y - plan) < 0.45 ? y : plan;
    }
    return f.y;
  }

  think(dt: number, others: readonly Body[], kid: { near: boolean; x: number; z: number }): void {
    const { rain, snow, lying, dark } = climate.now;
    const { round } = this;
    round.feel(dark, Math.max(rain, snow), lying, climate.season);
    const yaw = this.port.yaw + round.turn;
    if (round.busy || round.held) this.watch.step(kid, this.x, this.z, yaw, dt);
    else this.watch.look *= Math.exp(-dt * 4);
    round.step(dt, others, round.busy ? this.watch.look : 0);
    const p = portPoint(this.port, round.u, round.v);
    this.x = p.x, this.z = p.z;
  }

  settle(): void {
    const { rain, snow, lying, dark } = climate.now;
    this.round.feel(dark, Math.max(rain, snow), lying, climate.season);
    this.round.settle();
    this.mix = 1, this.doing = this.key;
    this.tools.fill(0);
    for (const [k, s, n] of this.held) this.tools[k] = n, this.hands[k] = s;
  }

  private get key(): string {
    const { round } = this;
    return round.busy && (!round.at.seat || round.sat > 0.35) ? round.at.act : 'walk';
  }

  private get held(): Held {
    return held(this.trade, this.round.at.act, this.key !== 'walk');
  }

  draw(t: number, dt: number): void {
    const { round, rig, pose, size } = this;
    const key = this.key;
    if (key !== this.doing) this.from.set(pose), (this.mix = 0), (this.doing = key);
    this.mix = Math.min(1, this.mix + dt / (round.at.seat ? SIT * 0.7 : MIX));
    const seat = round.at.seat?.[2] ?? 0;
    if (key === 'walk') walkPose(AIM, this.trade, round.at.act, round.walked / size, Math.min(1, round.speed / (STRIDE * 0.75)), t);
    else workPose(AIM, round.at.act, round.t, seat / size);
    // Somebody near: the eyes up from the work.
    const look = this.watch.look;
    AIM[P.yaw] = AIM[P.yaw]! * (1 - look) + (this.watch.yaw - AIM[P.twist]!) * look;
    AIM[P.nod] = AIM[P.nod]! * (1 - look) - 0.03 * look;
    if (this.mix < 1) blend(pose, this.from, AIM, ease(this.mix));
    else pose.set(AIM);
    // Who sits has the feet where they stood up to it, not on the seat.
    const [u, v] = round.sat ? round.stand : [round.u, round.v];
    const p = portPoint(this.port, u, v);
    this.y = this.ground(u, v, p.x, p.z);
    rig.put(this.x, this.y, this.z, this.port.yaw + round.turn, size);
    rig.take(pose);
    for (let k = 0; k < this.tools.length; k++) {
      const mine = this.held.find((h) => h[0] === k);
      if (mine) this.hands[k] = mine[1];
      const to = mine ? mine[2] : 0;
      this.tools[k]! += Math.max(-dt / GRAB, Math.min(dt / GRAB, to - this.tools[k]!));
      rig.hold(k, this.hands[k]!, pose, this.tools[k]!);
    }
    this.trim(t, dt, key);
  }

  /** What moves by itself: flames, wind cups, water, leaves, the line. */
  private trim(t: number, dt: number, key: string): void {
    const { rig, round, size } = this;
    if (this.trade === 'lamplighter') {
      const fire = key === 'light' ? 1 + Math.sin(t * 17) * 0.1 + Math.sin(t * 27) * 0.06 : 0;
      M.makeTranslation(0, REACHES.match + 0.05, 0).multiply(N.makeScale(fire, fire * 1.1, fire)).multiply(N.makeTranslation(0, -REACHES.match - 0.05, 0));
      rig.tool(LAMPLIGHTER.fire).copy(rig.tool(LAMPLIGHTER.match)).multiply(M);
    } else if (this.trade === 'keeper') {
      this.spin += dt * (1 + WIND.value.z * 6);
      rig.tool(KEEPER.cups).copy(rig.head).multiply(M.makeTranslation(0, 1.31, 0)).multiply(N.makeRotationY(this.spin));
    } else if (this.trade === 'gardener') {
      const pour = key === 'water' ? pouring(round.t) : 0;
      V.set(0, ...REACHES.rose).applyMatrix4(rig.tool(GARDENER.can));
      rig.tool(GARDENER.spray).makeScale(1, 1, 1).setPosition(V).scale(A.set(1, (V.y - 0.05) / 0.78 * (pour > 0.6 ? 1 : 0), pour > 0.6 ? 1 : 0).addScalar(1e-4));
      const sweep = key === 'sweep' && this.tools[GARDENER.broom]! > 0.9;
      const leafy = sweep && round.air.season === 'autumn' && !round.air.white;
      const s = stroke(round.t);
      V.set(0, REACHES.broom, 0).applyMatrix4(rig.tool(GARDENER.broom));
      rig.tool(GARDENER.leaves).makeRotationY(s * 0.3).setPosition(V.x + 0.28, 0.06, V.z + 0.04).scale(A.setScalar(leafy ? 1 : 0));
      // Snow flies off the end of a stroke.
      if (sweep && round.air.white && s > 0.55 && this.stroked <= 0.55 && round.t % 16 < 12) {
        V.multiplyScalar(size).applyAxisAngle(A.set(0, 1, 0), this.port.yaw + round.turn);
        this.town.puff(this.x + V.x, this.y + 0.12, this.z + V.z, 5, 0.5);
      }
      this.stroked = s;
    } else if (this.trade === 'fisher') {
      const out = key === 'fish' ? this.mix : 0;
      A.set(0, REACHES.rod, 0).applyMatrix4(rig.tool(FISHER.rod));
      B.set(0.1, (-3 - this.y) / size + 0.06 + Math.sin(t * 1.4) * 0.05 + (A.y - 2.6) * 0.15, 3.6 + Math.sin(t * 0.5) * 0.06);
      B.lerp(A, 1 - out);
      const d = Math.max(0.01, V.subVectors(A, B).length());
      V.multiplyScalar(1 / d);
      const line = rig.tool(FISHER.line);
      line.makeBasis(N3.set(1, 0, 0), V, M3.set(0, 0, 1)).setPosition(B).scale(V.set(1, d, 1).multiplyScalar(out > 0.01 ? 1 : 0));
      rig.tool(FISHER.float).makeRotationX(Math.sin(t * 1.1) * 0.16).setPosition(B).scale(V.setScalar(out > 0.01 ? 1 : 0));
    }
  }
}
const [N3, M3] = [new Vector3(), new Vector3()];

/** All of them, one draw each; they go about their work seen or not, and are posed only in view. */
export class Townsfolk implements Collider {
  readonly people: readonly Person[];
  /** The ground they keep to, for the world's collision. */
  readonly bounds: Box3;
  private readonly bodies: { u: number; v: number }[];
  private readonly kid = { u: 0, v: 0 };
  private readonly others: Body[][];
  private readonly push = new Vector3();
  private warm: number = WARM.frames;
  private t = 0;

  constructor(private readonly port: Harbour, private readonly town: Town, material: Material, private readonly shadow: boolean) {
    const things = town.things.map((o) => ({ ...toPort(port, o.x, o.z), r: o.r }));
    this.people = TRADES.map((trade, i) => new Person(trade, i, port, town, things, material, shadow));
    this.bodies = this.people.map((p) => p.round);
    this.others = this.people.map((p) => this.bodies.filter((b) => b !== p.round));
    for (const { rig } of this.people) rig.mesh.matrix.makeTranslation(0, -WARM.deep, 0);
    const [a, b] = [portPoint(port, -34, -34), portPoint(port, 30, 26)];
    this.bounds = new Box3().setFromPoints([new Vector3(a.x, -4, a.z), new Vector3(b.x, 6, b.z)]);
  }

  /** One frame: the eye, and `kid`, the child on foot (`near` false when there is none). */
  step(dt: number, eye: { readonly x: number; readonly z: number }, kid: { readonly near: boolean; readonly x: number; readonly z: number }): void {
    if (this.warm === WARM.frames) for (const p of this.people) p.settle();
    if (this.warm > 0) return void this.warm--;
    this.t += dt;
    Object.assign(this.kid, toPort(this.port, kid.x, kid.z));
    this.people.forEach((p, i) => {
      const others = this.others[i]!;
      const has = others[others.length - 1] === this.kid;
      if (kid.near && !has) others.push(this.kid);
      else if (!kid.near && has) others.pop();
      p.think(dt, others, kid);
      p.rig.mesh.visible = this.town.seen(p.x, 1.4, p.z, 2);
      if (!p.rig.mesh.visible) return;
      p.rig.mesh.castShadow = this.shadow && Math.hypot(eye.x - p.x, eye.z - p.z) < SHADOW;
      p.draw(this.t, dt);
    });
  }

  /** Nobody walks through them: off to the side, never up. */
  resolve(start: Vector3, end: Vector3, radius: number): Vector3 {
    const { push } = this;
    push.set(0, 0, 0);
    if (this.warm > 0) return push;
    for (const p of this.people) {
      const [dx, dz] = [start.x + push.x - p.x, start.z + push.z - p.z];
      const r = radius + GIRTH;
      const d = Math.hypot(dx, dz);
      if (d >= r || Math.min(start.y, end.y) - radius > p.y + 2.3 || Math.max(start.y, end.y) < p.y) continue;
      if (d < 1e-3) push.x += r;
      else (push.x += (dx / d) * (r - d)), (push.z += (dz / d) * (r - d));
    }
    return push;
  }

  dispose(): void {
    for (const p of this.people) p.rig.dispose();
  }
}
