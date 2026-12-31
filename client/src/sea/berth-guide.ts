import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_Y } from '../world/dressing';
import { PORT, portPoint, type Harbour } from './ports';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';

/** The berth's outline (m: half beam, half length) and the chevrons' spots on the slip axis (u, out to in), from the mouth to the pier heads. */
const BERTH = { half: 1.5, long: 3.2, bar: 0.22 } as const;
const chevrons = (h: Harbour): number[] => [h.reach - 1, (h.reach + PORT.tip) / 2, PORT.tip - 1];
const GLOW = 0xffe066;
/** Fade in/out (per s) and the chevrons' pulse running in (rad/s). */
const FADE = 3;
const PULSE = 4.2;

/**
 * The soft guide in while a dock is on offer: a glowing outline of the berth on the water and three chevrons pulsing in
 * along the slip. Fades in and out; one port at a time; drawn only while shown.
 */
export class BerthGuide implements SeaSystem {
  private readonly root = new Group();
  private readonly outline: Mesh;
  private readonly chevrons: Mesh[];
  private port: Harbour | null = null;
  private shown: Harbour | null = null;
  private level = 0;

  constructor(env: SeaEnv) {
    const material = (): MeshBasicMaterial => new MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.outline = new Mesh(outlineGeometry(), material());
    this.chevrons = [0, 1, 2].map(() => new Mesh(chevronGeometry(), material()));
    this.root.add(this.outline, ...this.chevrons);
    this.root.visible = false;
    this.root.renderOrder = 3;
    env.add(this.root);
  }

  /** The port whose berth to light, or null. */
  show(h: Harbour | null): void {
    this.port = h;
  }

  update(ctx: SeaContext, dt: number): void {
    const want = this.port;
    if (want && want !== this.shown && this.level <= 0.01) this.place(want);
    const target = want && want === this.shown ? 1 : 0;
    this.level = Math.max(0, Math.min(1, this.level + Math.sign(target - this.level) * FADE * dt));
    this.root.visible = this.level > 0;
    if (!this.root.visible) return;
    const breathe = 0.75 + 0.25 * Math.sin(ctx.time * 2.2);
    (this.outline.material as MeshBasicMaterial).opacity = 0.9 * this.level * breathe;
    this.chevrons.forEach((m, k) => {
      const wave = 0.5 + 0.5 * Math.sin(ctx.time * PULSE - k * 1.1);
      (m.material as MeshBasicMaterial).opacity = this.level * (0.35 + 0.6 * wave);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of [this.outline, ...this.chevrons]) {
      m.geometry.dispose();
      (m.material as MeshBasicMaterial).dispose();
    }
  }

  private place(h: Harbour): void {
    this.shown = h;
    this.outline.position.set(h.berth.x, WATER_Y + 0.05, h.berth.z);
    this.outline.rotation.set(0, h.berth.yaw, 0);
    chevrons(h).forEach((u, k) => {
      const p = portPoint(h, u, 0);
      this.chevrons[k]!.position.set(p.x, WATER_Y + 0.05, p.z);
      this.chevrons[k]!.rotation.set(0, h.berth.yaw, 0);
    });
  }
}

/** The berth outline, flat on the water, long along +z. */
function outlineGeometry(): BufferGeometry {
  const { half, long, bar } = BERTH;
  return mergeGeometries([
    new BoxGeometry(bar, 0.02, long * 2).translate(-half, 0, 0),
    new BoxGeometry(bar, 0.02, long * 2).translate(half, 0, 0),
    new BoxGeometry(half * 2 + bar, 0.02, bar).translate(0, 0, -long),
    // The bow end is a point, so the outline reads as a boat's place.
    new BoxGeometry(bar, 0.02, half * 1.5).rotateY(0.72).translate(-half * 0.5, 0, long + half * 0.42),
    new BoxGeometry(bar, 0.02, half * 1.5).rotateY(-0.72).translate(half * 0.5, 0, long + half * 0.42),
  ])!;
}

/** One chevron pointing along +z, flat on the water. */
function chevronGeometry(): BufferGeometry {
  return mergeGeometries([new BoxGeometry(0.42, 0.02, 2.1).rotateY(0.8).translate(-0.72, 0, 0), new BoxGeometry(0.42, 0.02, 2.1).rotateY(-0.8).translate(0.72, 0, 0)])!;
}
