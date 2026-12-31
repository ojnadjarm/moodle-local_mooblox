import { describe, expect, it } from 'vitest';
import { HallwayLog } from '../../src/world/hallway';

describe('HallwayLog', () => {
  it('times background builds from their first slice and counts inline builds and switch-ons under POP_FOG as pops', () => {
    const log = new HallwayLog();
    log.step(3, 100);
    log.step(3, 150);
    log.ready(3, 900);
    log.show(3, 1000, 0.95);
    log.show(4, 1100, 0.2);
    log.inline(5, 1200, 40);
    expect(log.summary()).toEqual({ builds: 1, worstBuildMs: 800, inline: 1, pops: 2 });
  });
});
