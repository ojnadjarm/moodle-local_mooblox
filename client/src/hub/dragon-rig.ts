import { Bone, BufferAttribute, DetachedBindMode, Matrix4, MeshBasicMaterial, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Lamp } from '../world/night';
import { SKINNED_DEPTH } from '../world/depth-materials';
import type { Kid } from '../world/clockwork';
import { DOOR_SIZE, HALL, hallShell, inHall } from './dragon-tower';
import { eggHall, type Tally } from './dragon-egg';
import { about, bowAt, HATCH, Hatching } from './hatchling';
import { BONE, HEAD, JAW, LID_LINE, PIVOT, SKULL, TOWER_Z, towerDragon } from './tower-dragon';

/** Where the great dragon stands, and how many of the child's courses her egg shows as finished. */
export interface DragonSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly tally: Tally;
  /** The egg has hatched before the child's eyes. */
  readonly onHatch?: (() => void) | undefined;
}

/** The night's two lights of the tower: the fire in her jaws, and the hall's out of its door over the steps. */
export function dragonLamps(d: DragonSpot): Lamp[] {
  const at = (x: number, y: number, z: number, reach: number, light: Lamp['light']): Lamp =>
    ({ x: d.x + x * Math.cos(d.yaw) + z * Math.sin(d.yaw), y: d.y + y, z: d.z - x * Math.sin(d.yaw) + z * Math.cos(d.yaw), reach, light, first: 20 });
  return [at(HEAD.at[0] + 0.5, HEAD.at[1] - 2, HEAD.at[2] + 2.2, 14, [1.5, 0.52, 0.1]), at(0, 3, TOWER_Z + HALL.r + 1.6, 10.5, [1.05, 0.62, 0.24])];
}

/** Her middle over the lawn and her reach (m), wings and tail with it. */
const REACH = { up: 13, r: 27 } as const;
/** One breath (s), and how far (m) from her head a child draws her eyes. */
const BREATH = 6.5;
const SEES = 26;
/** How far her head turns to each side of rest, nods to a child close by and lifts off one right under it (rad), and how fast she follows (1/s). */
const TURN = { left: 0.16, right: 0.06, nod: 0.05, lift: -0.04, rate: 0.9 } as const;
/** How far she bows to her young one (rad). */
const BOW = 0.1;
/** Seconds from one blink to the next, and how long one takes. */
const BLINK = { every: 7.3, take: 0.42 } as const;
/** How much of the eye the lid covers at rest, and with a child close by. */
const LID_REST = 0.1;
const LID_NEAR = 0.3;
/** What stays of the hall's wall when it is down. */
const WALL_DOWN = 0.09;

const UNSKULL = SKULL.clone().invert();
const lidFrame = (s: number): Matrix4 => {
  const [a, u] = [new Vector3(...LID_LINE.along).normalize(), new Vector3(...LID_LINE.up)];
  a.x *= s, u.x *= s;
  const n = a.clone().cross(u).normalize();
  return new Matrix4().makeBasis(a, n.clone().cross(a), n).setPosition(s * LID_LINE.at[0], LID_LINE.at[1], LID_LINE.at[2]);
};
const LIDS = [-1, 1].map((s) => { const f = lidFrame(s); return { on: SKULL.clone().multiply(f), off: f.invert().multiply(UNSKULL) }; });
const [M, R] = [new Matrix4(), new Matrix4()];

/** A slow swing that is at rest most of the time: one sway of `take` s every `every` s. */
const sway = (t: number, every: number, take: number): number => { const k = (t % every) / take; return k < 1 ? Math.sin(k * 2 * Math.PI) * Math.sin(k * Math.PI) : 0; };
const ease = (k: number): number => k * k * (3 - 2 * k);

/** The great dragon as two draws on one skeleton: her body in the day's light, and what shines by itself: eyes, fire, and the hall with the egg. */
export class DragonRig {
  readonly body: SkinnedMesh;
  readonly lights: SkinnedMesh;
  private readonly bones = Object.keys(BONE).map(() => new Bone());
  private readonly glow: MeshBasicMaterial;
  private readonly eyes: number;
  private readonly young: Hatching | null;
  private open = false;
  /** How much of the hall's wall stands. */
  private wall = 1;
  private yaw = 0;
  private nod = 0;
  private gaze = 0;
  private lid: number = LID_REST;

  constructor(material: Material, at: DragonSpot, casts: boolean) {
    const { solid, lights } = towerDragon();
    this.young = at.tally.egg ? new Hatching(at.tally.egg === 'hatched') : null;
    this.glow = new MeshBasicMaterial({ vertexColors: true });
    this.eyes = lights.getAttribute('position').count;
    const skeleton = new Skeleton([...this.bones], this.bones.map(() => new Matrix4()));
    const rig = (g: BufferGeometry, m: Material, name: string): SkinnedMesh => {
      const mesh = new SkinnedMesh(g, m);
      mesh.name = name;
      mesh.bindMode = DetachedBindMode;
      mesh.bind(skeleton, new Matrix4());
      mesh.boundingSphere = new Sphere(new Vector3(0, REACH.up, 0), REACH.r);
      mesh.position.set(at.x, at.y, at.z);
      mesh.rotation.y = at.yaw;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      return mesh;
    };
    this.body = rig(mergeGeometries([solid, bound(hallShell().translate(0, 0, TOWER_Z), BONE.wall)])!, material, 'dragon');
    this.body.receiveShadow = true;
    this.body.castShadow = casts;
    this.body.customDepthMaterial = SKINNED_DEPTH;
    this.lights = rig(mergeGeometries([lights, eggHall(at.tally).translate(0, 0, TOWER_Z)])!, this.glow, 'dragon-lights');
  }

