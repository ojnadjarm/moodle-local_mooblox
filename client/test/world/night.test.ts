import { BoxGeometry, Color } from 'three';
import { describe, expect, it } from 'vitest';
import { discHeight, NIGHT_NOW } from '../../src/world/climate-look';
import { lampsIn, NightLamps, plotLamp, withNight, type Lamp } from '../../src/world/night';
import { PropColour } from '../../src/world/props/prop-shapes';
import { MaterialKit } from '../../src/world/material-kit';
import { painted } from '../../src/world/loft';

const box = (colour: number, x: number, z = 0): ReturnType<typeof painted> => {
  const p = [...new BoxGeometry(0.3, 0.3, 0.3).toNonIndexed().translate(x, 2, z).getAttribute('position').array];
  const g = painted(p, p);
  const c = new Color(colour);
  const a = g.getAttribute('color');
  for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b);
  return g;
};
/** What a material reads: the lamps that shine, as [x, z, red]. */
const shining = (): [number, number, number][] => {
  const m = new MaterialKit('low').bare;
  withNight(m);
  const shader = { uniforms: {} as Record<string, { value: never }>, vertexShader: '', fragmentShader: '' };
  m.onBeforeCompile(shader as never, null as never);
  const [at, lit, n] = ['uLampAt', 'uLampLit', 'uLampN'].map((k) => shader.uniforms[k]!.value) as unknown as [Float32Array, Float32Array, number];
  return Array.from({ length: n }, (_, i) => [at[i * 4]!, at[i * 4 + 2]!, lit[i * 4]!]);
};
const dusk = (on: number): void => void NIGHT_NOW.value.set(on, on, on, on);

describe('the lamps of the night', () => {
  it('finds what wears the lamp colour, panes close together as one light', () => {
    const lamps = lampsIn([box(PropColour.lamp, 0), box(PropColour.lamp, 1), box(PropColour.lamp, 9), box(PropColour.cream, 20)]);
    expect(lamps.map((l) => Math.round(l.x * 2) / 2)).toEqual([0.5, 9]);
  });

  it('shines only from dusk on, every activity near before any lantern', () => {
    const lamps = new NightLamps(true);
    const lantern = (x: number): Lamp => ({ x, y: 2, z: 0, reach: 5, light: [1, 1, 1] });
    lamps.set('lanterns', Array.from({ length: 30 }, (_, i) => lantern(3 + i * 0.1)));
    lamps.set('plots', [0, 1, 2, 3].map((k) => plotLamp(-10, 0, k * 3, 0)));
    dusk(0);
    lamps.update(0, 0);
    expect(shining()).toHaveLength(0);
    dusk(1);
    lamps.update(0, 0);
    expect(shining()).toHaveLength(10);
    expect(shining().filter(([x]) => x < 0)).toHaveLength(4);
  });

  it('lets a lamp come and go by degrees as the child walks', () => {
    const lamps = new NightLamps(true);
    lamps.set('row', Array.from({ length: 60 }, (_, i): Lamp => ({ x: i * 3, y: 2, z: 0, reach: 5, light: [1, 1, 1] })));
    dusk(1);
    let was = new Map<number, number>();
    for (let x = 60; x < 110; x += 0.05) {
      lamps.update(x, 0);
      const now = new Map(shining().map(([at, , k]) => [at, k]));
      if (was.size) for (const at of new Set([...was.keys(), ...now.keys()])) expect(Math.abs((now.get(at) ?? 0) - (was.get(at) ?? 0))).toBeLessThan(0.05);
      was = now;
    }
  });

  it('has the sun set before the moon comes up in its place', () => {
    expect(discHeight(0)).toBeCloseTo(discHeight(1));
    expect(discHeight(0.5)).toBeLessThan(-0.05);
  });
});
