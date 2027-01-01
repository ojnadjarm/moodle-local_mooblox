import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';

/** The teal of the lighthouse's beam to the marked arch. */
const TEAL = 0x2fa39a;

/** The beam's cone: radius at the lamp and at the far end (m), and how bright its outer cone and core are at the lamp. */
const CONE = { near: 0.7, far: 7, core: 0.45, glow: 0.26, coreGlow: 0.42 } as const;

/** A unit cone along +z from the lamp (z = 0) to its far end (z = 1), alpha fading out along it (vertex alpha). */
function cone(near: number, far: number, colour: Color, alpha: number): CylinderGeometry {
  const g = new CylinderGeometry(far, near, 1, 14, 6, true);
  g.translate(0, 0.5, 0);
  g.rotateX(Math.PI / 2);
  const pos = g.getAttribute('position');
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) rgba.set([colour.r, colour.g, colour.b, alpha * (1 - pos.getZ(i)) ** 1.3], i * 4);
  g.setAttribute('color', new BufferAttribute(rgba, 4));
  return g;
}

/** How fast (1/s) a swinging beam closes on its aim. */
const SWING_RATE = 2.6;

/** A lighthouse's beam at the marked course's arch: a soft teal cone from the lantern, gone with the mark; it can swing round to it. */
export class MarkBeam {
  readonly group = new Group();
  private readonly mats: MeshBasicMaterial[] = [];
  private t = 0;
  private readonly goal = { yaw: 0, pitch: 0 };
  private readonly now = { yaw: 0, pitch: 0 };
  private swinging = false;

  constructor(private readonly lamp: { readonly x: number; readonly y: number; readonly z: number }) {
    this.group.name = 'mark-beam';
    this.group.visible = false;
    this.group.position.set(lamp.x, lamp.y, lamp.z);
    const glow = (): MeshBasicMaterial => {
      const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: AdditiveBlending });
      this.mats.push(m);
      return m;
    };
    const outer = new Mesh(cone(CONE.near, CONE.far, new Color(TEAL), CONE.glow), glow());
    const core = new Mesh(cone(CONE.near * 0.5, CONE.far * CONE.core, new Color(0xfff4d6), CONE.coreGlow), glow());
    for (const m of [outer, core]) m.renderOrder = 2;
    this.group.add(outer, core);
  }

  /** Aims the beam at (x, y, z), or puts it out with null. */
  aim(at: { readonly x: number; readonly y: number; readonly z: number } | null): void {
    this.group.visible = at !== null;
    if (!at) return;
    const dx = at.x - this.lamp.x;
    const dy = at.y - this.lamp.y;
    const dz = at.z - this.lamp.z;
    const length = Math.hypot(dx, dy, dz);
    this.goal.yaw = Math.atan2(dx, dz);
    this.goal.pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    if (!this.swinging) Object.assign(this.now, this.goal);
    this.group.rotation.set(this.now.pitch, this.now.yaw, 0, 'YXZ');
    this.group.scale.set(1, 1, length);
  }

  /** Swings the beam round to its aim from `by` radians to its left (a pick's reveal). */
  swing(by = 1.3): void {
    this.now.yaw = this.goal.yaw - by;
    this.now.pitch = this.goal.pitch;
    this.swinging = true;
  }

  /** Radians still to swing (probes). */
  get left(): number {
    return Math.abs(Math.atan2(Math.sin(this.goal.yaw - this.now.yaw), Math.cos(this.goal.yaw - this.now.yaw)));
  }

  /** A slow breathing glow; call once per frame. */
  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    if (this.swinging) {
      const d = Math.atan2(Math.sin(this.goal.yaw - this.now.yaw), Math.cos(this.goal.yaw - this.now.yaw));
      const k = 1 - Math.exp(-SWING_RATE * dt);
      this.now.yaw += d * k;
      this.now.pitch += (this.goal.pitch - this.now.pitch) * k;
      if (Math.abs(d) < 0.002) {
        this.swinging = false;
        Object.assign(this.now, this.goal);
      }
      this.group.rotation.set(this.now.pitch, this.now.yaw, 0, 'YXZ');
    }
    const k = 0.85 + 0.15 * Math.sin(this.t * 1.6);
    for (const m of this.mats) m.opacity = k;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    for (const m of this.mats) m.dispose();
  }
}
