import { BufferAttribute, Color, Group, Matrix3, Mesh, Object3D, PlaneGeometry, TorusGeometry, Vector3, type BufferGeometry, type Material, type Texture } from 'three';
import { CompletionTracking, isDone, type Activity } from '../../domain/types';
import { SHADOW_TINT } from '../landmarks/shapes';
import type { Plot } from '../layout';
import { Palette, PurposeColor } from '../palette';
import { Surface } from '../surfaces';
import { Parts } from './parts';
import { PropColour as C, poly, roundedPanel, star } from './prop-shapes';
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
  /** A textured piece that moves along (drawn on its own). */
  readonly skin?: Object3D;
}

/** What a kind of activity looks like; local +z faces the arriving kid. */
export interface Model {
  readonly body: Parts;
  readonly movers: readonly Mover[];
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

/** The green flag with a star that rises beside a finished activity. */
const FLAG: Mover = {
  build: () => new Parts().box(0.12, 3.4, 0.12, C.cream, 0, 1.7, 0)
    .add(poly([[0.05, 3.36], [1.2, 3.36], [0.92, 3.02], [1.2, 2.68], [0.05, 2.68]], 0.07), Palette.green, 0, 0, 0)
    .add(star(0.23, 0.12), C.cream, 0.47, 3.02, 0),
  pose: (o, { done }) => {
    o.position.set(1.5, 0, -1.25);
    o.scale.setScalar(Math.max(0.001, done));
  },
};

/** An activity's model on its plot with its name plaque, padlock and finish flag. Its moving pieces are baked into the one body mesh while they rest. */
export class ActivityProp implements Prop {
  readonly activityId: number;
  readonly root = new Group();
  readonly detail = new Group();
  readonly sign: Texture;
  private readonly body: Mesh;
  private readonly movers: readonly { readonly mover: Mover; readonly mesh: Mesh; readonly start: number }[];
  /** Vertices of the body before its moving pieces. */
  private readonly head: number;
  private readonly lock: Mesh;
  private readonly signMaterial: Material;
  private current: PropState = { locked: false, done: null };
  private act: { near: number; done: number; t: number } = { near: 0, done: 0, t: 0 };
  private moving = false;

  constructor(
    readonly key: string,
    a: Activity,
    plot: Plot,
    private readonly ctx: PropContext,
    model: Model,
  ) {
    this.activityId = a.id;
    this.root.name = `prop-${a.id}`;
    this.root.position.set(plot.x, PAD_TOP, plot.z);
    this.root.rotation.y = plot.facing;
    this.root.scale.setScalar(SCALE);
    const colour = PurposeColor[a.purpose] ?? Palette.pink;
    model.body.add(roundedPanel(PLAQUE.w + 0.2, PLAQUE.h + 0.2, 0.14, 0.14), colour, 0, PLAQUE.y, PLAQUE.z, 0, PLAQUE.tilt);
    farSign(model.body, a, colour);

    const all = [...model.movers, FLAG].map((mover) => ({ mover, mesh: mover.build().mesh('prop-mover', ctx.kit.plastic) }));
    for (const { mover, mesh } of all) {
      mesh.visible = false;
      this.root.add(mesh);
      if (mover.skin) this.root.add(mover.skin);
    }
    this.head = model.body.vertices;
    let start = this.head;
    this.movers = all.map((m) => {
      const out = { ...m, start };
      start += m.mesh.geometry.getAttribute('position').count;
      model.body.add(m.mesh.geometry.clone(), null, 0, 0, 0);
      return out;
    });
    this.body = model.body.mesh('prop-body', ctx.kit.plastic);
    this.rest();
    finish(this.body.geometry);
    for (const m of this.movers) {
      for (const name of ['color', 'surface']) {
        const from = this.body.geometry.getAttribute(name);
        const n = m.mesh.geometry.getAttribute('position').count * from.itemSize;
        m.mesh.geometry.setAttribute(name, new BufferAttribute((from.array as Float32Array).slice(m.start * from.itemSize, m.start * from.itemSize + n), from.itemSize));
      }
    }
    this.root.add(this.body);

    this.sign = ctx.signs.paint(a);
    this.signMaterial = ctx.kit.textured(this.sign);
    const board = new Mesh(new PlaneGeometry(PLAQUE.w, PLAQUE.h), this.signMaterial);
    board.name = 'prop-sign';
    board.position.set(0, PLAQUE.y - FACE * Math.sin(PLAQUE.tilt), PLAQUE.z + FACE * Math.cos(PLAQUE.tilt));
    board.rotation.x = PLAQUE.tilt;
    this.lock = padlock(ctx.kit.plastic);
    this.lock.position.set(0, 1.5, 0.9);
    this.detail.add(board, this.lock);
    this.root.add(this.detail);

    this.update(a);
    this.act.done = this.current.done ? 1 : 0;
    this.rest();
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
      if (mover.skin) still(mover.pose, act, mover.skin);
    }
  }

