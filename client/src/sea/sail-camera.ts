import { Vector3 } from 'three';
import type { FollowCamera } from '../player/follow-camera';
import type { Boat } from './boat';
import type { BoatState } from './boat-motion';

/** Afloat the camera aims this far (m) behind the boat and above its waterline, further back at full sail, so the sail and sea show; a big boat asks for more. */
const EYE = { back: 4, up: 1.6, rush: 2.5 } as const;

/** The camera while the kid is in the boat. */
export class SailCamera {
  private readonly at = new Vector3();
  private rushing = 0;

  constructor(private readonly camera: FollowCamera, private readonly boat: BoatState, private readonly hull: Pick<Boat, 'group' | 'eye'>) {}

  /** Full sail eases the eye back, so the boat pulls away from the camera. */
  rush(on: boolean, dt: number): void {
    this.rushing += ((on ? 1 : 0) - this.rushing) * (1 - Math.exp(-2 * dt));
  }

  follow(dt: number): void {
    const { yaw, speed } = this.boat;
    this.camera.follow(this.eye(), dt, false, { x: Math.sin(yaw) * speed, z: Math.cos(yaw) * speed });
  }

  /** Straight to the boat, without easing. */
  cut(): void {
    this.camera.follow(this.eye(), 0, true);
  }

  private eye(): Vector3 {
    const { x, z, yaw } = this.boat;
    const from = this.hull.eye ?? EYE;
    const back = from.back + this.rushing * EYE.rush;
    return this.at.set(x - Math.sin(yaw) * back, this.hull.group.position.y + from.up, z - Math.cos(yaw) * back);
  }
}
