import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHT, portalGeometry, portalLight, SWIRL, swirlColour } from '../../src/hub/portal';
import { INNER_R } from '../../src/hub/rainbow-arch-plan';

const arch = { course: 1, x: 0, z: 100, yaw: Math.PI };

describe('portal', () => {
  it('lights for a boat in front of the arch and lined up with it, the nearer the brighter', () => {
    const far = portalLight(arch, { x: 0, z: 100 - LIGHT.far - 5 });
    const mid = portalLight(arch, { x: 0, z: 100 - (LIGHT.far + LIGHT.near) / 2 });
    const near = portalLight(arch, { x: 0, z: 100 - LIGHT.near + 2 });
    expect(far).toBe(0);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(near).toBeCloseTo(1, 5);
  });

  it('stays dark for a boat behind the arch or well beside it', () => {
    expect(portalLight(arch, { x: 0, z: 110 })).toBe(0);
    expect(portalLight(arch, { x: INNER_R + 10, z: 80 })).toBe(0);
    expect(portalLight(arch, { x: INNER_R - 1, z: 80 })).toBeGreaterThan(0.9);
  });

  it('paints spiral arms in the band colours with light between them, all light at the middle', () => {
    const c = new Color();
    const rims = new Set<string>();
    for (let u = 0; u < 1; u += 0.01) rims.add(swirlColour(u, 0.95, 0, c).getHexString());
    expect(rims.size).toBeGreaterThanOrEqual(SWIRL.arms + 1);
    const middle = swirlColour(0.3, 0, 0, c);
    expect(Math.min(middle.r, middle.g, middle.b)).toBeGreaterThan(0.75);
  });

  it('turns with time', () => {
    const a = swirlColour(0.2, 0.8, 0).getHexString();
    const b = swirlColour(0.2, 0.8, 0.5).getHexString();
    expect(a).not.toBe(b);
  });
});

describe('the swirl and the arch halo (T2764)', () => {
  it("stands in front of the halo's plane (z 0), so its rim never fights the halo for depth", () => {
    const z = portalGeometry().getAttribute('position');
    for (let i = 0; i < z.count; i++) expect(z.getZ(i)).toBeGreaterThanOrEqual(0.05);
  });
});
