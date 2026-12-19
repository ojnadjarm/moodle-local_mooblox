import { describe, expect, it } from 'vitest';
import { placeLabels } from '../../src/sea/chart-plan';

describe('chart island labels (M18)', () => {
  it('keep off the level pill at the chart foot: a label under an island near the bottom moves above it', () => {
    const bounds = { x: 0, y: 0, w: 1000, h: 700 };
    const pill = { x: 380, y: 655, w: 200, h: 45 };
    const [b] = placeLabels([{ x: 525, y: 570, r: 60, w: 110, h: 30 }], bounds, 4, [], [pill]);
    const hit = b!.x < pill.x + pill.w && b!.x + b!.w > pill.x && b!.y < pill.y + pill.h && b!.y + b!.h > pill.y;
    expect(hit).toBe(false);
  });
});
