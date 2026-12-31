import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { CompletionTracking, isDone, type WorldData } from '../domain/types';
import { ARCH } from '../sea/port-art';
import { ARM_HALF, landingOf, PORT, portPoint, type Harbour } from '../sea/ports';
import { ARM_POSTS, armSide } from '../sea/rainbow-landing';
import { DECK_Y } from '../world/dressing';
import { mergeParts } from '../sea/creatures';

/** Pennants per bunting line (two lines), lanterns per walk out (the pier, the rainbow's arm). */
export const PORT_DRESS = { pennants: 9, lanterns: 3 } as const;
/** The bunting's masts on the stage's sea corners. */
const MAST = { u: PORT.stageEnd - 0.45, v: PORT.stageHalf - 0.45, h: 4.6 } as const;
const COLOURS = [0xe5484d, 0xffc21a, 0x2fa39a, 0x1e88e5, 0xa463f2, 0xff8a3d];
/** Seconds between two pennants (then lanterns) coming up as the port grows. */
const POP_EVERY = 0.12;
const POP_S = 0.35;
/** How far a pennant turns off its rope (radians). */
const TWIST = 0.8;
const LIT = new Color(0xffd36a);
const UNLIT = new Color(0x4a4d58);

/** Tracked activities of the course the student has done, and how many are tracked. */
export function courseProgress(world: Pick<WorldData, 'sections'>): { done: number; total: number } {
  let total = 0;
  let done = 0;
  for (const s of world.sections) {
    for (const a of s.activities) {
      if (a.completion.tracking === CompletionTracking.None) continue;
      total++;
      if (isDone(a.completion)) done++;
    }
  }
  return { done, total };
}

/** The student's share of the course done (0 with nothing tracked). */
export function courseShare(world: Pick<WorldData, 'sections'>): number {
  const p = courseProgress(world);
  return p.total ? p.done / p.total : 0;
}

/** How dressed the port is at `share` done: pennants on its two lines and lanterns lit along its two walks. */
export function portDress(share: number): { pennants: number; lanterns: number } {
  const k = Math.max(0, Math.min(1, share));
  return { pennants: Math.round(k * PORT_DRESS.pennants * 2), lanterns: Math.round(k * PORT_DRESS.lanterns * 2) };
}

/** A bunting line on side `side` (-1 left, 1 right): from the gate's post out to its mast, sagging. */
function line(h: Harbour, side: number, t: number): Vector3 {
  const a = { u: ARCH.u, v: side * (ARCH.half + 0.2), y: DECK_Y + ARCH.beam - 0.2 };
  const b = { u: MAST.u, v: side * MAST.v, y: PORT.stageY + MAST.h - 0.1 };
  const u = a.u + (b.u - a.u) * t;
  const v = a.v + (b.v - a.v) * t;
  const p = portPoint(h, u, v);
  return new Vector3(p.x, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.7, p.z);
}

/** A pennant: a flat triangle hanging from its top edge (at y = 0), pointing down. */
function pennant(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.4, 0, 0, 0.4, 0, 0, 0, -1.0, 0]), 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The growing port (plan L11): bunting from the quay arch out to a mast on each corner of the stage, and lantern posts on the pier and the
 * rainbow's arm, with as many pennants and lit lanterns as the student has done of the course; `grow` brings them up one by one (an arrival).
 */
export class GrowingPort {
  readonly group = new Group();
  private readonly flags: InstancedMesh;
  private readonly lamps: InstancedMesh;
  private readonly spots: { at: Vector3; yaw: number }[] = [];
  private readonly lampAt: Vector3[] = [];
  private readonly owned: { dispose(): void }[] = [];
  private want = { pennants: 0, lanterns: 0 };
  private shown = 0;
  private lit = 0;
  private clock = 0;
  private readonly born: number[] = [];

