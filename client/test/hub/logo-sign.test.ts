import { describe, expect, it } from 'vitest';
import { Box3, type BufferAttribute } from 'three';
import { logoSignParts, type LogoSignDesign } from '../../src/hub/logo-sign';
import { CAMPUS } from '../../src/world/look';

describe('hub logo sign', () => {
  it.each<LogoSignDesign>(['gateway', 'board'])('%s: four feet on the ground round its own origin, letters high up', (design) => {
    const boxes = logoSignParts(CAMPUS.palette, design).map((g) => new Box3().setFromBufferAttribute(g.getAttribute('position') as BufferAttribute));
    const feet = boxes.filter((b) => b.min.y < 1);
    expect(feet.length).toBe(4);
    for (const b of feet) expect([Math.abs(b.min.z) < 1.5, Math.abs(b.max.z) < 1.5]).toEqual([true, true]);
    expect(boxes.filter((b) => b.min.y > 9).length).toBeGreaterThan(7);
  });
});
