import { Mesh, MeshBasicMaterial, Raycaster, RingGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { Collider } from '../player/collider';
import { WATER_Y } from '../world/dressing';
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
/** Extra reach of a pick per metre away: a finger is wider than a cursor. */
const SLACK = { mouse: 0.008, touch: 0.03 } as const;
/** How far (m) a click reaches: solids, and the sea towards the horizon. */
const FAR = 600;
const SEA_FAR = 140;
const TAGS_EVERY = 0.2;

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
    host: HTMLElement,
    private readonly camera: PerspectiveCamera,
    private readonly collider: Collider,
    private readonly world: PointWorld,
  ) {
    this.tags = new PointTags(host, camera, (t) => this.use(t));
    this.prompt = new ActivityPrompt(host, () => this.goOn());
    this.prompt.element.dataset['step'] = '';
    eKey().add({ distance: () => (this.next ? STEP_AT : null), run: () => this.goOn(), prompt: this.prompt });
    this.ring = new Mesh(new RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }));
    this.ring.visible = false;
    this.ring.renderOrder = 4;
    let down: { x: number; y: number; t: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (d && performance.now() - d.t < TAP.ms && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP.px) this.click(e.clientX, e.clientY, e.pointerType === 'touch');
    });
    canvas.addEventListener('pointercancel', () => (down = null));
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') this.hover = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerleave', () => (this.hover = null));
  }

  /** The ring on the clicked spot; add it to the scene. */
  get marker(): Mesh {
    return this.ring;
  }

  /** Whether something to click is under the mouse. */
  get aimed(): boolean {
    return this.under !== null;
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
    if (this.hover && free && points) {
      this.aim(this.hover.x, this.hover.y);
      this.under = this.pick(SLACK.mouse, this.seen);
    }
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

  private aim(x: number, y: number): void {
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(this.ndc.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), this.camera);
  }

  private click(x: number, y: number, touch: boolean): void {
    if (!this.world.free() || !this.world.points(touch)) return;
    this.aim(x, y);
    const t = this.pick(touch ? SLACK.touch : SLACK.mouse, this.targets());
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
