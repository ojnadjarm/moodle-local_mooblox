import { BufferAttribute, BufferGeometry, Color, Group, Matrix3, Matrix4, Mesh, Object3D, PlaneGeometry, TorusGeometry, Vector3, type Material, type Texture } from 'three';
import { CompletionTracking, isDone, type Activity } from '../../domain/types';
import { SHADOW_TINT } from '../landmarks/shapes';
import type { Plot } from '../layout';
import { Palette, PurposeColor } from '../palette';
import { Surface } from '../surfaces';
import { bar, dot, nails, pole } from './craft';
import { Parts } from './parts';
import { PropColour as C, ball, poly, roundedPanel, star } from './prop-shapes';
import type { Prop, PropContext, PropState } from './prop';
import { SIGN_ASPECT } from './sign-painter';

/** Top of the plot pad the props stand on. */
export const PAD_TOP = 0.3;

/** What moves a prop: how much the player stands at it (0-1), how far its activity is finished (0-1), and the seconds it has been stood at. */
export interface Act {
  readonly near: number;
  readonly done: number;
  readonly t: number;
}

/** A piece that moves, built round its own pivot; with `near` 0 its pose may only depend on `done`. */
export interface Mover {
  readonly build: () => Parts;
  readonly pose: (o: Object3D, act: Act) => void;
  /** Whether the prop's textured piece (a coin's icon) moves along with it. */
  readonly skinned?: boolean;
}

/** What a kind of activity looks like; local +z faces the arriving kid. `fine` is what only shows from close by. */
export interface Model {
  readonly body: Parts;
  readonly fine: Parts;
  readonly movers: readonly Mover[];
}

/** A model made and lit once, for every prop of its kind and colour. */
export interface Cast {
  readonly body: BufferGeometry;
  readonly fine: BufferGeometry;
  readonly movers: readonly { readonly mover: Mover; readonly geometry: BufferGeometry }[];
}

/** Size of a prop against its model, and the name plaque: its board, spot and lean, so it reads from a kid's eye height. */
const SCALE = 1.2;
const PLAQUE = { w: 0.74 * SIGN_ASPECT, h: 0.74, y: 0.36, z: 1.6, tilt: -0.8 } as const;
/** How fast a prop answers the player (per second), and seconds its finish plays. */
const NEAR_RATE = 5;
const FINISH_S = 1.8;
/** Shade baked at a prop's foot (m up) and the light baked on faces towards the kid. */
const FOOT = { height: 1.1, shade: 0.34 } as const;
const FRONT_LIGHT = 0.3;
/** How far (m) before the plaque's middle the sign seen from afar lies; the painted one covers it from just before. */
const FAR_SIGN = 0.09;
const FACE = 0.125;

const still = (p: Mover['pose'], act: Act, o: Object3D): Object3D => {
  o.position.set(0, 0, 0);
  o.rotation.set(0, 0, 0);
  o.scale.set(1, 1, 1);
  p(o, act);
  o.updateMatrix();
  return o;
};

/** The green flag with a star that rises beside a finished activity, its cloth in two folds. */
const FLAG: Mover = {
  build: () => new Parts().add(pole(0.07, 3.0), null, 0, 1.5, 0).add(ball(0.12, 0), C.sun, 0, 3.05, 0)
    .add(poly([[0.05, 2.94], [0.62, 2.94], [0.62, 2.24], [0.05, 2.24]], 0.07), Palette.green, 0, 0, 0)
    .add(poly([[0, 0.7], [0.56, 0.7], [0.3, 0.35], [0.56, 0], [0, 0]], 0.07), 0x25973c, 0.61, 2.24, 0, -0.25)
    .add(star(0.2, 0.1), C.cream, 0.36, 2.59, 0),
  pose: (o, { done }) => {
    o.position.set(1.5, 0, -1.25);
    o.scale.setScalar(Math.max(NONE, done));
  },
};
/** The scale of a piece that is not there now: it is not drawn. */
const NONE = 0.001;

