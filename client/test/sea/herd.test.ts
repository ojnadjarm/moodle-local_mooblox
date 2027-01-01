import { BoxGeometry, Color, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Herd } from '../../src/sea/sea-life';

describe('Herd', () => {
  it('draws only the slots that show, in slot order, and nothing once none does', () => {
    const herd = new Herd(new BoxGeometry(), new MeshBasicMaterial(), 4);
    herd.commit();
    expect([herd.mesh.count, herd.mesh.visible]).toEqual([0, true]);
    (herd.mesh.onAfterRender as () => void)();
    herd.set(3, 30, 0, 0, 0);
    herd.set(1, 10, 0, 0, 0);
    herd.commit();
    const x = (i: number): number => {
      const m = new Matrix4();
      herd.mesh.getMatrixAt(i, m);
      return new Vector3().setFromMatrixPosition(m).x;
    };
    expect([herd.mesh.count, x(0), x(1)]).toEqual([2, 10, 30]);
    herd.hide(1);
    herd.hide(3);
    herd.commit();
    expect([herd.mesh.count, herd.mesh.visible]).toEqual([0, false]);
  });

  it('a slot keeps its colour when others before it are hidden', () => {
    const herd = new Herd(new BoxGeometry(), new MeshBasicMaterial(), 2);
    herd.tint(0, new Color(1, 0, 0));
    herd.tint(1, new Color(0, 0, 1));
    herd.set(1, 10, 0, 0, 0);
    herd.commit();
    expect([...herd.mesh.instanceColor!.array.slice(0, 3)]).toEqual([0, 0, 1]);
  });
});
