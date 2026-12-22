import { Mesh, MeshBasicMaterial, Ray, Raycaster, RingGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { Collider } from '../player/collider';
import { WATER_Y } from '../world/dressing';
import { AIM_AT, AimMark } from '../ui/aim-mark';
import { eKey } from '../ui/e-key';
import { PointTags, type Rect } from '../ui/point-tags';
import { ActivityPrompt } from '../ui/prompt';
import { nextTarget, type Step } from './next-target';

/** Something a click or tap goes to and uses. */
export interface PointTarget {
  readonly key: string;
  readonly name: string;
  /** Centre of what is clicked, and how far from it (m) a click still counts. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** How much higher (m) a tall body still counts; dots of what stands behind it keep off it. */
  readonly up?: number;
  /** Height of its dot, and metres within which the dot shows (0: never). */
  readonly tagY: number;
  readonly range: number;
  /** Its name is always written out: a choice to make (the islands from the boat). */
  readonly named?: boolean;
  /** Offered on the big button when nothing goes before it, whatever its range; the pin then stands on it. */
  readonly step?: Step;
  /** Its own hit test (metres along the ray, or null) in place of the ball round its centre. */
  hit?(ray: Raycaster): number | null;
  run(): void;
}

/** What the world does with a click that meets no target. */
export interface PointWorld {
  /** Whether clicks go to the world now (no menu open, no scripted ride). */
  free(): boolean;
  /** Whether the player gets about by clicks (or taps) at all. */
  points(touch: boolean): boolean;
  /** Whether the player plays with a finger, and whether they are being walked somewhere. */
  readonly touch: boolean;
  /** Whether the mouse's pointer is held: the mark in the view aims. */
  held(): boolean;
  busy(): boolean;
  /** Signs that say a name already, as spots in the world (metres wide and high). */
  signs?(): readonly { readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number }[];
  /** Where the player is (dots count their distance from it). */
  at(): { readonly x: number; readonly z: number };
  /** Something solid, or the water, was clicked. */
  land(p: Vector3): boolean;
  water(p: Vector3): boolean;
}

/** A press that moves less (px) and lasts less (ms) is a click or tap; anything else looks around. */
const TAP = { px: 10, ms: 700 } as const;
/** Extra reach of a pick per metre away: a finger is wider than a cursor, and the mark moves with the whole view. */
const SLACK = { mouse: 0.008, mark: 0.02, touch: 0.03 } as const;
/** How far (m) a click reaches: solids, and the sea towards the horizon. */
const FAR = 600;
const SEA_FAR = 140;
const TAGS_EVERY = 0.2;

/** Where a mouse press aimed. */
interface Aimed {
  readonly ray: Ray;
  readonly dot: PointTarget | null;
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

/** The next step's button counts as this far off (m): anything the player stands at goes first. */
const STEP_AT = 1e6;

/** Play with only a mouse or a finger: a click walks (or sails) there, one on a target goes and uses it; dots show what there is, the pin and the big button what comes next. */
export class Pointing {
  private readonly sources = new Set<() => readonly PointTarget[]>();
  private readonly ray = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly spot = new Vector3();
  private readonly tags: PointTags;
  private readonly mark: AimMark;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private ringAge = Infinity;
  private since = Infinity;
  /** The mouse over the world, the targets as last read, and the one under the mouse. */
  private hover: { x: number; y: number } | null = null;
  private seen: readonly PointTarget[] = [];
  private under: PointTarget | null = null;
  private readonly prompt: ActivityPrompt;
  private next: PointTarget | null = null;
  private said = '';
  /** Called after a click did something. */
  onUsed: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    private readonly collider: Collider,
    private readonly world: PointWorld,
  ) {
    this.tags = new PointTags(host, camera, (t) => this.use(t));
    this.mark = new AimMark(host);
    this.prompt = new ActivityPrompt(host, () => this.goOn());
    this.prompt.element.dataset['step'] = '';
    eKey().add({ distance: () => (this.next ? STEP_AT : null), run: () => this.goOn(), prompt: this.prompt });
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
      this.click(d.mouse ? d.mouse.slack : SLACK.touch, d.mouse?.dot ?? null);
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

  /** The next step on offer (probes). */
  get step(): PointTarget | null {
    return this.next;
  }

  /** The names of what is dotted (probes). */
  get shown(): readonly string[] {
    return this.tags.shown;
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
    if (this.since >= TAGS_EVERY) {
      this.since = 0;
      const targets = (this.seen = free ? this.targets() : []);
      this.offer(this.world.busy() ? null : nextTarget(targets, this.world.at(), this.next?.key ?? null));
      const tall = targets.filter((t) => t.up);
      const rules = { next: this.next?.key ?? null, hover: this.under?.key ?? null, nearest: this.world.touch, still: !points, signs: this.signs() };
      this.tags.pick(targets, this.world.at(), rules, (t, x, y) => {
        this.aim(x, y);
        const { origin, direction } = this.ray.ray;
        const far = Math.hypot(t.x - origin.x, t.z - origin.z);
        return tall.some((n) => n !== t && (ballHit(origin, direction, n, 0) ?? Infinity) < far - n.r);
      });
    }
    this.tags.update();
    this.under = null;
    const held = this.world.held();
    if ((held || this.hover) && free && points) {
      const dot = held ? this.aimMark() : this.aim(this.hover!.x, this.hover!.y);
      this.under = dot ?? this.pick(held ? SLACK.mark : SLACK.mouse, this.seen);
    }
    this.mark.show(held && free && points && !this.spying, this.under !== null);
    const cursor = this.under ? 'pointer' : '';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
    this.ringAge += dt;
    this.ring.visible = this.ringAge < 0.9;
    this.ring.scale.setScalar(1.7 - Math.min(0.7, this.ringAge * 3));
    this.ring.material.opacity = Math.min(1, (0.9 - this.ringAge) * 3);
  }

  /** Does what the big button says. */
  private goOn(): void {
    const t = this.next;
    if (!t || !this.world.free()) return;
    if (t.step!.run) t.step!.run();
    else t.run();
    this.onUsed?.();
  }

  private offer(t: PointTarget | null): void {
    this.next = t;
    const s = t?.step;
    const said = s ? `${s.verb}|${s.name}` : '';
    if (said === this.said) return;
    this.said = said;
    this.prompt.show(s ? { verb: s.name ? s.verb : '', name: s.name || s.verb, picture: s.picture, locked: null, openable: true } : null);
  }

  /** The signs in view as boxes on the screen. */
  private signs(): Rect[] {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    return (this.world.signs?.() ?? []).flatMap((s) => {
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

  /** Aims by the mark; the dot it is on, if any. */
  private aimMark(): PointTarget | null {
    this.ray.setFromCamera(this.ndc.set(AIM_AT.x * 2 - 1, 1 - AIM_AT.y * 2), this.camera);
    return this.tags.at(AIM_AT.x * this.canvas.clientWidth, AIM_AT.y * this.canvas.clientHeight);
  }

  /** What a mouse press aims at: the view may turn a little before the button is up. */
  private aimed(e: PointerEvent): Aimed {
    const held = this.world.held();
    const dot = held ? this.aimMark() : this.aim(e.clientX, e.clientY);
    return { ray: this.ray.ray.clone(), dot, slack: held ? SLACK.mark : SLACK.mouse };
  }

  private get spying(): boolean {
    return this.host.classList.contains('mooblox-spying');
  }

  /** A click or tap along the ray, or on a dot. */
  private click(slack: number, dot: PointTarget | null): void {
    if (this.spying && this.world.held()) return this.host.querySelector<HTMLElement>('.mooblox-spy-mark:not([hidden])')?.click();
    if (!this.world.free() || !this.world.points(slack === SLACK.touch)) return;
    const t = dot ?? this.pick(slack, this.targets());
    if (t) return this.use(t);
    const { origin: o, direction: d } = this.ray.ray;
    const solid = this.solid();
    const sea = d.y < 0 ? (WATER_Y - o.y) / d.y : Infinity;
    const wet = sea <= solid;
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

  /** The nearest target on the ray with nothing solid well in front of it. */
  private pick(slack: number, targets: readonly PointTarget[]): PointTarget | null {
    const { origin, direction } = this.ray.ray;
    const solid = this.solid();
    let best: PointTarget | null = null;
    let bestD = Infinity;
    for (const t of targets) {
      const d = t.hit ? t.hit(this.ray) : ballHit(origin, direction, t, slack);
      if (d === null || d >= bestD || d > solid + t.r) continue;
      best = t;
      bestD = d;
    }
    return best;
  }
}
