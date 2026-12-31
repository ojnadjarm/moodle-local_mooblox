import { Box3, Texture, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/get_world_demo.json';
import { toWorld } from '../../../src/domain/mapper';
import { CompletionState, CompletionTracking, type Activity } from '../../../src/domain/types';
import { IslandLayout } from '../../../src/world/island-layout';
import { MaterialKit } from '../../../src/world/material-kit';
import { createProp } from '../../../src/world/props/catalog';
import { MODELS } from '../../../src/world/props/models';
import type { Prop, PropContext } from '../../../src/world/props/prop';
import { PropsLayer } from '../../../src/world/props/props-layer';

const world = toWorld(fixture);
const layout = new IslandLayout().layout(world);
const plot = layout.zones[1]!.plots[0]!;
const ctx: PropContext = { kit: new MaterialKit('low'), signs: { paint: () => new Texture(), coin: () => new Texture(), want: () => undefined, release: () => undefined, forget: () => undefined } };
const base = world.sections[1]!.activities[0]!;
const activity = (over: Partial<Activity>): Activity => ({ ...base, media: null, ...over });
const done = (a: Activity): Activity => ({ ...a, completion: { ...a.completion, state: CompletionState.Complete } });
const body = (p: Prop) => p.root.getObjectByName('prop-body') as Mesh;
const movers = (p: Prop): Object3D[] => p.root.children.filter((o) => o.name === 'prop-mover');
const run = (p: Prop, near: boolean, seconds: number, calm = false): void => {
  for (let i = 0; i < seconds * 30; i++) p.play(near, 1 / 30, calm);
};
const KINDS = [...Object.keys(MODELS), 'mysterymod'];

describe('activity props', () => {
  it('builds every kind inside its plot, one draw at rest, within its triangle budget', () => {
    let total = 0;
    for (const modname of KINDS) {
      const prop = createProp(activity({ modname }), { ...plot, x: 0, z: 0, facing: 0 }, ctx);
      const tris = body(prop).geometry.drawRange.count / 3;
      total += tris;
      expect(tris, modname).toBeLessThanOrEqual(2200);
      expect(movers(prop).some((m) => m.visible), modname).toBe(false);
      prop.root.updateMatrixWorld(true);
      const box = new Box3().setFromObject(body(prop));
      expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), modname).toBeLessThanOrEqual(plot.radius + 0.35);
      expect(box.max.y, modname).toBeGreaterThan(3);
    }
    expect(total / KINDS.length).toBeLessThanOrEqual(1200);
  });

  it('stays low enough, waiting or finished, for the face of the stone animal behind it', () => {
    for (const modname of KINDS) for (const a of [activity({ modname }), done(activity({ modname }))]) {
      const g = body(createProp(a, plot, ctx)).geometry;
      const y = g.getAttribute('position');
      let top = 0;
      for (let i = 0; i < g.drawRange.count; i++) top = Math.max(top, y.getY(i));
      expect(top, modname).toBeLessThanOrEqual(3.5);
    }
  });

  it('stands on its plot facing as told, and shows its padlock only when locked', () => {
    const open = createProp(base, plot, ctx);
    expect([open.root.position.x, open.root.position.z, open.root.rotation.y]).toEqual([plot.x, plot.z, plot.facing]);
    expect(open.state).toEqual({ locked: false, done: false });
    expect(open.root.getObjectByName('prop-lock')!.visible).toBe(false);
    const locked = createProp(activity({ available: false }), plot, ctx);
    expect(locked.state.locked).toBe(true);
    expect(locked.root.getObjectByName('prop-lock')!.visible).toBe(true);
    open.update(activity({ completion: { tracking: CompletionTracking.None, state: CompletionState.Incomplete, automatic: false } }));
    expect(open.state.done).toBeNull();
  });

  it('moves while a kid stands at it and comes to rest where it was', () => {
    for (const modname of KINDS) {
      const prop = createProp(activity({ modname }), plot, ctx);
      const before = Array.from(body(prop).geometry.getAttribute('position').array);
      const drawn = body(prop).geometry.drawRange.count;
      run(prop, true, 1);
      expect(movers(prop).every((m) => m.visible), modname).toBe(true);
      expect(body(prop).geometry.drawRange.count, modname).toBeLessThan(drawn);
      run(prop, false, 3);
      expect(movers(prop).some((m) => m.visible), modname).toBe(false);
      expect(body(prop).geometry.drawRange.count, modname).toBe(drawn);
      expect(Array.from(body(prop).geometry.getAttribute('position').array), modname).toEqual(before);
    }
  });

  it('stays still when locked, and for kids who ask for less motion', () => {
    const locked = createProp(activity({ available: false }), plot, ctx);
    run(locked, true, 1);
    const calm = createProp(base, plot, ctx);
    run(calm, true, 1, true);
    for (const p of [locked, calm]) expect(movers(p).some((m) => m.visible)).toBe(false);
  });

  it('plays its finish in place and ends as a prop built finished', () => {
    for (const modname of KINDS) {
      const a = activity({ modname });
      const prop = createProp(a, plot, ctx);
      const parts = [...prop.root.children];
      const rest = Array.from(body(prop).geometry.getAttribute('position').array);
      prop.update(done(a));
      run(prop, false, 0.5);
      expect(movers(prop).every((m) => m.visible), modname).toBe(true);
      run(prop, false, 3);
      expect(prop.root.children, modname).toEqual(parts);
      const end = Array.from(body(prop).geometry.getAttribute('position').array);
      expect(end, modname).not.toEqual(rest);
      expect(end, modname).toEqual(Array.from(body(createProp(done(a), plot, ctx)).geometry.getAttribute('position').array));
    }
  });
});

describe('PropsLayer in a course', () => {
  it('builds one prop per plot and updates them from a new world', () => {
    const props = new PropsLayer(createProp, ctx).build(world, layout);
    expect(props.all).toHaveLength(layout.zones.flatMap((z) => z.plots).length);
    const all = { ...world, sections: world.sections.map((s) => ({ ...s, activities: s.activities.map(done) })) };
    const wasOpen = props.all.filter((p) => p.state.done === false);
    const finished = props.update(all);
    expect(props.get(base.id)!.state.done).toBe(true);
    expect(finished.length).toBeGreaterThan(0);
    expect(finished).toEqual(wasOpen.filter((p) => p.state.done === true));
    expect(props.update(all)).toEqual([]);
  });

  it('moves only the prop the player stands at', () => {
    const props = new PropsLayer(createProp, ctx).build(world, layout);
    const near = props.all.find((p) => !p.state.locked)!;
    for (let i = 0; i < 30; i++) props.play(near.activityId, 1 / 30);
    expect(props.all.filter((p) => movers(p).some((m) => m.visible))).toEqual([near]);
  });
});
