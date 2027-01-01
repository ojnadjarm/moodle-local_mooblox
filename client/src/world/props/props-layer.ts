import { Group, type Object3D } from 'three';
import type { Activity, WorldData } from '../../domain/types';
import type { WorldLayout } from '../layout';
import type { CreateProp, Prop, PropContext } from './prop';

/** Metres before it shows a sign is wanted (painted ahead of the walk), and metres of walk it fades in over. */
const SIGN_AHEAD = 15;
const SIGN_FADE = 5;
/** Metres from the camera a prop's fine detail shows: with the kid standing at it, and a few steps before. */
const FINE = 18;

/** Every activity's prop on its plot; keeps them in step with the course. */
export class PropsLayer {
  readonly group = new Group();
  private readonly props = new Map<number, Prop>();
  private readonly motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  constructor(
    private readonly create: CreateProp,
    private readonly ctx: PropContext,
  ) {
    this.group.name = 'props';
    // Hidden props are not drawn: the per-frame matrix pass skips them (a big course has thousands of prop parts).
    const shown: Object3D[] = [];
    const update = this.group.updateMatrixWorld.bind(this.group);
    this.group.updateMatrixWorld = (force?: boolean) => {
      const all = this.group.children;
      shown.length = 0;
      for (const c of all) if (c.visible) shown.push(c);
      this.group.children = shown;
      try {
        update(force);
      } finally {
        this.group.children = all;
      }
    };
  }

  build(world: WorldData, layout: WorldLayout): this {
    const activities = activityMap(world);
    for (const plot of layout.zones.flatMap((z) => z.plots)) {
      const a = activities.get(plot.activityId);
      if (a) {
        const prop = this.create(a, plot, this.ctx);
        this.props.set(a.id, prop);
        this.group.add(prop.root);
      }
    }
    return this;
  }

  /** Brings the props in step with `layout` in place: a prop goes with its plot or moves with it, a new plot gets its prop. */
  sync(world: WorldData, layout: WorldLayout): void {
    const activities = activityMap(world);
    const plots = new Map(layout.zones.flatMap((z) => z.plots).map((p) => [p.activityId, p]));
    for (const [id, prop] of this.props) {
      const p = plots.get(id);
      if (p && activities.has(id)) {
        prop.root.position.setX(p.x).setZ(p.z);
        prop.root.rotation.y = p.facing;
        continue;
      }
      prop.root.removeFromParent();
      prop.dispose();
      this.props.delete(id);
    }
    for (const plot of plots.values()) {
      const a = activities.get(plot.activityId);
      if (!a || this.props.has(a.id)) continue;
      const prop = this.create(a, plot, this.ctx);
      this.props.set(a.id, prop);
      this.group.add(prop.root);
    }
  }

  get(activityId: number): Prop | undefined {
    return this.props.get(activityId);
  }

  get all(): readonly Prop[] {
    return [...this.props.values()];
  }

  /**
   * Distance LOD for large courses: past `near` a prop drops its padlock, past `sign` its name, past `far` it is hidden and its
   * coloured pad stands in. Courses with up to `keep` props always show everything. A sign is painted from `SIGN_AHEAD` m
   * before it shows and freed past twice that.
   */
  cull(x: number, z: number, near: number, sign: number, far: number, keep: number): void {
    const all = this.props.size <= keep;
    for (const prop of this.props.values()) {
      const dx = prop.root.position.x - x;
      const dz = prop.root.position.z - z;
      const d = Math.sqrt(dx * dx + dz * dz);
      prop.root.visible = all || d < far;
      prop.detail.visible = all || d < near;
      if (prop.fine) prop.fine.visible = d < FINE;
      if (!prop.sign) continue;
      prop.showSign?.(all ? 1 : Math.min(1, Math.max(0, (sign - d) / SIGN_FADE)));
      if (all || d < sign + SIGN_AHEAD) this.ctx.signs.want(prop.sign);
      else if (d > sign + SIGN_AHEAD * 2) this.ctx.signs.release(prop.sign);
    }
  }

  /** Moves the prop the player stands at (`near`) and any whose activity was just finished; the rest stay still. */
  play(near: number | null, dt: number): void {
    const calm = this.motion?.matches ?? false;
    for (const prop of this.props.values()) prop.play(prop.activityId === near, dt, calm);
  }

  /** Re-reads availability and completion of every prop from a fresh world; returns the props that just became done. */
  update(world: WorldData): Prop[] {
    const activities = activityMap(world);
    const done: Prop[] = [];
    for (const [id, prop] of this.props) {
      const a = activities.get(id);
      if (a) {
        const before = prop.state;
        prop.update(a);
        if (before.done === false && prop.state.done === true) done.push(prop);
      }
    }
    return done;
  }
}

function activityMap(world: WorldData): Map<number, Activity> {
  return new Map(world.sections.flatMap((s) => s.activities).map((a) => [a.id, a]));
}
