import { BoxGeometry, CylinderGeometry } from 'three';
import { DECK_HALF, DECK_Y, paintPlace, WATER_Y, type District, type Placement, type TerrainPart } from '../world/dressing';
import type { LookPalette } from '../world/look';
import { JETTY, type Dock } from './sea-layout';

/** The bridge's own deck piece, its width and rail height (dressing.ts `bridge`). */
const PLANK = 'nature/bridge_center_wood';
const DECK_W = 3.2;
const PLANK_THICK = (0.3 * DECK_W) / 1;
const RAIL_H = 1;
const LAMP_H = 1.3;

/**
 * A jetty out of the bridge's kit pieces: planks from just inside the rim to the tip, rails both sides and across the tip,
 * posts on piers into the water, a lantern each side of the tip. Its own district (built and collided like an island's).
 */
export function jettyDistrict(d: Dock, p: Pick<LookPalette, 'wood' | 'woodDark'>): District {
  const dx = Math.sin(d.yaw);
  const dz = Math.cos(d.yaw);
  const a = -0.8;
  const b = JETTY;
  const pieces = Math.ceil((b - a) / (DECK_W - 0.2));
  const pitch = (b - a) / pieces;
  const placements: Placement[] = [];
  const terrain: TerrainPart[] = [];
  const at = (t: number, side: number) => ({ x: d.x + dx * t + dz * side, z: d.z + dz * t - dx * side });
  for (let k = 0; k < pieces; k++) {
    const c = at(a + pitch * (k + 0.5), 0);
    placements.push({ id: PLANK, x: c.x, y: DECK_Y - PLANK_THICK, z: c.z, yaw: d.yaw, height: 0, width: DECK_W, solid: true, detail: false });
  }
  const part = (g: BoxGeometry | CylinderGeometry, colour: number, x: number, y: number, z: number, yaw: number, solid: boolean): void => {
    terrain.push({ geometry: paintPlace(g, colour, x, y, z, yaw), solid, detail: false });
  };
  const ra = 0.2;
  const rb = b - 0.1;
  const off = DECK_HALF + 0.15;
  for (const side of [-1, 1]) {
    const mid = at((ra + rb) / 2, side * off);
    part(new BoxGeometry(0.16, 0.14, rb - ra), p.woodDark, mid.x, DECK_Y + RAIL_H, mid.z, d.yaw, true);
    for (const t of [ra, (ra + rb) / 2, rb]) {
      const q = at(t, side * off);
      part(new BoxGeometry(0.2, RAIL_H, 0.2), p.wood, q.x, DECK_Y + RAIL_H / 2, q.z, d.yaw, true);
      part(new CylinderGeometry(0.18, 0.22, -WATER_Y - 0.6, 7), p.woodDark, q.x, WATER_Y / 2 - 0.5, q.z, 0, false);
    }
    const lamp = at(rb, side * off);
    placements.push({ id: 'town/lantern', x: lamp.x, y: DECK_Y + RAIL_H + 0.05, z: lamp.z, yaw: d.yaw, height: LAMP_H, solid: false, detail: false });
  }
  const end = at(rb, 0);
  part(new BoxGeometry(off * 2, 0.14, 0.16), p.woodDark, end.x, DECK_Y + RAIL_H * 0.55, end.z, d.yaw, true);
  const centre = at((a + b) / 2, 0);
  return { island: { x: centre.x, z: centre.z, radius: (b - a) / 2 + 2 }, placements, terrain, glow: [], blockers: [] };
}
