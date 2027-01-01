import { Group, type Object3D } from 'three';
import type { Lamp } from '../../world/night';
import type { Masthead } from '../boat-types';
import { crystal, glint } from './star-shapes';

/** The light of the star on a boat (linear), and how far it reaches (m). */
const SHINE = { light: [0.55, 1.05, 1.3], reach: 11 } as const;

/** A fallen star the child took along: for the rest of the visit it is the lamp at the top of their boat's mast. */
export class StarLamp {
  readonly group = new Group();
  private readonly star = crystal();
  private readonly shine = glint();
  private time = 0;

  constructor(on: boolean) {
    this.group.name = 'star-lamp';
    this.group.visible = on;
    this.star.scale.setScalar(0.32);
    this.group.add(this.star, this.shine);
  }

  /** The boat's own lamp `lamp` shines with the star's light from now on. */
  light(lamp: Lamp): void {
    this.group.visible = true;
    Object.assign(lamp, SHINE);
  }

  /** `night`: how dark it is (0..1). */
  step(dt: number, boat: Object3D, { x = 0, y, z }: Masthead, px: number, night: number): void {
    if (!this.group.visible) return;
    this.time += dt;
    boat.updateWorldMatrix(true, false);
    this.group.position.set(x, y + 0.42, z).applyMatrix4(boat.matrixWorld);
    this.star.rotation.set(0.25, this.time * 0.5, 0.2);
    const u = this.shine.material.uniforms;
    u['uPx']!.value = px;
    u['uShine']!.value = 0.35 + 0.65 * night;
    u['uWide']!.value = 2.4;
  }
}
