import { Quaternion, Vector3, type Object3D } from 'three';
import { startPet, stepPet, type PetState } from './pet-steering';
import type { PetModel } from './pets';

/** What the pet needs from the player: the feet and the facing of the shown avatar. */
export interface PetLead {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly yaw: number;
}

const WALK = 0.6;
const RUN = 7.5;
/** Seconds of the hop onto a boat, and how high it goes (m). */
const HOP = { s: 0.45, up: 0.9 } as const;

/** Walks the worn pet after the player, beside and behind, or rides with them; at most one pet, nothing when none is worn. */
export class PetFollower {
  private model: PetModel | null = null;
  private state: PetState | null = null;
  /** The way onto its place in a boat: where it left the ground, and the share done. */
  private readonly hop = { from: new Vector3(), u: 0 };
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();

  constructor(
    private readonly lead: () => PetLead,
    private readonly place: (object: Object3D) => void,
    /** Its place in the boat while the player sails. */
    private readonly perch: () => Object3D | null = () => null,
  ) {}

  get pet(): PetModel | null {
    return this.model;
  }

  /** Swaps the pet (null removes it); the new one appears at its spot. */
  wear(model: PetModel | null, shadow = false): void {
    this.model?.dispose();
    this.model = model;
    this.state = null;
    if (!model) return;
    model.mesh.castShadow = shadow;
    this.place(model.root);
    this.step(0);
  }

  step(dt: number): void {
    const model = this.model;
    if (!model) return;
    const l = this.lead();
    const perch = this.perch();
    if (perch) {
      this.ride(model, perch, l, dt);
      return;
    }
    if (this.hop.u > 0) this.state = null;
    this.hop.u = 0;
    const leader = { x: l.position.x, z: l.position.z, yaw: l.yaw };
    this.state = this.state ? stepPet(this.state, leader, dt) : startPet(leader);
    const root = model.root;
    root.position.x = this.state.x;
    root.position.z = this.state.z;
    root.position.y = dt > 0 ? root.position.y + (l.position.y - root.position.y) * Math.min(1, dt * 10) : l.position.y;
    root.rotation.set(0, this.state.yaw, 0);
    const bearing = Math.atan2(l.position.x - this.state.x, l.position.z - this.state.z) - this.state.yaw;
    model.setMotion(this.state.speed, this.state.yaw, root.position.y, Math.atan2(Math.sin(bearing), Math.cos(bearing)));
    model.play(this.state.speed > RUN ? 'run' : this.state.speed > WALK ? 'walk' : 'idle');
    model.update(dt);
  }

  private ride(model: PetModel, perch: Object3D, l: PetLead, dt: number): void {
    const { hop, at } = this;
    const root = model.root;
    if (hop.u === 0) hop.from.copy(root.position);
    hop.u = this.state ? Math.min(1, hop.u + dt / HOP.s) : 1;
    perch.getWorldPosition(at);
    root.position.lerpVectors(hop.from, at, hop.u);
    root.position.y += Math.sin(hop.u * Math.PI) * HOP.up;
    root.quaternion.copy(perch.getWorldQuaternion(this.turn));
    const bearing = Math.atan2(l.position.x - at.x, l.position.z - at.z) - l.yaw;
    model.setMotion(0, l.yaw, root.position.y, Math.atan2(Math.sin(bearing), Math.cos(bearing)));
    model.play('idle');
    model.update(dt);
  }
}
