import { Mesh, MeshBasicMaterial, Raycaster, RingGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { Collider } from '../player/collider';
import { WATER_Y } from '../world/dressing';
import { eKey } from '../ui/e-key';
import { PointTags } from '../ui/point-tags';
import { StepButton } from '../ui/step-button';

/** Something a click or tap goes to and uses. */
export interface PointTarget {
  readonly key: string;
  readonly name: string;
  /** Centre of what is clicked, and how far from it (m) a click still counts. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** Height of its name tag, and metres within which the tag shows (0: never). */
  readonly tagY: number;
  readonly range: number;
  /** The guide's next step: tagged first, in the Next orange. */
  readonly next?: boolean;
  /** What the big button says when this is the next step. */
  readonly step?: { readonly verb: string; readonly name: string; readonly by: 'sail' | 'walk' };
  /** Its name is always on show: a choice to make (the islands from the boat). */
  readonly named?: boolean;
  /** Its own hit test (metres along the ray, or null) in place of the ball round its centre. */
  hit?(ray: Raycaster): number | null;
  run(): void;
}

/** What the world does with a click that meets no target. */
export interface PointWorld {
  /** Whether clicks go to the world now (no menu open, no scripted ride). */
  free(): boolean;
  /** Whether the player is already on the way somewhere. */
  busy(): boolean;
  /** Where the player is (tags count their distance from it). */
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
export function ballHit(o: Vector3, d: Vector3, t: Pick<PointTarget, 'x' | 'y' | 'z' | 'r'>, slack: number): number | null {
  const [x, y, z] = [t.x - o.x, t.y - o.y, t.z - o.z];
  const along = x * d.x + y * d.y + z * d.z;
  if (along <= 0) return null;
  const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
  return off <= t.r + along * slack ? along : null;
}

/** Play with only a mouse or a finger: a click walks (or sails) there, one on a target goes and uses it; name tags show what there is. */
export class Pointing {
  private readonly sources = new Set<() => readonly PointTarget[]>();
  private readonly ray = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly spot = new Vector3();
  private readonly tags: PointTags;
  private readonly step: StepButton;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private ringAge = Infinity;
  private since = Infinity;
  private hover: { x: number; y: number } | null = null;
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
    this.step = new StepButton(host, (t) => this.use(t));
    // E does what the big button says when nothing nearer is on offer.
    eKey().add({ distance: () => (this.step.shown ? 1e6 : null), run: () => this.step.run() });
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
  }

  /** The ring on the clicked spot; add it to the scene. */
  get marker(): Mesh {
    return this.ring;
  }

  /** The names on show (probes). */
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
    this.since += dt;
    if (this.since >= TAGS_EVERY) {
      this.since = 0;
      const targets = free ? this.targets() : [];
      this.tags.pick(targets, this.world.at());
      this.step.show((!this.world.busy() && targets.find((t) => t.next && t.step)) || null);
    }
    this.tags.update();
    if (this.hover && this.since === 0) {
      this.aim(this.hover.x, this.hover.y);
      this.hover = null;
      this.canvas.style.cursor = free && this.pick(SLACK.mouse) ? 'pointer' : '';
    }
    this.ringAge += dt;
    this.ring.visible = this.ringAge < 0.9;
    this.ring.scale.setScalar(1.7 - Math.min(0.7, this.ringAge * 3));
    this.ring.material.opacity = Math.min(1, (0.9 - this.ringAge) * 3);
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

  /** Under mouse-look a click picks what is in the middle of the view, and never walks. */
  private click(x: number, y: number, touch: boolean): void {
    if (!this.world.free()) return;
    const locked = document.pointerLockElement === this.canvas;
    const box = this.canvas.getBoundingClientRect();
    this.aim(locked ? box.left + box.width / 2 : x, locked ? box.top + box.height / 2 : y);
    const t = this.pick(touch ? SLACK.touch : SLACK.mouse);
    if (t) return this.use(t);
    if (locked) return;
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
  private pick(slack: number): PointTarget | null {
    const { origin, direction } = this.ray.ray;
    const solid = this.solid();
    let best: PointTarget | null = null;
    let bestD = Infinity;
    for (const t of this.targets()) {
      const d = t.hit ? t.hit(this.ray) : ballHit(origin, direction, t, slack);
      if (d === null || d >= bestD || d > solid + t.r) continue;
      best = t;
      bestD = d;
    }
    return best;
  }
}
