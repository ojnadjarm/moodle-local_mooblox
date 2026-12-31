import { describe, expect, it } from 'vitest';
import type { Dressing } from '../../src/world/dressing';
import type { WorldLayout } from '../../src/world/layout';
import { WalkGrid } from '../../src/world/walk-grid';
import { walkPath } from '../../src/world/walk-tour';

describe('a walk from inside a solid margin', () => {
  it('starts from the nearest walkable cell instead of failing (a kid standing at a hub fixture, T2789)', () => {
    const layout = { hubs: [{ x: 0, z: 0, radius: 36 }], zones: [], spawn: { x: 0, z: 0 } } as unknown as WorldLayout;
    const grid = new WalkGrid(layout, { bridges: [], obstacles: [{ x: 10, z: 0, r: 2 }] } as unknown as Dressing);
    const from = { x: 11.5, z: 0 };
    expect(grid.grid[grid.cell(from.x, from.z)]).toBe(0);
    const path = walkPath(grid, from, [{ x: 30, z: 0 }]);
    expect(path.at(-1)).toMatchObject({ x: 30, z: 0 });
  });
});
