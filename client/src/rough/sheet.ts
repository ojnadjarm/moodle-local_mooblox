import { CylinderGeometry, Fog, Mesh } from 'three';
import { AvatarKit } from '../player/avatar-kit';
import { triangles } from '../player/character/parts';
import { composeParts } from '../player/character/compose';
import { DEFAULT_LOOK } from '../player/character/look';
import { toCharacter } from '../player/look';
import { installHaze } from '../world/haze';
import { CAMPUS } from '../world/look';
import { MaterialKit, paint } from '../world/material-kit';
import { Stage } from '../world/stage';
import { KIDS } from './kids';
import { paintTiles } from './tiles';

/** The kids in a row on plain ground, turned by `?turn=` rad: the working sheet. */
export async function sheet(root: HTMLElement, assets: string): Promise<void> {
  const q = new URLSearchParams(location.search);
  installHaze();
  const kit = new MaterialKit('standard');
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'absolute', inset: '0' });
  root.append(host);
  const stage = new Stage(host, kit, { antialias: true, shadowMapSize: 2048, post: false }, CAMPUS);
  stage.scene.fog = new Fog(0xffffff, 5000, 6000);
  stage.resize(1);
  const floor = new Mesh(paint(new CylinderGeometry(60, 60, 0.6, 48), 0xe9d9bb), kit.plastic);
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  stage.add(floor);
  const avatars = await AvatarKit.load(assets);
  paintTiles(avatars.material.map as never);
  const names = (q.get('kids') ?? Object.keys(KIDS).join()).split(',');
  const cols = Number(q.get('cols') ?? 5);
  const tris: Record<string, number> = {};
  for (const [i, n] of names.entries()) {
    const kid = KIDS[n]?.() ?? { parts: composeParts(toCharacter(DEFAULT_LOOK), []) };
    tris[n] = kid.parts.reduce((s, p) => s + triangles(p), 0);
    const a = await avatars.create(DEFAULT_LOOK, [], kid.parts);
    const row = Math.floor(i / cols);
    a.root.position.set((i % cols - (Math.min(cols, names.length) - 1) / 2) * 3.1, 0, -row * 5);
    a.root.rotation.y = Number(q.get('turn') ?? 0.2);
    a.update(0.4);
    stage.add(a.root);
  }
  stage.focusShadow(0, 0, 14);
  stage.camera.fov = 26;
  const d = Number(q.get('d') ?? 26);
  stage.camera.position.set(0, d * 0.28, d);
  stage.camera.lookAt(0, Number(q.get('y') ?? 1.9), -1);
  stage.camera.updateProjectionMatrix();
  stage.renderer.setAnimationLoop(() => stage.render());
  Object.assign(window, { mooblox: { stage, tris } });
  root.dataset['ready'] = '1';
}
