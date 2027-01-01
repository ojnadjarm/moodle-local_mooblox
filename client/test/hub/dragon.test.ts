import { Box3, BufferGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import type { WorldView } from '../../src/boot/app';
import { eggGuard, hallWalls, opened, type EggState } from '../../src/hub/dragon-egg';
import { DragonRig } from '../../src/hub/dragon-rig';
import { inHall } from '../../src/hub/dragon-tower';
import { BONE, dragonGuards, TOWER_Z } from '../../src/hub/tower-dragon';
import { BvhCollider } from '../../src/player/collider';
import { CompositeCollider } from '../../src/player/composite-collider';
import { startLife } from '../../src/world/life';
import type { ModelLibrary } from '../../src/world/model-library';

const open = (all: number, done: number): number => opened({ all, done }).length;
const bare = (g: BufferGeometry): BufferGeometry => new BufferGeometry().setAttribute('position', g.getAttribute('position'));
const mesh = (g: readonly BufferGeometry[]): Mesh => new Mesh(mergeGeometries(g.map(bare))!);

describe("the dragon's egg", () => {
  it('is whole with nothing finished, open all over only with everything finished', () => {
    const full = open(1, 1);
    for (const all of [1, 2, 6, 30]) {
      expect(open(all, 0)).toBe(0);
      expect(open(all, all)).toBe(full);
      for (let done = 1; done < all; done++) {
        expect(open(all, done)).toBeGreaterThanOrEqual(Math.max(3, open(all, done - 1)));
        expect(open(all, done)).toBeLessThan(full - 4);
      }
    }
    expect(open(0, 0)).toBe(0);
  });

  it('is open all over once every course was finished, whatever is added later', () => {
    for (const egg of ['ready', 'hatched'] as const) expect(opened({ all: 5, done: 2, egg }).length).toBe(open(1, 1));
  });
});

describe("the dragon's ground", () => {
  const walls = mesh(hallWalls());
  walls.position.z = TOWER_Z;
  walls.updateMatrixWorld(true);
  const world = new CompositeCollider();
  let inside = false;
  world.addStatic({ collider: BvhCollider.fromMeshes([walls]), bounds: new Box3().setFromObject(walls), open: () => inside });
  const body = mesh([...dragonGuards(), eggGuard().translate(0, 0, TOWER_Z)]);
  world.addStatic({ collider: BvhCollider.fromMeshes([body]), bounds: new Box3().setFromObject(body) });
  /** How far a kid standing at (`x`, `z`) is pushed. */
  const push = (x: number, z: number, c: Pick<CompositeCollider, 'resolve'> = world): number => c.resolve(new Vector3(x, 0.7, z), new Vector3(x, 2.1, z), 0.45).length();

  it('lets a kid walk from the stair through the door and all round the egg', () => {
    for (let z = 16; z > TOWER_Z + 3.7; z -= 0.4) expect(push(0.3, z), `way ${z.toFixed(1)}`).toBeLessThan(0.15);
    for (let a = 0; a < 360; a += 15) {
      const [x, z] = [Math.cos((a * Math.PI) / 180) * 3.7, Math.sin((a * Math.PI) / 180) * 3.7];
      expect(inHall(x, z)).toBe(true);
      expect(push(x, TOWER_Z + z), `round ${a}`).toBeLessThan(0.15);
    }
  });

  it('stops a kid at the hall, the egg, her standing foot and her low jaw', () => {
    for (const [x, z] of [[5.6, TOWER_Z], [0, TOWER_Z + 2.2], [-10.9, 4.4], [-3.8, 13.8]] as const) expect(push(x, z), `${x}, ${z}`).toBeGreaterThan(0.1);
  });

  it("lets the camera through the hall's wall only while the kid is in the hall", () => {
    expect(push(5.6, TOWER_Z, world.eye)).toBeGreaterThan(0.1);
    inside = true;
    expect(push(5.6, TOWER_Z, world.eye)).toBe(0);
    expect(push(5.6, TOWER_Z)).toBeGreaterThan(0.1);
    inside = false;
  });
});

describe('the great dragon', () => {
  it('moves no part of herself into a kid on the way to the door, whatever the hour', () => {
    const rig = new DragonRig(new MeshBasicMaterial(), { x: 0, y: 0, z: 0, yaw: 0, tally: { all: 1, done: 0 } }, false);
    const pos = rig.body.geometry.getAttribute('position');
    const near = Array.from({ length: pos.count }, (_, i) => i).filter((i) => pos.getY(i) < 6 && pos.getY(i) > 0.3 && pos.getZ(i) > TOWER_Z + 8);
    const v = new Vector3();
    for (let t = 0; t < 60; t += 0.25) {
      const z = 17 - ((t / 4) % 1) * 13;
      rig.step(t, 0.25, { near: true, x: 0.3, z });
      for (const i of near) {
        rig.body.applyBoneTransform(i, v.fromBufferAttribute(pos, i));
        if (v.y < 3) expect(Math.abs(v.x - 0.3)).toBeGreaterThan(0.8);
      }
    }
    rig.dispose();
  });
});

describe('the great dragon in the Lobby', () => {
  it('stays on her tower for a child far out at sea, past the haze', async () => {
    const scene = new Scene();
    const frames: ((dt: number) => void)[] = [];
    const camera = new PerspectiveCamera();
    camera.position.set(0, 8, 400);
    await startLife({
      stage: { add: (o: Object3D) => scene.add(o), camera },
      kit: { jointed: new MeshBasicMaterial() },
      quality: { tier: 'low' },
      dressing: { life: [], critters: [], dragon: { x: 0, y: 0, z: 0, yaw: 0, tally: { all: 1, done: 0 } } },
      layout: { spawn: { x: 0, z: 20 } },
      sees: () => false,
      onRebuild: () => undefined,
      onFrame: (f: (dt: number) => void) => frames.push(f),
    } as unknown as WorldView, {} as ModelLibrary, null);
    for (const f of frames) f(0.1);
    for (const name of ['dragon', 'dragon-lights']) expect(scene.getObjectByName(name)?.visible, name).toBe(true);
  });
});

describe('her young one', () => {
  const rig = (egg: EggState): DragonRig => new DragonRig(new MeshBasicMaterial(), { x: 0, y: 0, z: 0, yaw: 0, tally: { all: 2, done: 2, egg } }, false);
  const kid = { near: true, x: 0, z: TOWER_Z + 6 };

  it('waits in the egg until it is told, then is out once and for good', () => {
    const r = rig('ready');
    for (let t = 0; t < 20; t += 0.1) r.step(t, 0.1, kid);
    expect(r.hatched).toBe(false);
    r.hatch();
    for (let t = 20; t < 40; t += 0.1) r.step(t, 0.1, kid);
    expect(r.hatched).toBe(true);
    r.dispose();
    const later = rig('hatched');
    later.step(0, 0.1, kid);
    expect(later.hatched).toBe(true);
    for (const [i, bone] of later.lights.skeleton.bones.entries()) expect(bone.matrixWorld.elements.every(Number.isFinite), `bone ${i}`).toBe(true);
    later.dispose();
  });

  it('never reaches past the ring a kid walks round the nest', () => {
    const r = rig('ready');
    const lights = r.lights;
    const pos = lights.geometry.getAttribute('position');
    const bone = lights.geometry.getAttribute('skinIndex');
    const own = Array.from({ length: pos.count }, (_, i) => i).filter((i) => bone.getX(i) >= BONE.cap);
    const v = new Vector3();
    let [far, who] = [0, ''];
    r.hatch();
    for (let t = 0; t < 14; t += 0.4) {
      r.step(t, 0.4, kid);
      for (const i of own) {
        lights.applyBoneTransform(i, v.fromBufferAttribute(pos, i));
        const d = Math.hypot(v.x, v.z - TOWER_Z);
        if (d > far) [far, who] = [d, `bone ${bone.getX(i)} at ${t.toFixed(1)}`];
      }
    }
    expect(far, who).toBeLessThan(3.2);
    r.dispose();
  });
});