/** Makes a model with its plaque, light and grain baked in. */
export function cast(model: Model, colour: number): Cast {
  const { body, fine } = model;
  const { w, h, y, z, tilt } = PLAQUE;
  body.add(roundedPanel(w + 0.2, h + 0.2, 0.14, 0.14), colour, 0, y, z, 0, tilt);
  for (const s of [-1, 1]) {
    body.add(bar(0.09, 0.42, C.cream, 6), null, s * w * 0.36, 0.2, z - 0.2);
    const pins = new Parts();
    nails(pins, [[s * (w / 2 + 0.03), h / 2 + 0.03, 0.07], [s * (w / 2 + 0.03), -h / 2 - 0.03, 0.07]], 0.045, C.sun);
    fine.append(pins, 0, y, z, 0, tilt);
  }
  const o = new Object3D();
  return {
    body: finish(body.geometry()),
    fine: finish(fine.geometry()),
    movers: [...model.movers, FLAG].map((mover) => ({ mover, geometry: finish(mover.build().geometry(), still(mover.pose, REST, o).matrix) })),
  };
}
const REST: Act = { near: 0, done: 0, t: 0 };

/** An activity's model on its plot with its name plaque, padlock and finish flag. Its moving pieces are baked into the one body mesh while they rest. */
export class ActivityProp implements Prop {
  readonly activityId: number;
  readonly root = new Group();
  readonly detail = new Group();
  readonly fine: Mesh;
  readonly sign: Texture;
  private readonly body: Mesh;
  private readonly movers: readonly { readonly mover: Mover; readonly mesh: Mesh }[];
  /** Vertices of the body before its moving pieces. */
  private readonly head: number;
  private readonly lock: Mesh;
  private readonly board: Mesh;
  private readonly signMaterial: Material;
  private current: PropState = { locked: false, done: null };
  private act: { near: number; done: number; t: number } = { near: 0, done: 0, t: 0 };
  private moving = false;

  constructor(
    readonly key: string,
    a: Activity,
    plot: Plot,
    private readonly ctx: PropContext,
    model: Cast,
    private readonly skin: Mesh | null = null,
  ) {
    this.activityId = a.id;
    this.root.name = `prop-${a.id}`;
    this.root.position.set(plot.x, PAD_TOP, plot.z);
    this.root.rotation.y = plot.facing;
    this.root.scale.setScalar(SCALE);

    this.movers = model.movers.map(({ mover, geometry }) => ({ mover, mesh: this.mesh('prop-mover', geometry) }));
    if (skin) this.root.add(skin);
    const base = [model.body, farSign(a, PurposeColor[a.purpose] ?? Palette.pink)];
    this.head = base.reduce((n, g) => n + g.getAttribute('position').count, 0);
    this.body = this.mesh('prop-body', joined([...base, ...model.movers.map((m) => m.geometry)]));
    base[1]!.dispose();
    this.fine = this.mesh('prop-fine', model.fine);
    this.fine.castShadow = false;

    this.sign = ctx.signs.paint(a);
    this.signMaterial = ctx.kit.textured(this.sign);
    // Always see-through: a switch would compile another program on the walk.
    this.signMaterial.transparent = true;
    const board = this.board = new Mesh(new PlaneGeometry(PLAQUE.w, PLAQUE.h), this.signMaterial);
    board.name = 'prop-sign';
    board.position.set(0, PLAQUE.y - FACE * Math.sin(PLAQUE.tilt), PLAQUE.z + FACE * Math.cos(PLAQUE.tilt));
    board.rotation.x = PLAQUE.tilt;
    this.lock = padlock(ctx.kit.bare);
    this.lock.position.set(0, 1.5, 0.9);
    this.detail.add(this.lock);
    this.root.add(board, this.detail);

    this.update(a);
    this.act.done = this.current.done ? 1 : 0;
    this.rest();
  }

  showSign(share: number): void {
    this.board.visible = share > 0;
    this.signMaterial.opacity = share;
  }

  private mesh(name: string, geometry: BufferGeometry): Mesh {
    const m = new Mesh(geometry, this.ctx.kit.bare);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    return m;
  }

