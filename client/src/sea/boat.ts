import { BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, Object3D, RepeatWrapping, SRGBColorSpace, type BufferAttribute, type Material, type MeshLambertMaterial } from 'three';
import type { MaterialKit } from '../world/material-kit';
import { WATER_Y } from '../world/dressing';
import { WATER_ORDER } from '../world/water';
import { FLAG_COLOURS, FLAG_H, FLAG_W, shownPattern, type BoatLook } from './boat-look';
import { BOAT, boatGeometry, crownOf, flagGeometry, hullCap, mastOf, moverGeometries, paintBoat, PLANS, printed, sailGeometry } from './boat-model';
import type { BoatPlan, Masthead } from './boat-types';
import { PET_BED } from './boat-extras';
import { Puffs } from './boat-puffs';
import { RainbowTrail } from './boat-trail';
import { Sail, type BoatState } from './boat-motion';
import type { SeaSurface } from './swell';

/** Float line: how far the hull sits above the water plane. */
const FLOAT = -0.06;
/** How far the folded sails still reach from the mast (share of open). */
const FOLD = 0.16;
/** Flag pixels to a side of one check. */
const CHECK = 4;
/** What a change of rebuilds the boat; the rest is paint. */
const shapeOf = (l: BoatLook): string => [l.type, l.front, l.lanterns, l.bunting, l.petbed, l.puffs, printed(l)].join();

/** The kid's boat in the scene, of the type they chose: hull, sails that fold at the dock and a drawn flag that flutters; bobs, leans into turns and lifts on a hop. */
export class Boat {
  readonly group = new Group();
  /** Where a sitting kid goes (stern bench), in the boat's frame. */
  readonly seat = new Object3D();
  /** Where a pet rides. */
  readonly pet = new Object3D();
  private readonly hull: Mesh;
  private readonly cap: Mesh;
  private readonly wing: Mesh;
  /** The mainsail's cloth when it wears a picture. */
  private readonly print: Mesh;
  private readonly panes: Mesh;
  /** What moves by itself, as the plan's `movers`. */
  private movers: readonly Mesh[] = [];
  private readonly puffs: Puffs;
  private readonly trail = new RainbowTrail();
  /** Stands still for a picture, its trail and puffs with it. */
  private posed = false;
  /** The meshes in the child's colours, with the role of every vertex. */
  private painted: (readonly [Mesh, Uint8Array])[] = [];
  private shape = '';
  private look: BoatLook;
  /** The sails are folded against the mast (moored), and how far they are open now (0..1). */
  folded = false;
  private open = 1;
  /** How far the sail reaches out to the side (share): less on a narrow screen, where it would hide the way ahead. */
  reach = 1;
  private readonly flag: Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly checkCanvas = document.createElement('canvas');
  private readonly checks: CanvasTexture;
  private rest = new Float32Array();
  /** Its pole. */
  private mast: Masthead = { y: BOAT.mast, z: BOAT.mastZ };
  /** How far open the yards' sails were last drawn, and where their cloth hangs when open. */
  private hung = 1;
  private cloth: (readonly [Mesh, Float32Array])[] = [];
  private pitch = 0;
  private roll = 0;
  /** A harmless whirl (a waterspout): seconds left of a full turn of the boat alone; the heading and the camera stay put. */
  private whirl = 0;
  private whirlS = 1;
  private readonly slope = { x: 0, z: 0 };

