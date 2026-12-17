import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, RingGeometry } from 'three';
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

const BEAM = { height: 70, r: 0.7, core: 0.28 } as const;
const GEM = { y: 4.6, size: 0.75, bob: 0.25, spin: 1.6 } as const;

/** The marker in the world: an orange light beam seen across the sea, a turning gem over the activity and a ring on the ground. */
export class NextBeam {
  readonly group = new Group();
  private readonly gem: Mesh;
  private readonly ring: Mesh;
  private t = 0;

  constructor() {
    this.group.name = 'next-marker';
    this.group.visible = false;
    const glow = new MeshBasicMaterial({ color: NEXT_ORANGE, transparent: true, opacity: 0.28, depthWrite: false, fog: false, side: DoubleSide });
    const core = new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    const beam = new Mesh(new CylinderGeometry(BEAM.r, BEAM.r, BEAM.height, 6, 1, true), glow);
    beam.position.y = BEAM.height / 2;
    const inner = new Mesh(new CylinderGeometry(BEAM.core, BEAM.core, BEAM.height, 6, 1, true), core);
    inner.position.y = BEAM.height / 2;
    this.gem = new Mesh(new OctahedronGeometry(GEM.size, 0), new MeshLambertMaterial({ color: NEXT_ORANGE, emissive: 0x7a3a00, flatShading: true }));
    this.gem.scale.y = 1.45;
    this.gem.position.y = GEM.y;
    this.ring = new Mesh(new RingGeometry(1.2, 1.7, 6), new MeshBasicMaterial({ color: NEXT_ORANGE, transparent: true, opacity: 0.8, depthWrite: false, side: DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    for (const m of [beam, inner, this.ring]) m.renderOrder = 2;
    this.group.add(beam, inner, this.gem, this.ring);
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
