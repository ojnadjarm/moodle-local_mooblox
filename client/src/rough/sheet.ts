import { CylinderGeometry, Fog, Mesh, type BufferGeometry } from 'three';
import { AvatarKit } from '../player/avatar-kit';
import { CAMPUS } from '../world/look';
import { installHaze } from '../world/haze';
import { MaterialKit, paint } from '../world/material-kit';
import { Palette } from '../world/palette';
import { sceneryGeometry } from '../world/scenery';
import { Stage } from '../world/stage';
import * as now from './animals';
import { guardian, type GuardianKind } from './guardians';
import * as oldSea from './before/creatures';
import { animalGeometry } from './before/critters';
import { join } from './loft';

type Shot = { name: string; make: () => BufferGeometry; eye: [number, number, number]; look: [number, number, number]; kid: [number, number, number] | null; ground: number; yaw?: number };
const near = { eye: [2.6, 2.1, 5.6] as [number, number, number], look: [-0.25, 0.75, 0] as [number, number, number], kid: [-1.35, 0, -0.5] as [number, number, number], ground: 1, yaw: 0.55 };
const winged = (body: BufferGeometry, l: BufferGeometry, r: BufferGeometry): BufferGeometry => join([body, l.rotateZ(-0.35), r.rotateZ(0.35)].map((g) => g.translate(0, 1, 0)));
const pair = (name: string, before: () => BufferGeometry, after: () => BufferGeometry, o: Partial<Shot> = {}): Shot[] => [{ ...near, ...o, name: `${name}-before`, make: before }, { ...near, ...o, name: `${name}-after`, make: after }];
const giant = (k: GuardianKind, open = false): Shot => ({ name: `guardian-${k}${open ? '-awake' : ''}`, make: () => join([guardian(k, open).stone, ...(open ? guardian(k, open).glow : [])]), eye: [9, 9, 34], look: [-0.5, 5, 0], kid: [6.5, 0, 9], ground: 2 });

export const SHOTS: Shot[] = [
  ...pair('dog', () => animalGeometry('dog'), now.dog),
  ...pair('cat', () => animalGeometry('cat'), now.cat),
  ...pair('duck', () => animalGeometry('duck'), now.duck),
  ...pair('gull', () => winged(oldSea.gullBody(), oldSea.gullWing(-1), oldSea.gullWing(1)), () => winged(now.gullBody(), now.gullWing(-1), now.gullWing(1)), { yaw: 0.9 }),
  ...pair('dolphin', oldSea.dolphinGeometry, now.dolphin, { ground: 0, kid: null, yaw: 1.0, eye: [2, 2.2, 5.6], look: [0, 0.3, 0] }),
  ...pair('turtle', oldSea.turtleGeometry, now.turtle),
  ...pair('whale', oldSea.whaleGeometry, now.whale, { ground: 0, kid: null, yaw: 1.0, eye: [5, 7, 20], look: [0, 1.2, 0] }),
  { ...near, name: 'crab-after', make: now.crab },
  { ...near, name: 'gull-perched', make: now.gullPerched },
  giant('fox'), giant('fox', true), giant('owl'), giant('bear'), giant('dragon'), giant('whale'),
];

/** Every model drawn by the game's own stage on the same ground, beside a kid; one data image per name in `mooblox.sheet`. */
export async function sheet(root: HTMLElement, assets: string): Promise<void> {
  installHaze();
  const kit = new MaterialKit('standard');
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'absolute', left: '-9999px', width: '480px', height: '400px' });
  document.body.append(host);
  const stage = new Stage(host, kit, { antialias: true, shadowMapSize: 1024, post: false }, CAMPUS);
  stage.scene.fog = new Fog(0xffffff, 5000, 6000);
  stage.resize(1);
  const floor = (r: number, c: number): Mesh => {
    const m = new Mesh(paint(new CylinderGeometry(r, r, 0.6, 48), c), kit.plastic);
    m.position.y = -0.3;
    m.receiveShadow = true;
    stage.add(m);
    return m;
  };
  const floors = [floor(60, 0x54b6db), floor(9, 0xa1c270), floor(30, 0xa1c270)];
  const kid = await (await AvatarKit.load(assets)).create({ skin: 'b', tint: Palette.red });
  kid.play('idle');
  kid.update(0.4);
  stage.add(kid.root);
  const out: Record<string, { img: string; tris: number }> = {};
  for (const s of SHOTS) {
    floors.forEach((f, i) => (f.visible = i === s.ground));
    kid.root.visible = s.kid !== null;
    if (s.kid) kid.root.position.set(...s.kid);
    kid.root.rotation.y = 0.5;
    const m = new Mesh(sceneryGeometry(s.make()), kit.scenery);
    m.castShadow = m.receiveShadow = true;
    m.rotation.y = s.yaw ?? 0;
    stage.add(m);
    stage.focusShadow(0, 0, s.ground === 2 ? 18 : 6);
    await new Promise((r) => setTimeout(r, 30));
    stage.camera.fov = 32;
    stage.camera.position.set(...s.eye);
    stage.camera.lookAt(...s.look);
    stage.camera.updateProjectionMatrix();
    stage.render();
    out[s.name] = { img: stage.renderer.domElement.toDataURL('image/png'), tris: m.geometry.getAttribute('position').count / 3 };
    m.removeFromParent();
  }
  Object.assign(window, { mooblox: { sheet: out } });
  root.dataset['ready'] = '1';
}
