import { BufferAttribute, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, RingGeometry } from 'three';
import { ENTER_RADIUS } from '../interaction/proximity';

/** The guide's orange, shared by the beam, the keeper's Next row and the book's Next mark. */
export const NEXT_ORANGE = 0xff8a00;
/** Metres from the activity's spot that count as arrived: where its open prompt shows. */
export const ARRIVE = ENTER_RADIUS;

/** The keeper's Next marker: one activity at a time, only while the course has a guide, gone once the kid gets there. Pure. */
export class NextMarker {
  private id: number | null = null;

  /** The marked activity, or null. */
  get activity(): number | null {
    return this.id;
  }

  /** Marks activity `id`, replacing any earlier mark; nothing without a guide. */
  set(id: number, guide: unknown): boolean {
    if (!guide) return false;
    this.id = id;
    return true;
  }

  clear(): void {
    this.id = null;
  }

  /** Clears the mark when the kid stands `metres` from activity `id` within ARRIVE, or opened it; true when it cleared. */
  reach(id: number, metres = 0): boolean {
    if (this.id === null || id !== this.id || metres > ARRIVE) return false;
    this.id = null;
    return true;
  }

  /** Drops the mark when the guide went away (the setting turned off). */
  sync(guide: unknown): void {
    if (!guide) this.id = null;
  }
}

const BEAM = { height: 80, r: 1.15, core: 0.5 } as const;
const GEM = { y: 5.4, size: 1.05, bob: 0.3, spin: 1.6 } as const;
/** Hex rings that climb the beam and fade, three at a time; metres per second and the height they fade out by. */
const RISE = { count: 3, speed: 5, top: 22 } as const;

/** An open hexagonal column whose colour fades from `alpha` at the foot to clear at the top (vertex alpha). */
function beamGeometry(r: number, height: number, colour: Color, alpha: number): CylinderGeometry {
  const g = new CylinderGeometry(r, r * 0.8, height, 6, 4, true);
  const pos = g.getAttribute('position');
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const up = pos.getY(i) / height + 0.5;
    rgba.set([colour.r, colour.g, colour.b, alpha * (1 - up) ** 1.4], i * 4);
  }
  g.setAttribute('color', new BufferAttribute(rgba, 4));
  g.translate(0, height / 2, 0);
  return g;
}

/** The marker in the world: an orange light beam seen across the sea, rings climbing it, a turning gem over the activity and a ring on the ground. */
export class NextBeam {
  readonly group = new Group();
  private readonly gem: Mesh;
  private readonly ring: Mesh;
  private readonly rising: Mesh[] = [];
  private t = 0;

  constructor() {
    this.group.name = 'next-marker';
    this.group.visible = false;
    const glow = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: DoubleSide });
    const beam = new Mesh(beamGeometry(BEAM.r, BEAM.height, new Color(NEXT_ORANGE), 0.55), glow);
    const inner = new Mesh(beamGeometry(BEAM.core, BEAM.height, new Color(0xffc04d), 0.9), glow.clone());
    this.gem = new Mesh(new OctahedronGeometry(GEM.size, 0), new MeshLambertMaterial({ color: NEXT_ORANGE, emissive: 0x8a3f00, flatShading: true }));
    this.gem.scale.y = 1.45;
    this.gem.position.y = GEM.y;
    this.ring = new Mesh(new RingGeometry(1.3, 1.9, 6), new MeshBasicMaterial({ color: NEXT_ORANGE, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    const hex = new RingGeometry(1.25, 1.6, 6);
    hex.rotateX(-Math.PI / 2);
    for (let k = 0; k < RISE.count; k++) {
      const m = new Mesh(hex, new MeshBasicMaterial({ color: 0xffb030, transparent: true, depthWrite: false, fog: false, side: DoubleSide }));
      this.rising.push(m);
    }
    for (const m of [beam, inner, this.ring, ...this.rising]) m.renderOrder = 2;
    this.group.add(beam, inner, this.gem, this.ring, ...this.rising);
  }

  /** Stands the marker at (x, y, z), or hides it with null. */
  place(at: { x: number; y: number; z: number } | null): void {
    this.group.visible = at !== null;
    if (at) this.group.position.set(at.x, at.y, at.z);
  }

  /** Turns and bobs the gem, pulses the ring; call once per frame. */
  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    this.gem.rotation.y += dt * GEM.spin;
    this.gem.position.y = GEM.y + Math.sin(this.t * 2.2) * GEM.bob;
    const s = 1 + 0.12 * Math.sin(this.t * 3);
    this.ring.scale.set(s, s, 1);
    this.rising.forEach((m, k) => {
      const y = (this.t * RISE.speed + (k * RISE.top) / RISE.count) % RISE.top;
      m.position.y = y;
      m.rotation.y = y * 0.2;
      (m.material as MeshBasicMaterial).opacity = 0.9 * Math.min(1, y / 2) * (1 - y / RISE.top);
    });
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as MeshBasicMaterial).dispose();
      }
    });
  }
}