  get state(): PropState {
    return this.current;
  }

  update(a: Activity): void {
    const tracked = a.completion.tracking !== CompletionTracking.None;
    this.current = { locked: !a.available, done: tracked ? isDone(a.completion) : null };
    this.lock.visible = this.current.locked;
  }

  play(near: boolean, dt: number, calm: boolean): void {
    const act = this.act;
    const finished = this.current.done ? 1 : 0;
    const wanted = near && !calm && !this.current.locked ? 1 : 0;
    if (!this.moving && wanted === 0 && act.done === finished) return;
    act.near += (wanted - act.near) * (1 - Math.exp(-NEAR_RATE * dt));
    if (wanted === 0 && act.near < 0.01) act.near = 0;
    act.t = act.near === 0 ? 0 : act.t + dt;
    const step = calm ? 1 : dt / FINISH_S;
    act.done += Math.max(-step, Math.min(step, finished - act.done));
    if (act.near === 0 && act.done === finished) {
      this.rest();
      return;
    }
    if (!this.moving) this.show(true);
    for (const { mover, mesh } of this.movers) {
      still(mover.pose, act, mesh);
      if (mover.skinned && this.skin) still(mover.pose, act, this.skin);
    }
  }

  /** Swaps the moving pieces between their own meshes and the body's tail, of which `count` vertices show. */
  private show(moving: boolean, count = this.head): void {
    this.moving = moving;
    this.body.geometry.setDrawRange(0, count);
    for (const { mesh } of this.movers) mesh.visible = moving;
  }

  /** Bakes the moving pieces into the body as they stand now: one draw again. Those that are not there now go last and are not drawn. */
  private rest(): void {
    const g = this.body.geometry;
    const [pos, nrm, col, sur] = LAYERS.map((name) => g.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute];
    const v = new Vector3();
    const turn = new Matrix3();
    let at = this.head;
    let seen = at;
    for (const { mover, mesh } of this.movers) {
      still(mover.pose, this.act, mesh);
      if (mover.skinned && this.skin) still(mover.pose, this.act, this.skin);
    }
    for (const there of [true, false]) {
      for (const { mesh } of this.movers) {
        if (mesh.scale.x > NONE !== there) continue;
        turn.getNormalMatrix(mesh.matrix);
        const [p, n, c, s] = LAYERS.map((name) => mesh.geometry.getAttribute(name)) as [BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute];
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix);
          pos.setXYZ(at + i, v.x, v.y, v.z);
          v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
          nrm.setXYZ(at + i, v.x, v.y, v.z);
        }
        (col.array as Float32Array).set(c.array, at * 3);
        (sur.array as Float32Array).set(s.array, at);
        at += p.count;
      }
      if (there) seen = at;
    }
    for (const a of [pos, nrm, col, sur]) a.needsUpdate = true;
    this.show(false, seen);
  }

  dispose(): void {
    // The cast's own pieces stay: other props of the kind still wear them.
    for (const o of [this.body, this.board, ...this.detail.children, ...(this.skin ? [this.skin] : [])]) (o as Mesh).geometry.dispose();
    (this.skin?.material as Material | undefined)?.dispose();
    this.signMaterial.dispose();
    this.ctx.signs.forget(this.sign);
  }
}

/** What a prop's geometry carries. */
const LAYERS = ['position', 'normal', 'color', 'surface'] as const;

/** Copies geometries one after another into one. */
function joined(list: readonly BufferGeometry[]): BufferGeometry {
  const out = new BufferGeometry();
  const count = list.reduce((n, g) => n + g.getAttribute('position').count, 0);
  for (const name of LAYERS) {
    const size = name === 'surface' ? 1 : 3;
    const all = new Float32Array(count * size);
    let at = 0;
    for (const g of list) {
      all.set(g.getAttribute(name).array, at);
      at += g.getAttribute(name).array.length;
    }
    out.setAttribute(name, new BufferAttribute(all, size));
  }
  return out;
}

