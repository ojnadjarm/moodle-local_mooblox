import { Group, Mesh, MeshLambertMaterial } from 'three';
import type { SeaView } from '../boot/sea-rig';
import { Sail } from '../sea/boat-motion';
import type { Harbour } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import { ArchPortal } from './portal';
import { archGeometry, glass, GLASS_ORDER, glassTail } from './rainbow-arch-art';
import { archSpot, type ArchSpot } from './rainbow-arch-plan';

/** Seconds the portal shines after the crossing, when the arch starts to sink, and how long it takes to go under. */
const SHINE_S = 1.1;
const SINK_AT = 2.8;
const SINK_S = 1.2;
/** Where the boat comes out (m off the port mouth, out to sea), how far behind it the arch stands (the sail camera, ~12 m back, starts inside the swirl) and how lit its portal is. */
export const ARRIVE = { out: 30, behind: 1, glow: 0.6 } as const;
const GLOW = 0.55;

/** A rainbow arch standing on its own with its portal lit: the one the boat sails out of at the course's central port. */
export class PortalGate {
  readonly group = new Group();
  readonly portal = new ArchPortal();
  private readonly bands: Mesh;
  private readonly sheen = { value: 0 };
  private t = 0;
  private rise = 1;

  constructor(readonly spot: ArchSpot) {
    const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uSheen'] = this.sheen;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSheen;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${GLOW.toFixed(2)} + uSheen * (0.12 + diffuseColor.rgb);`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${glassTail('0.0')}`);
    };
    glass(material);
    this.bands = new Mesh(archGeometry(false), material);
    this.bands.name = 'portal-gate';
    this.bands.renderOrder = GLASS_ORDER;
    this.bands.position.set(spot.x, WATER_Y, spot.z);
    this.bands.rotation.y = spot.yaw;
    this.portal.set(spot, ARRIVE.glow);
    this.group.add(this.bands, this.portal.group);
    this.group.name = 'portal-gate';
  }

  /** What the arrival shows now (probes): seconds since the crossing, the portal's light, how far up the arch is. */
  get probe(): { t: number; glow: number; rise: number } {
    return { t: this.t, glow: this.portal.glow, rise: this.rise };
  }

  /** One frame: the portal shines while the boat sails out, dims, then the arch sinks into the sea. False once it is gone. */
  update(dt: number): boolean {
    this.t += dt;
    this.portal.update(dt, this.spot, this.t < SHINE_S ? ARRIVE.glow : 0);
    this.sheen.value = this.portal.glow * 0.6;
    this.rise = Math.min(1, Math.max(0, 1 - (this.t - SINK_AT) / SINK_S));
    const k = this.rise;
    const grow = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
    this.bands.scale.setScalar(Math.max(1e-4, grow));
    this.portal.group.scale.setScalar(Math.max(1e-4, grow));
    return this.rise > 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.portal.dispose();
    this.bands.geometry.dispose();
    (this.bands.material as MeshLambertMaterial).dispose();
  }
}

/** Puts the boat out at sea off `port`, sailing in at cruise, just out of a lit portal facing the port; returns that portal's arch. */
export function portalArrival(sea: Pick<SeaView, 'place'>, port: Harbour): PortalGate {
  const { x, z, yaw } = port.mouth;
  const out = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const boat = { x: x + out.x * ARRIVE.out, z: z + out.z * ARRIVE.out };
  const spot = archSpot({ course: 0, x: boat.x + out.x * ARRIVE.behind, z: boat.z + out.z * ARRIVE.behind }, port.mouth);
  sea.place(boat.x, boat.z, yaw + Math.PI, Sail.cruise);
  return new PortalGate(spot);
}
