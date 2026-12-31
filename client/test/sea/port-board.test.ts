import { describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import { ARCH, portArt } from '../../src/sea/port-art';
import { portPoint } from '../../src/sea/ports';
import { DECK_Y } from '../../src/world/dressing';
import { CAMPUS } from '../../src/world/look';

const harbour = { x: 10, z: -4, yaw: 0.6, island: 0, big: false, radius: 30, kind: 'walled' } as unknown as Parameters<typeof portArt>[0];

/** Pieces of a port's arch at its name board's height (the board frame, its rope ties and hangers). */
const atBoard = (board: boolean): number =>
  portArt(harbour, CAMPUS.palette, board).district.terrain.filter((t) => {
    const b = new Box3().setFromBufferAttribute(t.geometry.getAttribute('position') as never);
    const c = b.getCenter(b.min.clone());
    const arch = portPoint(harbour, 0.15, 0);
    return Math.hypot(c.x - arch.x, c.z - arch.z) < ARCH.board.w / 2 && b.min.y >= DECK_Y + ARCH.board.y - ARCH.board.h / 2 - 0.1 && b.max.y <= DECK_Y + ARCH.beam;
  }).length;

describe('the port arch name board (T2812)', () => {
  it('hangs on every arch by default, and not at all on the course main island (its name is on the gateway)', () => {
    expect(atBoard(true)).toBeGreaterThan(0);
    expect(atBoard(false)).toBe(0);
  });
});
