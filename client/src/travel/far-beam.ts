import { AdditiveBlending, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { WATER_Y } from '../world/dressing';

/** The far lighthouse: how far past the arch it stands (m), its lamp's height, the beams' length and spread, turn speed (rad/s), fade-in (s). */
export const FAR_BEAM = { past: 140, lamp: 16, length: 110, spread: 7, turn: 0.75, fade: 2.2 } as const;

/** Where the destination's lighthouse shines from: `past` m beyond the arch, on the far side from the harbour it faces. */
export function farBeamSpot(arch: { readonly x: number; readonly z: number; readonly yaw: number }): { x: number; z: number } {
  return { x: arch.x - Math.sin(arch.yaw) * FAR_BEAM.past, z: arch.z - Math.cos(arch.yaw) * FAR_BEAM.past };
}

/**
 * The destination's lighthouse seen first, through the sea haze, once the course is ready (plan L11): a warm lamp and two beams
 * sweeping over the horizon past the arch, drawn without fog; no tower, nothing on the arch.
 */
export class FarBeam {
  readonly group = new Group();
  private readonly beams: Mesh[] = [];
  private readonly mats: MeshBasicMaterial[] = [];
  private t = 0;
  private shown = 0;
  private on = false;

  constructor() {
    this.group.name = 'far-beam';
    this.group.visible = false;
    const glow = (opacity: number): MeshBasicMaterial => {
      const m = new MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: AdditiveBlending });
      m.userData['full'] = opacity;
      this.mats.push(m);
      return m;
    };
    const lamp = new Mesh(new SphereGeometry(1.6, 10, 8), glow(0.95));
    lamp.position.y = FAR_BEAM.lamp;
    const beam = new CylinderGeometry(FAR_BEAM.spread, 0.6, FAR_BEAM.length, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, FAR_BEAM.length / 2);
    const material = glow(0.2);
    for (let k = 0; k < 2; k++) {
      const m = new Mesh(beam, material);
      m.position.y = FAR_BEAM.lamp;
      this.beams.push(m);
    }
    for (const m of [lamp, ...this.beams]) m.renderOrder = 2;
    this.group.add(lamp, ...this.beams);
  }

  /** Lights the lamp at (x, z), fading in; null puts it out. */
  show(at: { readonly x: number; readonly z: number } | null): void {
    this.on = at !== null;
    if (at) this.group.position.set(at.x, WATER_Y, at.z);
  }

  /** How lit it is (0..1) (probes). */
  get lit(): number {
    return this.shown;
  }

  /** One frame: fade and sweep. */
  update(dt: number): void {
    this.shown = Math.max(0, Math.min(1, this.shown + (this.on ? dt : -dt) / FAR_BEAM.fade));
    this.group.visible = this.shown > 0;
    if (!this.group.visible) return;
    this.t += dt;
    this.beams.forEach((b, k) => b.rotation.set(-0.06, this.t * FAR_BEAM.turn + k * Math.PI, 0, 'YXZ'));
    for (const m of this.mats) m.opacity = (m.userData['full'] as number) * this.shown;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => o instanceof Mesh && o.geometry.dispose());
    for (const m of this.mats) m.dispose();
  }
}
