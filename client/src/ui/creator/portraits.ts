import { type Light, type Object3D, PerspectiveCamera, type Scene, type SkinnedMesh, Vector4, type WebGLRenderer } from 'three';
import type { Avatar } from '../../player/avatar';
import { composeParts, type Wearable } from '../../player/character/compose';
import { isDrawnOn, type CharacterLook } from '../../player/character/look';
import { buildGeometry } from '../../player/character/mesh';

/** Where a portrait looks: `size` metres of the model around height `y`, turned by `yaw`; `above` raises the camera (share of its distance). */
export interface View {
  readonly y: number;
  readonly size: number;
  readonly yaw: number;
  readonly above?: number;
}

export const VIEWS = {
  hair: { y: 2.3, size: 1.85, yaw: 0.75 },
  hairTall: { y: 2.47, size: 2.25, yaw: 0.75 },
  hairBehind: { y: 2.15, size: 1.95, yaw: 2.4 },
  skin: { y: 2.3, size: 1.45, yaw: 0.3 },
  face: { y: 2.24, size: 1.02, yaw: 0 },
  glasses: { y: 2.26, size: 1.2, yaw: 0.35 },
  ear: { y: 2.3, size: 1.2, yaw: 1.05 },
  blade: { y: 0.42, size: 1.35, yaw: 0.6 },
  hat: { y: 2.55, size: 2.1, yaw: 0.45 },
  top: { y: 1.45, size: 1.75, yaw: 0.35 },
  bottom: { y: 0.6, size: 1.45, yaw: 0.35 },
  shoes: { y: 0.2, size: 1.2, yaw: 0.6, above: 0.45 },
  socks: { y: 0.55, size: 1.3, yaw: 0.35 },
  back: { y: 1.4, size: 1.95, yaw: 2.5 },
  wings: { y: 1.75, size: 3.9, yaw: 2.7 },
  body: { y: 1.4, size: 3.1, yaw: 0.35 },
  suit: { y: 1.72, size: 3.75, yaw: 0.35 },
  pet: { y: 0.47, size: 1.35, yaw: 0.5 },
} as const satisfies Record<string, View>;

/** A model that is not a kid (a pet, a boat), made for one portrait. */
export interface Sitter {
  readonly root: Object3D;
  dispose(): void;
}

/** What a tile shows: the kid in `look` and `wearables`, or another model. */
export type Portrait = { readonly view: View } & (
  | { readonly look: CharacterLook; readonly wearables?: readonly Wearable[] }
  | { readonly id: string; readonly model: () => Promise<Sitter> }
);

/** Side of a portrait's canvas (px). */
export const PORTRAIT_PX = 192;
/** Time for portraits in one frame of the preview (ms). */
const SLICE_MS = 8;
const FOV = 28;

const keyOf = (p: Portrait): string => ('look' in p ? JSON.stringify([p.look, p.wearables?.map((w) => w.id)]) : p.id);

/** Paints tile pictures from the real models, a few per frame, on the preview's canvas just before it draws itself. */
export class Portraits {
  private readonly queue = new Map<HTMLCanvasElement, Portrait>();
  /** What each canvas shows, or waits for. */
  private readonly keys = new WeakMap<HTMLCanvasElement, string>();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  private readonly viewport = new Vector4();
  private kid: Avatar | null = null;
  private busy = false;
  private drawing = 0;
  private closed = false;

  /** `makeKid` is asked for once, with the first picture of a kid. */
  constructor(private readonly makeKid: () => Promise<Avatar>) {}

  /** The child's own drawing changed: its pictures are out of date. */
  redrawn(): void {
    this.drawing++;
  }

  /** Asks for `portrait` on `canvas`; the picture there stays until the new one is painted. */
  want(canvas: HTMLCanvasElement, portrait: Portrait): void {
    const key = keyOf(portrait) + ('look' in portrait && [portrait.look.print, portrait.look.back].some(isDrawnOn) ? this.drawing : '');
    if (this.keys.get(canvas) === key) return;
    this.keys.set(canvas, key);
    this.queue.set(canvas, portrait);
  }

  /** Forgets the canvases still waiting: their tiles are gone. */
  clear(): void {
    this.queue.clear();
  }

  /** Paints waiting portraits for one slice, with the lights of `scene` and the programs its kid has compiled. */
  paint(renderer: WebGLRenderer, scene: Scene): void {
    if (!this.queue.size || this.busy) return;
    const until = performance.now() + SLICE_MS;
    for (const [canvas, portrait] of this.queue) {
      if ('model' in portrait) {
        this.queue.delete(canvas);
        this.wait(this.paintModel(renderer, scene, portrait, canvas));
        return;
      }
      if (!this.kid) {
        this.wait(this.makeKid().then((kid) => (this.closed ? kid.dispose() : void (this.kid = kid))));
        return;
      }
      this.queue.delete(canvas);
      const mesh = this.kid.root.children.find((o): o is SkinnedMesh => (o as SkinnedMesh).isSkinnedMesh)!;
      mesh.geometry.dispose();
      mesh.geometry = buildGeometry(composeParts(portrait.look, portrait.wearables));
      mesh.frustumCulled = false;
      this.shoot(renderer, scene, this.kid.root, portrait.view, canvas);
      if (performance.now() > until) return;
    }
  }

  dispose(): void {
    this.closed = true;
    this.queue.clear();
    this.kid?.dispose();
    this.kid = null;
  }

  private wait(work: Promise<void>): void {
    this.busy = true;
    void work.catch((e: unknown) => console.error('mooblox: painting a tile failed', e)).finally(() => (this.busy = false));
  }

  private async paintModel(renderer: WebGLRenderer, scene: Scene, portrait: Extract<Portrait, { model: unknown }>, canvas: HTMLCanvasElement): Promise<void> {
    const sitter = await portrait.model();
    if (!this.closed) await renderer.compileAsync(sitter.root, this.camera, scene);
    if (!this.closed) this.shoot(renderer, scene, sitter.root, portrait.view, canvas);
    sitter.dispose();
  }

  /** Draws `root` alone in the canvas's lower left corner and copies it to `canvas`. */
  private shoot(renderer: WebGLRenderer, scene: Scene, root: Object3D, view: View, canvas: HTMLCanvasElement): void {
    const shown = scene.children.filter((o) => o.visible && !(o as Light).isLight);
    for (const o of shown) o.visible = false;
    const source = renderer.domElement;
    const side = Math.min(PORTRAIT_PX * 2, source.width, source.height);
    const away = view.size / 2 / Math.tan((FOV * Math.PI) / 360);
    this.camera.position.set(0, view.y + away * (view.above ?? 0.08), away);
    this.camera.lookAt(0, view.y, 0);
    root.rotation.y = view.yaw;
    scene.add(root);
    renderer.getViewport(this.viewport);
    renderer.setViewport(0, 0, side / renderer.getPixelRatio(), side / renderer.getPixelRatio());
    renderer.render(scene, this.camera);
    renderer.setViewport(this.viewport);
    root.removeFromParent();
    for (const o of shown) o.visible = true;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, source.height - side, side, side, 0, 0, canvas.width, canvas.height);
  }
}
