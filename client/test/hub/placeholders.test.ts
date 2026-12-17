import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { plan } from '../../src/hub/horizon-plan';
import { CUPS, flagColour, GOLD_FLAG, placeholderGeometry, Placeholders } from '../../src/hub/placeholders';

const mouth = { x: 0, z: 0, yaw: 0 };
const slots = plan(Array.from({ length: 12 }, (_, i) => ({ id: 70 + i })), mouth);

describe('placeholders', () => {
  it('is one instanced mesh with one stand-in per course', () => {
    const p = new Placeholders(slots, mouth);
    expect(p.count).toBe(12);
    expect(p.mesh.isInstancedMesh).toBe(true);
    expect(p.at(75)).toBe(slots[5]);
    expect(p.at(1)).toBeNull();
    p.dispose();
  });

  it('flies the course colour, grey when locked, gold when finished', () => {
    const p = new Placeholders(slots, mouth);
    p.set(new Map([
      [70, { colour: flagColour(0), state: 'open' }],
      [71, { colour: flagColour(1), state: 'locked' }],
      [72, { colour: flagColour(2), state: 'done' }],
    ]));
    expect(p.stateOf(70)).toBe('open');
    expect(p.flagOf(70)).toBe(flagColour(0));
    expect(p.stateOf(71)).toBe('locked');
    expect(p.stateOf(72)).toBe('done');
    expect(p.flagOf(72)).toBe(GOLD_FLAG);
    p.dispose();
  });

  it('holds two cups, a flag and the islet in one geometry', () => {
    const g = placeholderGeometry();
    const part = g.getAttribute('part');
    const kinds = new Set(Array.from(part.array as Float32Array));
    expect([...kinds].sort()).toEqual([0, 1, 2]);
    expect(CUPS).toBe(2);
    g.dispose();
  });

  it('lowers the lane to the mast tops and raises it again', () => {
    const p = new Placeholders(slots, mouth);
    const y = (i: number) => new Vector3().setFromMatrixPosition(((m) => (p.mesh.getMatrixAt(i, m), m))(new Matrix4())).y;
    const before = y(3);
    p.lower([slots[3]!.course]);
    for (let t = 0; t < 2; t += 0.1) p.update(0.1);
    expect(y(3)).toBeLessThan(before - 7);
    expect(y(4)).toBe(before);
    p.lower([]);
    for (let t = 0; t < 2; t += 0.1) p.update(0.1);
    expect(y(3)).toBe(before);
    p.dispose();
  });
});