/** The name sign as it reads from afar, on the plaque behind the real one: white with the coloured tile and lines for the name. */
function farSign(a: Activity, colour: number): BufferGeometry {
  const body = new Parts();
  const { w, h } = PLAQUE;
  const pad = h * 0.1;
  const tile = h - pad * 2;
  const left = -w / 2 + pad * 2 + tile;
  const room = w / 2 - pad - left;
  const lay = (x0: number, x1: number, y0: number, y1: number, out: number, c: number): void => {
    const g = new PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, out);
    body.add(g, c, 0, PLAQUE.y, PLAQUE.z, 0, PLAQUE.tilt);
  };
  lay(-w / 2, w / 2, -h / 2, h / 2, FAR_SIGN, Palette.white);
  lay(-w / 2 + pad, -w / 2 + pad + tile, -tile / 2, tile / 2, FAR_SIGN * 1.2, colour);
  const long = Math.min(2, a.name.length / 13);
  const lines = long > 1 ? [1, Math.max(0.35, long - 1)] : [Math.max(0.35, long)];
  lines.forEach((share, i) => {
    const y = (lines.length - 1) * h * 0.15 - i * h * 0.3;
    lay(left, left + room * share, y - h * 0.07, y + h * 0.07, FAR_SIGN * 1.2, Palette.ink);
  });
  return finish(body.geometry());
}

const WOOD = [C.wood, C.woodShade].map((k) => new Color(k));
const ROCK = [C.rock, C.rockShade].map((k) => new Color(k));

/** Light in the colours (art bible 1.2): faces towards the kid warmer, the foot shaded; grain only on wood, stone and cloth. A moving piece is lit where it rests (`at`). */
function finish(g: BufferGeometry, at = new Matrix4()): BufferGeometry {
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const own = g.getAttribute('surface');
  const shade = new Color(SHADOW_TINT);
  const c = new Color();
  const v = new Vector3();
  const turn = new Matrix3().getNormalMatrix(at);
  const is = (list: readonly Color[]): boolean => list.some((k) => Math.abs(k.r - c.r) + Math.abs(k.g - c.g) + Math.abs(k.b - c.b) < 0.01);
  const surface = new Float32Array(col.count);
  for (let i = 0; i < col.count; i++) {
    c.fromBufferAttribute(col, i);
    const tagged = own?.getX(i) ?? 0;
    surface[i] = tagged && tagged !== Surface.metal ? tagged : is(WOOD) ? Surface.wood : is(ROCK) ? Surface.rock : Surface.metal;
    const k = FOOT.shade * (1 - Math.min(1, Math.max(0, v.fromBufferAttribute(pos, i).applyMatrix4(at).y / FOOT.height))) ** 2;
    const light = 1 + FRONT_LIGHT * Math.max(0, v.fromBufferAttribute(nrm, i).applyMatrix3(turn).normalize().z);
    col.setXYZ(i, (c.r * (1 - k) + shade.r * k * 0.5) * light, (c.g * (1 - k) + shade.g * k * 0.5) * light, (c.b * (1 - k) + shade.b * k * 0.5) * light);
  }
  g.setAttribute('surface', new BufferAttribute(surface, 1));
  return g;
}

/** A chunky gold padlock, shown on locked activities. */
function padlock(material: Material): Mesh {
  const p = new Parts()
    .add(roundedPanel(0.74, 0.62, 0.32, 0.12), Palette.gold, 0, 0, 0)
    .add(new TorusGeometry(0.22, 0.07, 6, 12, Math.PI), Palette.stoneDark, 0, 0.3, 0)
    .add(dot(0.09), Palette.ink, 0, 0.05, 0.17)
    .flat(0.08, 0.22, Palette.ink, 0, -0.07, 0.17);
  nails(p, [[-0.27, 0.21, 0.16], [0.27, 0.21, 0.16], [-0.27, -0.21, 0.16], [0.27, -0.21, 0.16]], 0.04, C.brassShade);
  return p.mesh('prop-lock', material);
}