  /** Swaps the moving pieces between their own meshes and the body's tail. */
  private show(moving: boolean): void {
    this.moving = moving;
    this.body.geometry.setDrawRange(0, moving ? this.head : Infinity);
    for (const { mesh } of this.movers) mesh.visible = moving;
  }

  /** Bakes the moving pieces into the body as they stand now: one draw again. */
  private rest(): void {
    const pos = this.body.geometry.getAttribute('position') as BufferAttribute;
    const nrm = this.body.geometry.getAttribute('normal') as BufferAttribute;
    const v = new Vector3();
    const turn = new Matrix3();
    for (const { mover, mesh, start } of this.movers) {
      const { matrix } = still(mover.pose, this.act, mesh);
      if (mover.skin) still(mover.pose, this.act, mover.skin);
      turn.getNormalMatrix(matrix);
      const from = mesh.geometry.getAttribute('position');
      const fromNormal = mesh.geometry.getAttribute('normal');
      for (let i = 0; i < from.count; i++) {
        pos.setXYZ(start + i, ...v.fromBufferAttribute(from, i).applyMatrix4(matrix).toArray());
        nrm.setXYZ(start + i, ...v.fromBufferAttribute(fromNormal, i).applyMatrix3(turn).normalize().toArray());
      }
    }
    pos.needsUpdate = nrm.needsUpdate = true;
    this.show(false);
  }

  dispose(): void {
    this.root.traverse((o) => (o as Mesh).geometry?.dispose());
    for (const { mover } of this.movers) ((mover.skin as Mesh | undefined)?.material as Material | undefined)?.dispose();
    this.signMaterial.dispose();
    this.ctx.signs.forget(this.sign);
  }
}

/** The name sign as it reads from afar, on the plaque behind the real one: white with the coloured tile and lines for the name. */
function farSign(body: Parts, a: Activity, colour: number): void {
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
}

const WOOD = [C.wood, C.woodShade].map((k) => new Color(k));
const ROCK = [C.rock, C.rockShade].map((k) => new Color(k));

/** Light in the colours (art bible 1.2): faces towards the kid warmer, the foot shaded; grain only on wood and stone. */
function finish(g: BufferGeometry): void {
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const shade = new Color(SHADOW_TINT);
  const c = new Color();
  const is = (list: readonly Color[]): boolean => list.some((k) => Math.abs(k.r - c.r) + Math.abs(k.g - c.g) + Math.abs(k.b - c.b) < 0.01);
  const surface = new Float32Array(col.count);
  for (let i = 0; i < col.count; i++) {
    c.fromBufferAttribute(col, i);
    surface[i] = is(WOOD) ? Surface.wood : is(ROCK) ? Surface.rock : Surface.metal;
    const k = FOOT.shade * (1 - Math.min(1, Math.max(0, pos.getY(i) / FOOT.height))) ** 2;
    const light = 1 + FRONT_LIGHT * Math.max(0, nrm.getZ(i));
    col.setXYZ(i, (c.r * (1 - k) + shade.r * k * 0.5) * light, (c.g * (1 - k) + shade.g * k * 0.5) * light, (c.b * (1 - k) + shade.b * k * 0.5) * light);
  }
  g.setAttribute('surface', new BufferAttribute(surface, 1));
}

/** A chunky gold padlock, shown on locked activities. */
function padlock(material: Material): Mesh {
  return new Parts()
    .box(0.7, 0.6, 0.3, Palette.gold, 0, 0, 0)
    .add(new TorusGeometry(0.22, 0.07, 8, 16, Math.PI), Palette.stoneDark, 0, 0.3, 0)
    .box(0.12, 0.22, 0.32, Palette.ink, 0, -0.02, 0)
    .mesh('prop-lock', material);
}
