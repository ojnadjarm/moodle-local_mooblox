import { Mesh, PerspectiveCamera, Vector3, type BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { hubIsland } from '../../src/hub/hub-island';
import { HUB_ISLAND_R, HUB_WORLD, hubSpots, shopDiscs, shopDoor, SHOPS } from '../../src/hub/hub-layout';
import { boardParts } from '../../src/hub/hub-scene';
import { BvhCollider } from '../../src/player/collider';
import { FollowCamera } from '../../src/player/follow-camera';
import { harbours, portPoint, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const canvas = { addEventListener: () => undefined, setPointerCapture: () => undefined } as unknown as HTMLElement;
const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
const port = harbours(layout, portSites(layout))[0]!;
const district = hubIsland().design(layout, port, CAMPUS.palette).districts[0]!;
const { board } = hubSpots(port);
const flat = (g: BufferGeometry): BufferGeometry => (g.index ? g.toNonIndexed() : g);
const world = BvhCollider.fromMeshes(
  boardParts(CAMPUS.palette).map((g) => new Mesh(flat(g).rotateY(board.yaw).translate(board.x, 0, board.z))),
  [...district.terrain.filter((t) => t.solid).map((t) => t.geometry), ...district.blockers].map(flat),
);

it.each(Object.entries(SHOPS))("keeps the kid in the picture at the %s's door, whichever way they look at it", (_, shop) => {
  const door = shopDoor(shop);
  const cam = new PerspectiveCamera(55, 1366 / 768, 0.1, 900);
  const hidden: string[] = [];
  for (let du = -2.4; du <= 2.4; du += 0.2) for (let dv = -2.4; dv <= 2.4; dv += 0.2) {
    const at = { u: door.u + du, v: door.v + dv };
    if (Math.hypot(du, dv) > 2.4 || shopDiscs(shop).some((d) => Math.hypot(at.u - d.u, at.v - d.v) < d.r + 0.4)) continue;
    const kid = portPoint(port, at.u, at.v);
    const front = portPoint(port, shop.u, shop.v);
    for (let turn = -0.6; turn <= 0.6; turn += 0.05) {
      const camera = new FollowCamera(cam, canvas, world);
      camera.yaw = Math.atan2(kid.x - front.x, kid.z - front.z) + turn;
      camera.follow(new Vector3(kid.x, 0, kid.z), 0, true);
      const shown = [0.9, 1.9].flatMap((y) => [-0.35, 0, 0.35].map((side) => new Vector3(kid.x + Math.cos(camera.yaw) * side, y, kid.z - Math.sin(camera.yaw) * side))).filter((from) => {
        const dir = cam.position.clone().sub(from);
        const far = dir.length();
        return !world.cast(from, dir.divideScalar(far), far);
      });
      if (shown.length < 3) hidden.push(`${at.u.toFixed(1)}/${at.v.toFixed(1)} turned ${turn.toFixed(2)}`);
    }
  }
  expect(hidden).toEqual([]);
});
