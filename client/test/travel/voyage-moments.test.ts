import { describe, expect, it } from 'vitest';
import { local } from '../../src/hub/rainbow-arch-plan';
import { farBeamSpot } from '../../src/travel/far-beam';
import { PORT_DRESS, portDress } from '../../src/travel/growing-port';

describe('voyage moments', () => {
  it('stands the far lighthouse off the arch, never on it', () => {
    const arch = { course: 2, x: 40, z: 150, yaw: 2.9 };
    const far = local(arch, farBeamSpot(arch));
    expect(far.along).toBeLessThan(-100);
    expect(Math.abs(far.across)).toBeLessThan(1e-6);
  });

  it('dresses the port in proportion to the course done', () => {
    expect(portDress(0)).toEqual({ pennants: 0, lanterns: 0 });
    expect(portDress(0.5)).toEqual({ pennants: PORT_DRESS.pennants, lanterns: PORT_DRESS.lanterns });
    expect(portDress(1)).toEqual({ pennants: PORT_DRESS.pennants * 2, lanterns: PORT_DRESS.lanterns * 2 });
    expect(portDress(3)).toEqual(portDress(1));
  });
});
