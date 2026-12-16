import { BufferGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import { Herd, type SeaContext } from './sea-life';
import { aheadOf, type PhenomenonArt, type PhenomenonDeps } from './phenomenon';
import { freeAll, litCloud, opacity, puffRing, unlit } from './weather-art';
import type { PhenomenonSpot } from './weather-plan';

/** Funnel height (m, up to the cloud), drift (m/s), spin (rad/s); spray droplets; reach (m) and rest (s) of the spin. */
const HIGH = 44;
const DRIFT = 2;
const TWIST = 2.6;
const SPRAY = 30;
const REACH = 10;
const REST = 6;

/**
 * A twisting funnel: rings from the sea up to `HIGH`, flaring at the top, with an S-bend, painted in pale spiral bands with
 * see-through edges (vertex alpha) that read as turning when the mesh spins.
 */
export function funnelGeometry(): BufferGeometry {
  const rings = 16;
  const sides = 12;
  const pos: number[] = [];
  const col: number[] = [];
  const at = (k: number, j: number): [number, number, number, number] => {
    const u = k / rings;
    const y = u * HIGH;
    const r = 0.9 + 6 * Math.pow(u, 2.3);
    const bend = Math.sin(u * Math.PI) * 3;
    const a = (j / sides) * Math.PI * 2;
    return [Math.cos(a) * r + bend, y, Math.sin(a) * r, u];
  };
  for (let k = 0; k < rings; k++) {
    for (let j = 0; j < sides; j++) {
      const quad = [at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k, j), at(k + 1, j + 1), at(k + 1, j)];
      // Three helical bands climbing round the funnel.
      const band = (j + Math.floor(k * 0.6)) % 4 < 2;
      for (const [x, y, z, u] of quad) {
        pos.push(x, y, z);
        // Pale spray bands over a darker grey-blue core, darkening up into the cloud.
        const c = band ? [0.94 - u * 0.25, 0.97 - u * 0.24, 1 - u * 0.2] : [0.5 - u * 0.12, 0.58 - u * 0.12, 0.69 - u * 0.1];
        col.push(...c, 0.6 + 0.35 * Math.min(1, u * 1.6));
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

/**
 * A waterspout: a dark cloud with a pale twisting funnel down to a ring of foam and a spiral of spray, drifting across the way.
 * Sailing close spins the boat once round with a splash, harmless: the heading, controls and camera never change, and it
 * rests a few seconds before it can spin again. Calm: only the splash.
 */
export class Waterspout implements PhenomenonArt {
  readonly group = new Group();
  private readonly funnel = new Mesh(funnelGeometry(), unlit({ vertex: true }));
  private readonly cap = new Mesh(litCloud([...puffRing(10, HIGH + 4, 18, 9, 31, 0.55), [0, HIGH + 7, 0, 9, 1.4, 0.6, 1.3]], { base: HIGH - 1, top: HIGH + 14, low: 0x535c6e, high: 0xc4cbd8 }), unlit({ vertex: true }));
  private readonly foam = new Mesh(new RingGeometry(2.4, 8, 24, 1).rotateX(-Math.PI / 2), unlit({ colour: 0xffffff }));
  private readonly spray: Herd;
  private dir = 0;
  private calm = false;
  private rest = 0;
  private spun = false;

  constructor(private readonly deps: PhenomenonDeps) {
    this.spray = new Herd(new IcosahedronGeometry(0.4, 0), new MeshBasicMaterial({ color: 0xf2f8ff }), SPRAY);
    this.foam.position.y = 0.12;
    this.group.add(this.funnel, this.cap, this.foam, this.spray.mesh);
  }

  start(spot: PhenomenonSpot, _ctx: SeaContext, calm: boolean): void {
    this.calm = calm;
    this.dir = spot.yaw;
    this.group.position.set(spot.x, WATER_Y, spot.z);
    this.rest = 0;
    this.spun = false;
  }

  update(ctx: SeaContext, dt: number, fade: number, t: number): boolean {
    const g = this.group;
    g.position.x += Math.sin(this.dir) * DRIFT * dt;
    g.position.z += Math.cos(this.dir) * DRIFT * dt;
    this.funnel.rotation.y += TWIST * dt;
    this.funnel.rotation.z = Math.sin(t * 0.7) * 0.05;
    // It reaches down from the cloud as it fades in.
    this.funnel.scale.set(1, Math.max(0.01, fade), 1);
    this.funnel.position.y = HIGH * (1 - fade);
    opacity(this.funnel, fade);
    opacity(this.cap, 0.95 * Math.min(1, fade * 1.6));
    opacity(this.foam, 0.65 * fade);
    this.foam.rotation.y -= TWIST * 0.6 * dt;
    for (let i = 0; i < SPRAY; i++) {
      const h = (t * 4.5 + i * 0.83) % 8;
      const a = t * 3.2 + i * 2.4 + h * 0.5;
      const r = 2.2 + h * 0.55;
      const s = fade * (1 - h / 8) * 1.4;
      this.spray.set(i, Math.cos(a) * r, h, Math.sin(a) * r, a, 0, 0, s);
    }
    this.spray.commit();
    const b = ctx.boat;
    this.rest = Math.max(0, this.rest - dt);
    const near = Math.hypot(b.x - g.position.x, b.z - g.position.z);
    if (fade > 0.7 && this.rest === 0 && near < REACH && ctx.afloat) {
      this.rest = REST;
      const { env, hooks } = this.deps;
      env.splash(b.x, WATER_Y, b.z, 14, 0.9);
      env.play('warp', b);
      // One whirl per waterspout; after that only its spray.
      const whirl = !this.calm && !this.spun;
      if (whirl) {
        this.spun = true;
        hooks.spin(1.1);
        if (hooks.boat.hop === 0 && hooks.boat.vy === 0) hooks.boat.vy = 4;
      }
      env.events.emit({ kind: 'toast', text: whirl ? 'Whoosh! The waterspout spun you round!' : 'Splash! Spray from the waterspout!' });
    }
    return aheadOf(b, g.position.x, g.position.z) > -70;
  }

  dispose(): void {
    freeAll(this.group);
  }
}
