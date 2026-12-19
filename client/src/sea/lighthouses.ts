import { AdditiveBlending, BufferGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { paintPlace, WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { LIGHTHOUSE, lighthouseParts, mergeParts } from './creatures';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** A harbour light: which island it serves, where it stands, and its section. */
export interface Light {
  readonly island: number;
  readonly x: number;
  readonly z: number;
  readonly sectionId: number | null;
}

/** Beam length (m) and turn speed (rad/s). */
const BEAM = { length: 60, turn: 0.9 } as const;

/**
 * Lighthouses: one on each port's breakwater head. Finish the island's section and light it from the landing stage: the lamp turns
 * on and two beams sweep, drawn without fog so they show from anywhere at sea (the course seen from the water).
 */
export class Lighthouses implements SeaSystem {
  /** Hull clearance circles for the boat. */
  readonly solids: Circle[];
  /** Every tower in one mesh (solid to the camera and the kid). */
  readonly towers: Mesh;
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
    this.towers = new Mesh(towerGeometry(lights), env.kit.scenery);
    this.towers.castShadow = true;
    env.add(this.towers);
    this.lamps = new Herd(paintPlace(new SphereGeometry(0.5, 10, 8), 0xffe38a, 0, 0, 0, 0), env.kit.glow, lights.length);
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
    const old = this.towers.geometry;
    this.towers.geometry = towerGeometry(this.lights.filter((l) => !this.gone.has(l.island)));
    old.dispose();
  }

  update(ctx: SeaContext, dt: number): void {
    this.lights.forEach((l, i) => {
      if (this.gone.has(l.island)) {
        this.lamps.hide(i);
        this.beams.hide(i * 2);
        this.beams.hide(i * 2 + 1);
        return;
      }
      const y = WATER_Y - 0.4 + LIGHTHOUSE.lampY;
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
    this.towers.removeFromParent();
    this.towers.geometry.dispose();
    this.lamps.dispose();
    this.beams.dispose();
    this.beamMaterial.dispose();
  }
}

/** The towers of `lights` merged into one geometry. */
function towerGeometry(lights: readonly Light[]): BufferGeometry {
  if (!lights.length) return new BufferGeometry();
  return mergeParts(lights.flatMap((l) => lighthouseParts().map((g) => g.translate(l.x, WATER_Y - 0.4, l.z))));
}
