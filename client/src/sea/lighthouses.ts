import { AdditiveBlending, BufferGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { paintPlace } from '../world/dressing';
import type { Circle } from '../world/layout';
import { mergeParts } from './creatures';
import { LIGHTHOUSE, lighthouseParts } from './light-art';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** A harbour light: which island it serves, where it stands, and its section. */
export interface Light {
  readonly island: number;
  readonly x: number;
  /** The tower's foot. */
  readonly y: number;
  readonly z: number;
  readonly sectionId: number | null;
}

/** Beam length (m) and turn speed (rad/s). */
const BEAM = { length: 60, turn: 0.9 } as const;

/**
 * Lighthouses: one on each port's left tower or breakwater head. Finish the island's section and light it from the landing stage: the lamp turns
 * on and two beams sweep, drawn without fog so they show from anywhere at sea (the course seen from the water).
 */
export class Lighthouses implements SeaSystem {
  /** Hull clearance circles for the boat. */
  readonly solids: Circle[];
  /** One tower per light, all of one shape: only those in sight cost anything. */
  private readonly towers: Mesh[];
  private readonly lamps: Herd;
  private readonly beams: Herd;
  private readonly beamMaterial = new MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.16, depthWrite: false, fog: false, blending: AdditiveBlending });
  private readonly glow = new Map<number, number>();
  /** Islands whose lighthouse is gone with their section (T2807). */
  private readonly gone = new Set<number>();

  constructor(
    env: SeaEnv,
    readonly lights: readonly Light[],
    private readonly isLit: (l: Light) => boolean,
    private readonly isReady: (l: Light) => boolean,
  ) {
    const tower = lights.length ? mergeParts(lighthouseParts()) : new BufferGeometry();
    this.towers = lights.map((l) => {
      const m = new Mesh(tower, env.kit.scenery);
      m.position.set(l.x, l.y, l.z);
      m.castShadow = true;
      env.add(m);
      return m;
    });
    this.lamps = new Herd(paintPlace(new SphereGeometry(0.5, 10, 8), 0xffe38a, 0, 0, 0, 0), env.kit.glowInstanced, lights.length);
    env.add(this.lamps.mesh);
    this.beams = new Herd(new CylinderGeometry(3, 0.35, BEAM.length, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, BEAM.length / 2), this.beamMaterial, lights.length * 2);
    env.add(this.beams.mesh);
    this.solids = lights.map((l) => ({ x: l.x, z: l.z, radius: 2.6 }));
  }

  /** Starts the lighting moment for `l` (the lamp swells in over 1.5 s). */
  light(l: Light): void {
    this.glow.set(l.island, 0);
  }

  /** Takes island `island`'s lighthouse out of the sea (its section left the course). */
  drop(island: number): void {
    if (!this.lights.some((l) => l.island === island) || this.gone.has(island)) return;
    this.gone.add(island);
  }

  update(ctx: SeaContext, dt: number): void {
    this.lights.forEach((l, i) => {
      this.towers[i]!.visible = !this.gone.has(l.island) && ctx.sees(l.x, l.z);
      if (this.gone.has(l.island)) {
        this.lamps.hide(i);
        this.beams.hide(i * 2);
        this.beams.hide(i * 2 + 1);
        return;
      }
      const y = l.y + LIGHTHOUSE.lampY;
      let on = this.isLit(l) ? 1 : 0;
      const g = this.glow.get(l.island);
      if (g !== undefined) {
        const next = Math.min(1, g + dt / 1.5);
        this.glow.set(l.island, next);
        on = next;
      }
      const ready = !on && this.isReady(l);
      const pulse = ready ? 0.5 + Math.abs(Math.sin(ctx.time * 3)) * 0.4 : 0;
      if (on > 0 || ready) this.lamps.set(i, l.x, y, l.z, 0, 0, 0, Math.max(on, pulse));
      else this.lamps.hide(i);
      for (let k = 0; k < 2; k++) {
        if (on <= 0) this.beams.hide(i * 2 + k);
        else this.beams.set(i * 2 + k, l.x, y, l.z, ctx.time * BEAM.turn + k * Math.PI + i, -0.14, 0, on, on, on);
      }
    });
    this.lamps.commit();
    this.beams.commit();
  }

  dispose(): void {
    for (const m of this.towers) m.removeFromParent();
    this.towers[0]?.geometry.dispose();
    this.lamps.dispose();
    this.beams.dispose();
    this.beamMaterial.dispose();
  }
}
