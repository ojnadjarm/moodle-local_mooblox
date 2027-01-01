import { Group, Object3D, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { PropsLayer } from '../../../src/world/props/props-layer';
import type { CreateProp, Prop, PropContext } from '../../../src/world/props/prop';

describe('PropsLayer', () => {
  it('updates the matrices of shown props only, and keeps every prop in the group', () => {
    const layer = new PropsLayer(null as unknown as CreateProp, null as unknown as PropContext);
    const shown = new Object3D();
    const hidden = new Object3D();
    hidden.visible = false;
    shown.position.x = 3;
    hidden.position.x = 5;
    layer.group.add(shown, hidden);
    layer.group.updateMatrixWorld();
    expect(shown.matrixWorld.elements[12]).toBe(3);
    expect(hidden.matrixWorld.elements[12]).toBe(0);
    expect(layer.group.children).toEqual([shown, hidden]);
  });

  it('wants a sign from 15 m before it shows and releases it past twice that', () => {
    const wanted: number[] = [];
    const released: number[] = [];
    const textures = [new Texture(), new Texture(), new Texture()];
    const signs = { paint: () => new Texture(), want: (t: Texture) => wanted.push(textures.indexOf(t)), release: (t: Texture) => released.push(textures.indexOf(t)), forget: () => undefined };
    const prop = (id: number): Prop => ({ activityId: id, key: 'k', root: new Group(), detail: new Group(), sign: textures[id]!, state: { locked: false, done: null }, update() {}, play() {}, dispose() {} });
    const create = ((a: { id: number }, plot: { x: number; z: number }) => {
      const p = prop(a.id);
      p.root.position.set(plot.x, 0, plot.z);
      return p;
    }) as unknown as CreateProp;
    const layer = new PropsLayer(create, { kit: null, signs } as unknown as PropContext);
    const plots = [0, 40, 70].map((x, id) => ({ x, z: 0, activityId: id }));
    const world = { sections: [{ activities: plots.map((p) => ({ id: p.activityId })) }] };
    layer.build(world as never, { zones: [{ plots }] } as never);
    layer.cull(0, 0, 20, 30, 70, 0);
    expect(wanted).toEqual([0, 1]);
    expect(released).toEqual([2]);
  });

  it('fades the name in over the walk, past where the padlock shows', () => {
    const shares: number[] = [];
    const root = new Group();
    const detail = new Group();
    const create = (() => ({ activityId: 0, key: 'k', root, detail, sign: new Texture(), showSign: (s: number) => shares.push(s), state: { locked: false, done: null }, update() {}, play() {}, dispose() {} })) as unknown as CreateProp;
    const layer = new PropsLayer(create, { kit: null, signs: { want: () => undefined, release: () => undefined } } as unknown as PropContext);
    layer.build({ sections: [{ activities: [{ id: 0 }] }] } as never, { zones: [{ plots: [{ x: 0, z: 0, activityId: 0 }] }] } as never);
    for (const d of [41, 37.5, 31]) layer.cull(d, 0, 20, 40, 50, 0);
    expect(shares).toEqual([0, 0.5, 1]);
    expect(detail.visible).toBe(false);
  });
});
