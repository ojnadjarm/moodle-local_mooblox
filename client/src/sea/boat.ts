import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, Object3D, SRGBColorSpace, type BufferAttribute, type Material } from 'three';
import type { MaterialKit } from '../world/material-kit';
import { WATER_Y } from '../world/dressing';
import { WATER_ORDER } from '../world/water';
import { FLAG_COLOURS, FLAG_H, FLAG_W, type BoatLook } from './boat-look';
import { BOAT, boatGeometry, flagGeometry, hullCap, paintBoat, wingGeometry } from './boat-model';
import { Sail, type BoatState } from './boat-motion';
import type { SeaSurface } from './swell';

/** Float line: how far the hull sits above the water plane. */
const FLOAT = -0.06;
/** How far the folded sails still reach from the mast (share of open). */
const FOLD = 0.16;

/** The kid's boat in the scene: hull, sails that fold at the dock and a drawn flag that flutters; bobs, leans into turns and lifts on a hop. */
export class Boat {
  readonly group = new Group();
  /** Where a sitting kid goes (stern bench), in the boat's frame. */
  readonly seat = new Object3D();
  private readonly hull: Mesh;
  private readonly cap: Mesh;
  private readonly wing: Mesh;
  private readonly roles: readonly [Uint8Array, Uint8Array];
  /** The sails are folded against the mast (moored), and how far they are open now (0..1). */
  folded = false;
  private open = 1;
  /** How far the sail reaches out to the side (share): less on a narrow screen, where it would hide the way ahead. */
  reach = 1;
  private readonly flag: Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly rest: Float32Array;
  private pitch = 0;
  private roll = 0;
  /** A harmless whirl (a waterspout): seconds left of a full turn of the boat alone; the heading and the camera stay put. */
  private whirl = 0;
  private whirlS = 1;
  private readonly slope = { x: 0, z: 0 };

  constructor(kit: MaterialKit, look: BoatLook) {
    const { geometry, roles } = boatGeometry();
    const sails = wingGeometry();
    this.roles = [roles, sails.roles];
    this.hull = new Mesh(geometry, kit.plastic);
    this.wing = new Mesh(sails.geometry, kit.plastic);
    this.wing.position.z = BOAT.mastZ;
    this.hull.castShadow = this.wing.castShadow = true;
    this.canvas.width = FLAG_W;
    this.canvas.height = FLAG_H;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.magFilter = this.texture.minFilter = NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = SRGBColorSpace;
    const cloth: Material = kit.textured(this.texture);
    cloth.side = DoubleSide;
    this.flag = new Mesh(flagGeometry(), cloth);
    this.rest = (this.flag.geometry.getAttribute('position').array as Float32Array).slice();
    // Depth only, after the boat and before the sea: whatever the swell, bob or heel, no water draws inside the hull.
    this.cap = new Mesh(hullCap(), new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }));
    this.cap.renderOrder = WATER_ORDER - 0.5;
    this.seat.position.set(0, BOAT.bench, BOAT.benchZ);
    this.group.add(this.hull, this.wing, this.flag, this.cap, this.seat);
    this.setLook(look);
  }

  /** The drawing on the flag (the student's own flag in the world flies it too). */
  get flagTexture(): CanvasTexture {
    return this.texture;
  }

  /** Repaints hull, sails, trim and the flag at once. */
  setLook(look: BoatLook): void {
    paintBoat(this.hull.geometry, this.roles[0], look);
    paintBoat(this.wing.geometry, this.roles[1], look);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    for (let i = 0; i < FLAG_W * FLAG_H; i++) {
      ctx.fillStyle = `#${FLAG_COLOURS[look.flag[i]!]!.toString(16).padStart(6, '0')}`;
      ctx.fillRect(i % FLAG_W, Math.floor(i / FLAG_W), 1, 1);
    }
    this.texture.needsUpdate = true;
  }

  /** Spins the boat once round over `seconds` (looks only: the heading, the controls and the camera are untouched). */
  spin(seconds: number): void {
    this.whirlS = seconds;
    this.whirl = seconds;
  }

  /**
   * Places the boat for state `s` at time `t`: bob, lean into the turn, bow up with speed and on a hop; on a swell `surface`
   * it rides the crest's height and pitches and rolls with its slope; at full sail (`pace` > 1) the bow rides higher and the flag flies harder.
   */
  update(s: BoatState, t: number, dt: number, surface?: SeaSurface, pace = 1): void {
    const speed = Math.min(30, s.speed * pace);
    const k = 1 - Math.exp(-6 * dt);
    let lift = 0;
    let along = 0;
    let across = 0;
    if (surface) {
      // On the highest of the hull's ends and sides, so no crest ever reaches over the gunwale (FLAWS4 #14).
      const f = Math.sin(s.yaw);
      const c = Math.cos(s.yaw);
      lift = Math.max(surface.height(s.x, s.z), surface.height(s.x + f * 3, s.z + c * 3), surface.height(s.x - f * 3, s.z - c * 3), surface.height(s.x + c * 1.15, s.z - f * 1.15), surface.height(s.x - c * 1.15, s.z + f * 1.15));
      surface.slope(s.x, s.z, this.slope);
      along = this.slope.x * Math.sin(s.yaw) + this.slope.z * Math.cos(s.yaw);
      across = this.slope.x * Math.cos(s.yaw) - this.slope.z * Math.sin(s.yaw);
    }
    this.roll += (-s.turn * 0.16 * Math.min(1, s.speed / 6) + Math.atan(across) - this.roll) * k;
    this.pitch += (-(speed / 15) * 0.06 - s.vy * 0.03 - Math.atan(along) - this.pitch) * k;
    const bob = Math.sin(t * 1.7) * 0.08 + Math.sin(t * 0.9 + 1) * 0.05;
    this.whirl = Math.max(0, this.whirl - dt);
    const u = 1 - this.whirl / this.whirlS;
    const spin = this.whirl > 0 ? u * u * (3 - 2 * u) * Math.PI * 2 : 0;
    this.group.position.set(s.x, WATER_Y + FLOAT + bob + lift + s.hop, s.z);
    this.group.rotation.set(this.pitch + Math.sin(t * 1.3) * 0.02, s.yaw + spin, this.roll + Math.sin(t * 1.1) * 0.03, 'YXZ');
    this.wave(t, speed);
    this.open += ((this.folded ? FOLD : 1) - this.open) * (1 - Math.exp(-5 * dt));
    this.wing.scale.set(this.open * this.reach, 1, this.open);
  }

  /** Flag cloth: a travelling wave, stronger away from the pole and with speed. */
  private wave(t: number, speed: number): void {
    const pos = this.flag.geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    const amp = 0.06 + Math.min(1, speed / 12) * 0.1 + Math.max(0, speed - Sail.boost) * 0.004;
    for (let i = 0; i < pos.count; i++) {
      const along = BOAT.mastZ - 0.08 - this.rest[i * 3 + 2]!;
      a[i * 3] = Math.sin(t * 9 - along * 6) * amp * along;
    }
    pos.needsUpdate = true;
  }

  dispose(): void {
    this.hull.geometry.dispose();
    this.wing.geometry.dispose();
    this.cap.geometry.dispose();
    (this.cap.material as Material).dispose();
    this.flag.geometry.dispose();
    this.texture.dispose();
    (this.flag.material as Material).dispose();
  }
}