  constructor(private readonly kit: MaterialKit, look: BoatLook) {
    this.look = look;
    const mesh = (material: Material): Mesh => new Mesh(new BufferGeometry(), material);
    this.hull = mesh(kit.plastic);
    this.wing = mesh(kit.plastic);
    this.puffs = new Puffs();
    this.panes = mesh(kit.glow);
    this.hull.castShadow = this.wing.castShadow = true;
    this.canvas.width = FLAG_W;
    this.canvas.height = FLAG_H;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.magFilter = this.texture.minFilter = NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = SRGBColorSpace;
    const cloth: Material = kit.textured(this.texture);
    cloth.side = DoubleSide;
    this.flag = mesh(cloth);
    this.checks = checkTexture(this.checkCanvas);
    this.print = mesh(kit.textured(this.texture));
    this.print.castShadow = true;
    // Depth only, after the boat and before the sea: whatever the swell, bob or heel, no water draws inside the hull.
    this.cap = mesh(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }));
    this.cap.renderOrder = WATER_ORDER - 0.5;
    this.group.add(this.hull, this.wing, this.print, this.panes, this.flag, this.cap, this.seat, this.pet, this.trail.mesh, this.puffs.mesh);
    this.setLook(look);
  }

  /** The drawing on the flag (the student's own flag in the world flies it too). */
  get flagTexture(): CanvasTexture {
    return this.texture;
  }

  /** The top of the bow (m ahead of the middle, over the water), where a gull sits. */
  get crown(): { readonly z: number; readonly y: number } {
    return crownOf(this.look);
  }

  /** The top of the pole its flag flies from. */
  get masthead(): Masthead {
    return this.mast;
  }

  /** Where the camera looks from, when not from the usual place. */
  get eye(): BoatPlan['eye'] {
    return PLANS[this.look.type].eye;
  }

  /** Stands for a picture: its trail and puffs as they are under way. */
  pose(): void {
    this.posed = true;
    this.setLook(this.look);
  }

  /** Puts on `look`: a new shape is built, colours and drawing are painted in place. */
  setLook(look: BoatLook): void {
    this.look = look;
    if (shapeOf(look) !== this.shape) this.build(look);
    for (const [mesh, roles] of this.painted) paintBoat(mesh.geometry, roles, look);
    const { trail, puffs } = this;
    trail.mesh.visible = look.trail;
    if (!look.puffs) puffs.mesh.visible = false;
    if (this.posed) {
      if (look.trail) trail.pose(PLANS[look.type]);
      if (look.puffs) puffs.pose(PLANS[look.type]);
    }
    const [ctx, checks] = [this.canvas.getContext('2d'), this.checkCanvas.getContext('2d')];
    if (!ctx || !checks) return;
    [look.sail, look.trim, look.trim, look.sail].forEach((c, i) => {
      checks.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
      checks.fillRect(i % 2, i >> 1, 1, 1);
    });
    this.checks.needsUpdate = true;
    (this.print.material as MeshLambertMaterial).map = shownPattern(look) === 'checks' ? this.checks : this.texture;
    for (let i = 0; i < FLAG_W * FLAG_H; i++) {
      ctx.fillStyle = `#${FLAG_COLOURS[look.flag[i]!]!.toString(16).padStart(6, '0')}`;
      ctx.fillRect(i % FLAG_W, Math.floor(i / FLAG_W), 1, 1);
    }
    this.texture.needsUpdate = true;
  }

  private build(look: BoatLook): void {
    this.shape = shapeOf(look);
    const plan = PLANS[look.type];
    const boat = boatGeometry(look);
    const sails = sailGeometry(look.type, printed(look));
    const movers = moverGeometries(look.type);
    const none = new BufferGeometry();
    const show = (mesh: Mesh, geometry: BufferGeometry | null): void => {
      mesh.geometry.dispose();
      mesh.geometry = geometry ?? none;
      mesh.visible = !!geometry;
    };
    show(this.hull, boat.geometry);
    show(this.panes, boat.panes);
    show(this.wing, sails.roles.length ? sails.geometry : null);
    show(this.print, sails.print);
    show(this.cap, hullCap(plan.frames));
    for (const m of this.movers) m.removeFromParent(), m.geometry.dispose();
    this.movers = movers.map(({ geometry }, i) => {
      const m = new Mesh(geometry, this.kit.plastic);
      m.position.set(...plan.movers![i]!.at);
      return m;
    });
    for (const m of this.movers) this.group.add(m);
    this.mast = mastOf(look.type);
    show(this.flag, flagGeometry(this.mast));
    this.flag.position.x = this.mast.x ?? 0;
    this.rest = (this.flag.geometry.getAttribute('position').array as Float32Array).slice();
    this.seat.position.set(...(plan.seat ?? [0, BOAT.bench, BOAT.benchZ]));
    // A sail that folds up hangs from its yard.
    const yard = plan.fold === 'yard' ? plan.print.top : 0;
    for (const m of [this.wing, this.print]) {
      if (m.visible) m.geometry.translate(0, -yard, 0);
      m.position.set(0, yard, BOAT.mastZ);
    }
    this.cloth = plan.fold === 'yards' ? [this.wing, this.print].filter((m) => m.visible).map((m) => [m, (m.geometry.getAttribute('position').array as Float32Array).slice()] as const) : [];
    this.hung = 1;
    this.pet.position.set(plan.pet[0], plan.pet[1] + (look.petbed ? PET_BED + 0.03 : 0), plan.pet[2]);
    this.painted = [[this.hull, boat.roles], ...(sails.roles.length ? [[this.wing, sails.roles] as const] : []), ...movers.map(({ roles }, i) => [this.movers[i]!, roles] as const)];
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
    const plan = PLANS[this.look.type];
    if (plan.fold === 'yard') this.wing.scale.set(1, this.open, 1);
    else if (plan.fold === 'mast') this.wing.scale.set(this.open * this.reach, 1, this.open);
    else this.wing.scale.setScalar(1);
    if (plan.fold === 'yards' && Math.abs(this.open - this.hung) > 1e-3) this.furl();
    this.print.scale.copy(this.wing.scale);
    plan.movers?.forEach((m, i) => m.move(this.movers[i]!, s, t, dt));
    if (this.posed) return;
    if (this.look.trail) this.trail.update(s, dt, plan, surface);
    if (this.look.puffs) this.puffs.update(this.group, s, dt, plan);
  }

  /** Draws every sail up under its own yard as far as it is folded. */
  private furl(): void {
    this.hung = this.open;
    for (const [mesh, rest] of this.cloth) {
      const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
      const yards = mesh.geometry.userData['yards'] as Float32Array;
      yards.forEach((yard, i) => yard === yard && pos.setY(i, yard + (rest[i * 3 + 1]! - yard) * this.open));
      pos.needsUpdate = true;
    }
  }

  /** Flag cloth: a travelling wave, stronger away from the pole and with speed. */
  private wave(t: number, speed: number): void {
    const pos = this.flag.geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    const amp = 0.06 + Math.min(1, speed / 12) * 0.1 + Math.max(0, speed - Sail.boost) * 0.004;
    for (let i = 0; i < pos.count; i++) {
      const along = this.mast.z - 0.08 - this.rest[i * 3 + 2]!;
      a[i * 3] = Math.sin(t * 9 - along * 6) * amp * along;
    }
    pos.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.hull, this.wing, this.print, ...this.movers, this.panes, this.cap, this.flag]) m.geometry.dispose();
    this.trail.dispose();
    this.puffs.dispose();
    for (const m of [this.cap, this.print, this.flag]) (m.material as Material).dispose();
    this.texture.dispose();
    this.checks.dispose();
  }
}

/** Two by two checks, laid over the drawing's place on the sail in cells of `CHECK` flag pixels. */
function checkTexture(canvas: HTMLCanvasElement): CanvasTexture {
  canvas.width = canvas.height = 2;
  const t = new CanvasTexture(canvas);
  t.magFilter = t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(FLAG_W / CHECK / 2, FLAG_H / CHECK / 2);
  return t;
}