  /** Poses her at time `t` (s): she breathes, and follows a child before her with her eyes, and a little with her head. */
  step(t: number, dt: number, kid: Kid): void {
    const out = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / BREATH);
    const [dx, dz] = [kid.x - HEAD.at[0], kid.z - HEAD.at[2]];
    const seen = kid.near && dz > 0 && Math.hypot(dx, dz) < SEES;
    // Nobody there: she looks along the plaza, now to one side, now to the other, with long rests.
    const to = seen ? Math.atan2(dx, dz) - HEAD.yaw : [0, -0.35, 0, 0.2][Math.floor(t / 11) % 4]!;
    const near = seen ? Math.max(0, 1 - Math.hypot(dx, dz) / 14) : 0;
    const k = 1 - Math.exp(-TURN.rate * dt);
    this.yaw += (Math.min(TURN.right, Math.max(-TURN.left, to * 0.4)) - this.yaw) * k;
    const under = seen && Math.abs(dx) < 3.5 && dz < 9;
    this.nod += ((under ? TURN.lift : near * TURN.nod) - this.nod) * k;
    this.gaze += (Math.min(1, Math.max(-1, to * 1.6)) - this.gaze) * (1 - Math.exp(-3 * dt));
    this.lid += ((near > 0.15 ? LID_NEAR : LID_REST) - this.lid) * k;

    const b = this.bones;
    about(b[BONE.chest]!.matrixWorld, PIVOT.chest, 0, 0, 0, 1 + 0.035 * out);
    about(b[BONE.neck]!.matrixWorld, PIVOT.neck, this.yaw * 0.3, -0.012 * out, 0);
    const head = b[BONE.head]!.matrixWorld;
    const bow = this.young ? BOW * bowAt(this.young.h) : 0;
    about(M, HEAD.at, this.yaw * 0.7, this.nod + bow + 0.014 * out, this.yaw * -0.3);
    head.multiplyMatrices(b[BONE.neck]!.matrixWorld, M);
    // Her jaw and everything in her face turn in her skull's own frame.
    about(R, [0, JAW.y, JAW.z], 0, -0.05 * out, 0);
    b[BONE.jaw]!.matrixWorld.copy(head).multiply(SKULL).multiply(R).multiply(UNSKULL);
    const shut = Math.max(this.lid, blink(t));
    for (const i of [0, 1]) {
      const { on, off } = LIDS[i]!;
      b[BONE.lidL + i]!.matrixWorld.copy(head).multiply(on).multiply(R.makeScale(1, shut, 1)).multiply(off);
      R.makeTranslation(0.12 * this.gaze, 0, (i ? -0.16 : 0.16) * this.gaze);
      b[BONE.eyeL + i]!.matrixWorld.copy(head).multiply(SKULL).multiply(R).multiply(UNSKULL);
      const s = i ? 1 : -1;
      const arm = b[BONE.armL + i]!.matrixWorld;
      about(arm, [s * PIVOT.arm[0], PIVOT.arm[1], PIVOT.arm[2]], s * 0.02 * out, 0, s * 0.022 * out);
      about(M, [s * PIVOT.hand[0], PIVOT.hand[1], PIVOT.hand[2]], s * 0.05 * sway(t + i * 0.7, 13, 8), 0, s * 0.02 * out);
      b[BONE.handL + i]!.matrixWorld.multiplyMatrices(arm, M);
    }
    about(b[BONE.tail]!.matrixWorld, PIVOT.tail, 0.14 * sway(t, 19, 9), 0, 0.06 * sway(t + 1.2, 19, 9));
    this.wall += ((this.open ? WALL_DOWN : 1) - this.wall) * (1 - Math.exp(-9 * dt));
    b[BONE.wall]!.matrixWorld.makeScale(1, this.wall, 1);
    this.young?.step(t, dt, kid, blink(t * 1.3 + 3), b);
    this.glow.color.setScalar(0.96 + 0.1 * (1 - out));
  }

  /** Starts the hatching (once). */
  hatch(): void {
    this.young?.start();
  }

  /** Whether the egg is open. */
  get hatched(): boolean {
    return !!this.young && this.young.h > HATCH.seen;
  }

  /** Shows her to an eye at (`x`, `z`) in her frame, the hall with its egg not from behind her; its wall is down while it stands between the eye and a child inside. */
  show(on: boolean, x: number, z: number, kid: Kid): void {
    this.body.visible = this.lights.visible = on;
    const inside = kid.near && inHall(kid.x, kid.z - TOWER_Z);
    const k = (TOWER_Z + HALL.r - kid.z) / (z - kid.z);
    const door = z > TOWER_Z + HALL.r && Math.abs(kid.x + (x - kid.x) * k) < DOOR_SIZE.half - 0.9;
    this.open = inside && !door && !inHall(x, z - TOWER_Z);
    this.lights.geometry.setDrawRange(0, inside || z > 0 || Math.hypot(x, z - TOWER_Z) < HALL.r + 0.5 ? Infinity : this.eyes);
  }

  dispose(): void {
    for (const m of [this.body, this.lights]) m.removeFromParent(), m.geometry.dispose();
    this.glow.dispose();
    this.body.skeleton.dispose();
  }
}

/** How far the lids are down for a blink at time `t`: 0 up, 1 shut. */
function blink(t: number): number {
  const n = Math.floor(t / BLINK.every);
  const k = (t - n * BLINK.every - ((n * 0.37) % 1) * (BLINK.every - BLINK.take)) / BLINK.take;
  return k > 0 && k < 1 ? ease(1 - Math.abs(2 * k - 1)) : 0;
}

/** Binds all of `g` to bone `b`. */
function bound(g: BufferGeometry, b: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : b)), 4));
  g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  return g;
}
