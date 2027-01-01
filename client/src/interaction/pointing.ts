import { Mesh, MeshBasicMaterial, Ray, Raycaster, RingGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { Collider } from '../player/collider';
import { WATER_Y } from '../world/dressing';
import { AIM_AT, AimMark } from '../ui/aim-mark';
import { LeadPin, type Rect } from '../ui/lead-pin';

/** Why a target leads: the student's own mark is there (its light shows it), else the guide's next is (the pin stands on it). */
export interface Lead {
  readonly own: boolean;
  /** Where the boat takes the student for it, when it is not on this island. */
  readonly sail?: { readonly name: string; run(): void };
}

/** A sign in the world the pin may not cover: its middle, and metres wide and high. */
export interface WorldSign {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

/** Something a click or tap goes to and uses. */
export interface PointTarget {
  readonly key: string;
  readonly name: string;
  /** Centre of what is clicked, and how far from it (m) a click still counts. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** How much higher (m) a tall body still counts. */
  readonly up?: number;
  /** Height the pin stands at, over it; its centre when left out. */
  readonly pinY?: number;
  /** Its own name in the world. */
  readonly sign?: WorldSign;
  /** The mark or the guide leads here. */
  readonly lead?: Lead;
  /** Its own hit test (metres along the ray, or null) in place of the ball round its centre; `solid`: metres to the first solid. */
  hit?(ray: Raycaster, slack: number, solid: number): number | null;
  run(): void;
}

/** What the world does with a click that meets no target. */
export interface PointWorld {
  /** Whether clicks go to the world now (no menu open, no scripted ride). */
  free(): boolean;
  /** Whether the player gets about by clicks (or taps) at all. */
  points(touch: boolean): boolean;
  /** Whether the player plays with a finger. */
  readonly touch: boolean;
  /** Whether the mouse's pointer is held: the mark in the view aims. */
  held(): boolean;
  /** Whether the player is being walked somewhere. */
  busy(): boolean;
  /** Signs that belong to no target. */
  signs?(): readonly WorldSign[];
  /** Where the player is (right beside its target the pin goes). */
  at(): { readonly x: number; readonly z: number };
  /** Something solid, or the water, was clicked. */
  land(p: Vector3): boolean;
  water(p: Vector3): boolean;
  /** Whether the sea has left a solid spot under its level. */
  dry?(p: Vector3): boolean;
}

/** A press that moves less (px) and lasts less (ms) is a click or tap; anything else looks around. */
const TAP = { px: 10, ms: 700 } as const;
/** Extra reach of a pick per metre away: a finger is wider than a cursor, and the mark moves with the whole view. */
const SLACK = { mouse: 0.008, mark: 0.02, touch: 0.03 } as const;
/** How far (m) a click reaches: solids, and the sea towards the horizon. */
const FAR = 600;
const SEA_FAR = 140;
const READ_EVERY = 0.2;

/** Where a mouse press aimed. */
interface Aimed {
  readonly ray: Ray;
  readonly pin: PointTarget | null;
  readonly slack: number;
}

/** Metres along the ray to the target, when it passes within its reach; pure. */
export function ballHit(o: Vector3, d: Vector3, t: Pick<PointTarget, 'x' | 'y' | 'z' | 'r' | 'up'>, slack: number): number | null {
  const [x, z] = [t.x - o.x, t.z - o.z];
  const pass = o.y + (d.y * (x * d.x + z * d.z)) / (d.x * d.x + d.z * d.z || 1);
  const y = Math.min(t.y + (t.up ?? 0), Math.max(t.y, pass)) - o.y;
  const along = x * d.x + y * d.y + z * d.z;
  if (along <= 0) return null;
  const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
  return off <= t.r + along * slack ? along : null;
}

/** The target that leads: the student's own mark before the guide's next, null with neither; pure. */
export function leadTarget(targets: readonly PointTarget[]): PointTarget | null {
  return targets.find((t) => t.lead?.own) ?? targets.find((t) => t.lead) ?? null;
}

/** Play with only a mouse or a finger: a click walks (or sails) there, one on a target goes and uses it; the pin shows where the guide leads. */
export class Pointing {
  private readonly sources = new Set<() => readonly PointTarget[]>();
  private readonly ray = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly spot = new Vector3();
  private readonly pin: LeadPin;
  private readonly mark: AimMark;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private ringAge = Infinity;
  private since = Infinity;
  /** The mouse over the world, the targets as last read, and the one under the mouse. */
  private hover: { x: number; y: number } | null = null;
  private seen: readonly PointTarget[] = [];
  private under: PointTarget | null = null;
  private next: PointTarget | null = null;
  /** Called after a click did something. */
  onUsed: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    private readonly collider: Collider,
    private readonly world: PointWorld,
  ) {
    this.pin = new LeadPin(host, camera, (t) => this.use(t));
    this.mark = new AimMark(host);
    this.ring = new Mesh(new RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }));
    this.ring.visible = false;
    this.ring.renderOrder = 4;
    let down: { x: number; y: number; t: number; mouse: Aimed | null } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now(), mouse: e.pointerType === 'touch' ? null : this.aimed(e) } : null;
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || performance.now() - d.t >= TAP.ms || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= TAP.px) return;
      if (!d.mouse) this.aim(e.clientX, e.clientY);
      else this.ray.ray.copy(d.mouse.ray);
      this.click(d.mouse ? d.mouse.slack : SLACK.touch, d.mouse?.pin ?? null);
    });
    canvas.addEventListener('pointercancel', () => (down = null));
    canvas.addEventListener('pointermove', (e) => {
      // A held pointer stays where it was: its travel counts from the press instead.
      if (down && world.held()) (down.x -= e.movementX), (down.y -= e.movementY);
      if (e.pointerType === 'mouse') this.hover = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerleave', () => (this.hover = null));
  }

  /** The ring on the clicked spot; add it to the scene. */
  get marker(): Mesh {
    return this.ring;
  }

  /** What is under the mouse or the mark (probes). */
  get over(): PointTarget | null {
    return this.under;
  }

  /** Where the mark, else the guide, leads. */
  get lead(): PointTarget | null {
    return this.next;
  }

  /** Adds targets, read again a few times a second; returns their remover. */
  add(source: () => readonly PointTarget[]): () => void {
    this.sources.add(source);
    return () => this.sources.delete(source);
  }

  /** The target now offered under `key`, used as a click on it would (probes). */
  target(key: string): PointTarget | undefined {
    return this.targets().find((t) => t.key === key);
  }

  update(dt: number): void {
    const free = this.world.free();
    const points = this.world.points(this.world.touch);
    this.since += dt;
    if (this.since >= READ_EVERY) {
      this.since = 0;
      const targets = (this.seen = free ? this.targets() : []);
      this.next = this.world.busy() ? null : leadTarget(targets);
      this.pin.set(this.next?.lead?.own ? null : this.next, this.world.at(), !points, this.signs(targets));
    }
    this.pin.update();
    this.under = null;
    const held = this.world.held();
    if ((held || this.hover) && free && points) {
      const pin = held ? this.aimMark() : this.aim(this.hover!.x, this.hover!.y);
      this.under = pin ?? this.pick(held ? SLACK.mark : SLACK.mouse, this.seen);
    }
    this.mark.show(held && free && points && !this.spying, this.under !== null);
    const cursor = this.under ? 'pointer' : '';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
    this.ringAge += dt;
    this.ring.visible = this.ringAge < 0.9;
    this.ring.scale.setScalar(1.7 - Math.min(0.7, this.ringAge * 3));
    this.ring.material.opacity = Math.min(1, (0.9 - this.ringAge) * 3);
  }

  /** The signs in view as boxes on the screen. */
  private signs(targets: readonly PointTarget[]): Rect[] {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    return [...(this.world.signs?.() ?? []), ...targets.flatMap((t) => t.sign ?? [])].flatMap((s) => {
      const away = this.spot.set(s.x, s.y, s.z).distanceTo(this.camera.position);
      const p = this.spot.project(this.camera);
      if (p.z >= 1) return [];
      const px = h / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * away);
      const [x, y] = [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h];
      return [{ l: x - (s.w * px) / 2, t: y - (s.h * px) / 2, r: x + (s.w * px) / 2, b: y + (s.h * px) / 2 }];
    });
  }

  private targets(): PointTarget[] {
    return [...this.sources].flatMap((s) => [...s()]);
  }

  private use(t: PointTarget): void {
    if (!this.world.free()) return;
    t.run();
    this.onUsed?.();
  }

  private aim(x: number, y: number): null {
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(this.ndc.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), this.camera);
    return null;
  }

  /** Aims by the mark; the pin's target when it is on the pin. */
  private aimMark(): PointTarget | null {
    this.ray.setFromCamera(this.ndc.set(AIM_AT.x * 2 - 1, 1 - AIM_AT.y * 2), this.camera);
    return this.pin.at(AIM_AT.x * this.canvas.clientWidth, AIM_AT.y * this.canvas.clientHeight);
  }

  /** What a mouse press aims at: the view may turn a little before the button is up. */
  private aimed(e: PointerEvent): Aimed {
    const held = this.world.held();
    const pin = held ? this.aimMark() : this.aim(e.clientX, e.clientY);
    return { ray: this.ray.ray.clone(), pin, slack: held ? SLACK.mark : SLACK.mouse };
  }

  private get spying(): boolean {
    return this.host.classList.contains('mooblox-spying');
  }

  /** A click or tap along the ray, or on the pin. */
  private click(slack: number, pin: PointTarget | null): void {
    if (this.spying && this.world.held()) return this.host.querySelector<HTMLElement>('.mooblox-spy-mark:not([hidden])')?.click();
    if (!this.world.free() || !this.world.points(slack === SLACK.touch)) return;
    const t = pin ?? this.pick(slack, this.targets());
    if (t) return this.use(t);
    const { origin: o, direction: d } = this.ray.ray;
    const solid = this.solid();
    const sea = d.y < 0 ? (WATER_Y - o.y) / d.y : Infinity;
    const wet = sea <= solid && !(solid < FAR && this.world.dry?.(this.spot.copy(o).addScaledVector(d, solid)));
    if (wet) {
      const flat = Math.hypot(d.x, d.z) || 1;
      const reach = Math.min(SEA_FAR, sea === Infinity ? SEA_FAR : sea * flat);
      this.spot.set(o.x + (d.x / flat) * reach, WATER_Y, o.z + (d.z / flat) * reach);
    } else this.spot.copy(o).addScaledVector(d, solid);
    if (!(wet ? this.world.water(this.spot) : this.world.land(this.spot))) return;
    this.ring.position.copy(this.spot).y += 0.08;
    this.ringAge = 0;
    this.onUsed?.();
  }

  private solid(): number {
    return this.collider.cast?.(this.ray.ray.origin, this.ray.ray.direction, FAR)?.distance ?? Infinity;
  }

  /** The target under the ray, else the one within `slack` of it. */
  private pick(slack: number, targets: readonly PointTarget[]): PointTarget | null {
    const solid = this.solid();
    return this.nearest(0, targets, solid) ?? this.nearest(slack, targets, solid);
  }

  /** The nearest target on the ray with nothing solid well in front of it. */
  private nearest(slack: number, targets: readonly PointTarget[], solid: number): PointTarget | null {
    const { origin, direction } = this.ray.ray;
    let best: PointTarget | null = null;
    let bestD = Infinity;
    for (const t of targets) {
      const d = t.hit ? t.hit(this.ray, slack, solid) : ballHit(origin, direction, t, slack);
      if (d === null || d >= bestD || d > solid + t.r) continue;
      best = t;
      bestD = d;
    }
    return best;
  }
}
