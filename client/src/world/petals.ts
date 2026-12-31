import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Object3D, type Material } from 'three';
import { seededRandom } from './random';
import { gustAt, WIND } from './wind';

/** A tree that lets go of petals: its foot, its crown's reach and underside (m), the colours they fall in. */
export interface PetalTree {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly reach: number;
  readonly hang: number;
  readonly colours: readonly number[];
}

/** Metres a petal falls in a second, how far it slips from side to side, and how high it rests over the ground. */
const FALL = 0.52;
const SLIP = 0.55;
const REST = 0.03;
/** Seconds a petal lies on the ground, from and to, and takes to shrink away. */
const LIE = [14, 48] as const;
const FADE = 1.5;
/** Petals the tree has, per tier: most lie on the ground, a few are on their way down. */
export const petalCount = (low: boolean): number => (low ? 44 : 80);

interface Petal {
  x: number;
  y: number;
  z: number;
  turn: number;
  spin: number;
  phase: number;
  /** Seconds left on the ground; 0 while it falls. */
  lie: number;
}

/** Petals that come loose from a crown, slip and turn down the wind, and settle on the ground under it. */
export class Petals {
  readonly mesh: InstancedMesh;
  readonly list: Petal[];
  private readonly random = seededRandom(0x9e7a1);
  private readonly m = new Object3D();

  constructor(material: Material, geometry: BufferGeometry, private readonly tree: PetalTree, count: number) {
    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.name = 'petals';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const c = new Color();
    this.list = Array.from({ length: count }, (_, i) => {
      this.mesh.setColorAt(i, c.set(tree.colours[i % tree.colours.length]!));
      const p = this.loosen();
      // The tree has stood here a while: its petals lie where the wind took them.
      const down = (p.y - tree.y) / FALL;
      const w = WIND.value;
      return { ...p, x: p.x + w.x * w.z * down * 0.8, y: tree.y + REST, z: p.z + w.y * w.z * down * 0.8, lie: FADE + this.random() * LIE[1] };
    });
    this.list.forEach((p, i) => this.pose(p, i));
  }

  /** `t`: the clock the grass runs by. */
  update(t: number, dt: number): void {
    const { x: wx, y: wz, z: strength } = WIND.value;
    const gust = gustAt(this.tree.x, this.tree.z, t);
    const push = strength * 0.5 + gust * 1.9;
    this.list.forEach((p, i) => {
      if (p.lie > 0) {
        // A gust brings the next ones down.
        const before = p.lie;
        p.lie = Math.max(0, p.lie - dt * (0.6 + gust * 2.5));
        if (p.lie === 0) this.list[i] = this.loosen();
        else if (before > FADE) return;
      } else {
        p.phase += dt * 2.4;
        const slip = Math.cos(p.phase) * SLIP * dt * 2.4;
        p.x += wx * push * dt + Math.cos(p.turn) * slip;
        p.z += wz * push * dt + Math.sin(p.turn) * slip;
        p.y -= FALL * dt * (0.55 + 0.9 * Math.abs(Math.cos(p.phase)));
        p.turn += p.spin * dt;
        if (p.y <= this.tree.y + REST) {
          p.y = this.tree.y + REST;
          p.phase = 0;
          p.lie = LIE[0] + this.random() * (LIE[1] - LIE[0]);
        }
      }
      this.pose(this.list[i]!, i);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** A petal at the crown's hem. */
  private loosen(): Petal {
    const [a, d] = [this.random() * Math.PI * 2, this.tree.reach * Math.sqrt(0.12 + 0.88 * this.random())];
    return { x: this.tree.x + Math.cos(a) * d, y: this.tree.y + this.tree.hang * (0.9 + this.random() * 0.25), z: this.tree.z + Math.sin(a) * d, turn: this.random() * 6.28, spin: (this.random() - 0.5) * 2.4, phase: this.random() * 6.28, lie: 0 };
  }

  private pose(p: Petal, i: number): void {
    const { m } = this;
    const flying = p.lie === 0;
    m.position.set(p.x, p.y, p.z);
    m.rotation.set(flying ? Math.sin(p.phase * 0.7) * 0.6 : 0, -p.turn, flying ? Math.sin(p.phase) * 0.9 : 0);
    m.scale.setScalar(flying ? 1 : Math.min(1, p.lie / FADE));
    m.updateMatrix();
    this.mesh.setMatrixAt(i, m.matrix);
  }
}

/** One petal, seen from both sides: cupped along its middle, two halves with a notch at the tip. */
export function petalGeometry(): BufferGeometry {
  const [root, notch] = [[0, 0.02, -0.15], [0, 0.005, 0.11]] as const;
  const pos: number[] = [];
  const col: number[] = [];
  for (const s of [-1, 1]) {
    const [side, tip] = [[s * 0.11, 0.06, 0.02], [s * 0.062, 0.04, 0.17]] as const;
    for (const t of [[root, side, notch], [side, tip, notch]] as const) {
      for (const q of [t, [t[0], t[2], t[1]]]) for (const v of q) pos.push(...v!), col.push(...(v === root ? [1, 0.66, 0.76] : s > 0 ? [1, 1, 1] : [1, 0.88, 0.92]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  // Lit as if it lay flat, on both sides: a thin petal lets the light through.
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  return g;
}