  constructor(h: Harbour, share: number) {
    this.group.name = 'growing-port';
    const rope = new MeshLambertMaterial({ color: 0xd9c38f, flatShading: true });
    const wood = new MeshLambertMaterial({ color: 0x6b4a2e, flatShading: true });
    const ropeParts: BufferGeometry[] = [];
    const steps = 10;
    for (const side of [-1, 1]) {
      for (let k = 0; k < steps; k++) {
        const a = line(h, side, k / steps);
        const b = line(h, side, (k + 1) / steps);
        const len = a.distanceTo(b);
        const g = new CylinderGeometry(0.03, 0.03, len, 4);
        const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
        ropeParts.push(g);
      }
    }
    // Quay outward, the two lines in turn; each pennant twisted on its rope (as in a breeze) so it reads from the sea and the pier.
    for (let k = 0; k < PORT_DRESS.pennants; k++) {
      for (const side of [-1, 1]) {
        const t = (k + 0.7) / (PORT_DRESS.pennants + 0.4);
        const at = line(h, side, t);
        const next = line(h, side, Math.min(1, t + 0.02));
        const twist = (k + (side > 0 ? 1 : 0)) % 2 ? TWIST : -TWIST;
        this.spots.push({ at, yaw: Math.atan2(next.x - at.x, next.z - at.z) - Math.PI / 2 + twist });
      }
    }
    const posts: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const p = portPoint(h, MAST.u, side * MAST.v);
      posts.push(new CylinderGeometry(0.09, 0.13, MAST.h, 6).translate(p.x, PORT.stageY + MAST.h / 2, p.z));
    }
    const landing = landingOf(h);
    for (let k = 0; k < PORT_DRESS.lanterns; k++) {
      for (const side of [-1, 1]) {
        // On the arm the lanterns stand in line with its rope posts.
        const q = side < 0 && landing ? armSide(landing, ARM_POSTS[k]!, ARM_HALF - 0.02) : null;
        const p = portPoint(h, q ? q.z : PORT.stageEnd + 1.2 + k * 2.2, q ? q.x : side * (PORT.finger - PORT.fingerHalf + 0.2));
        posts.push(new CylinderGeometry(0.07, 0.09, 1.7, 5).translate(p.x, PORT.stageY + 0.85, p.z));
        posts.push(new BoxGeometry(0.5, 0.08, 0.5).translate(p.x, PORT.stageY + 1.95, p.z));
        this.lampAt.push(new Vector3(p.x, PORT.stageY + 1.7, p.z));
      }
    }
    const ropeMesh = new Mesh(mergeParts(ropeParts), rope);
    const postMesh = new Mesh(mergeParts(posts), wood);
    const flagMat = new MeshLambertMaterial({ side: DoubleSide, flatShading: true });
    const flagGeo = pennant();
    this.flags = new InstancedMesh(flagGeo, flagMat, this.spots.length);
    this.flags.name = 'port-pennants';
    const lampMat = new MeshBasicMaterial();
    const lampGeo = new SphereGeometry(0.26, 8, 6);
    this.lamps = new InstancedMesh(lampGeo, lampMat, this.lampAt.length);
    this.lamps.name = 'port-lanterns';
    this.spots.forEach((_, i) => this.flags.setColorAt(i, new Color(COLOURS[i % COLOURS.length]!)));
    this.lampAt.forEach((p, i) => {
      this.lamps.setMatrixAt(i, new Matrix4().setPosition(p));
      this.lamps.setColorAt(i, UNLIT);
    });
    for (const m of [this.flags, this.lamps]) m.frustumCulled = false;
    this.group.add(ropeMesh, postMesh, this.flags, this.lamps);
    this.owned.push(rope, wood, ropeMesh.geometry, postMesh.geometry, flagMat, flagGeo, lampMat, lampGeo);
    for (const g of [...ropeParts, ...posts]) g.dispose();
    this.set(share);
    this.shown = this.want.pennants;
    this.lit = this.want.lanterns;
    this.paint();
  }

  /** The student's share done now; what it adds comes up one by one, like a growth. */
  set(share: number): void {
    this.want = portDress(share);
  }

  /** Brings the whole dress up again from bare, one by one (the arrival beat). */
  grow(): void {
    this.shown = 0;
    this.lit = 0;
    this.born.length = 0;
    this.clock = 0;
    this.paint();
  }

  /** What stands now and what is wanted (probes). */
  get probe(): { pennants: number; lanterns: number; want: { pennants: number; lanterns: number } } {
    return { pennants: this.shown, lanterns: this.lit, want: { ...this.want } };
  }

  /** One frame: the next pennant or lantern comes up while the dress is short of what is wanted; new pennants pop. */
  update(dt: number): boolean {
    this.clock += dt;
    let changed = false;
    if (this.clock >= POP_EVERY && (this.shown !== this.want.pennants || this.lit !== this.want.lanterns)) {
      this.clock = 0;
      if (this.shown < this.want.pennants) this.born[this.shown++] = 0;
      else if (this.shown > this.want.pennants) this.shown = this.want.pennants;
      else if (this.lit < this.want.lanterns) this.lit++;
      else this.lit = this.want.lanterns;
      changed = true;
    }
    for (let i = 0; i < this.shown; i++) {
      if ((this.born[i] ?? POP_S) < POP_S) {
        this.born[i] = this.born[i]! + dt;
        changed = true;
      }
    }
    if (changed) this.paint();
    return changed;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.flags.dispose();
    this.lamps.dispose();
    for (const o of this.owned) o.dispose();
  }

  private paint(): void {
    const m = new Matrix4();
    const q = new Quaternion();
    const s = new Vector3();
    const up = new Vector3(0, 1, 0);
    this.spots.forEach((p, i) => {
      const b = this.born[i] ?? POP_S;
      const k = i < this.shown ? popScale(Math.min(1, b / POP_S)) : 0;
      q.setFromAxisAngle(up, p.yaw);
      m.compose(p.at, q, s.setScalar(Math.max(1e-4, k)));
      this.flags.setMatrixAt(i, m);
    });
    this.flags.instanceMatrix.needsUpdate = true;
    this.lampAt.forEach((_, i) => this.lamps.setColorAt(i, i < this.lit ? LIT : UNLIT));
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }
}

/** A pop: overshoots a little and settles. */
function popScale(k: number): number {
  return k >= 1 ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
}
