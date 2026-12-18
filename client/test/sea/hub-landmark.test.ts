import { describe, expect, it } from 'vitest';
import { SEA_POLICY, SeaStreamer } from '../../src/sea/sea-streamer';

describe('the hub island is a landmark from anywhere in the World (T2769 item 6)', () => {
  const islands = [{ x: 0, z: 0, radius: 60 }];

  it('far out at sea it stays built (metric 0) and drawn even fully hazed', () => {
    const s = new SeaStreamer(islands, SEA_POLICY['medium']!, 0);
    s.update(0, 900, true);
    expect(s.metric(null, 0, 0, 900)).toBe(0);
    expect(s.shows(0, true, 1).on).toBe(true);
  });

  it('a course sea keeps none: its far islands stream out and hide in the haze', () => {
    const s = new SeaStreamer(islands, SEA_POLICY['medium']!);
    s.update(0, 900, true);
    expect(s.metric(null, 0, 0, 900)).toBeGreaterThan(SEA_POLICY['medium']!.drop);
    expect(s.shows(0, true, 1).on).toBe(false);
  });
});
