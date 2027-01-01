import { describe, expect, it } from 'vitest';
import { PORT_DRESS, portDress } from '../../src/travel/growing-port';

describe('voyage moments', () => {
  it('dresses the port in proportion to the course done', () => {
    expect(portDress(0)).toEqual({ pennants: 0, lanterns: 0 });
    expect(portDress(0.5)).toEqual({ pennants: PORT_DRESS.pennants, lanterns: PORT_DRESS.lanterns });
    expect(portDress(1)).toEqual({ pennants: PORT_DRESS.pennants * 2, lanterns: PORT_DRESS.lanterns * 2 });
    expect(portDress(3)).toEqual(portDress(1));
  });
});
