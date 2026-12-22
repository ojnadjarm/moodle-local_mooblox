import { CylinderGeometry, Fog, Mesh } from 'three';
import { AvatarKit } from '../player/avatar-kit';
import { CAMPUS } from '../world/look';
import { installHaze } from '../world/haze';
import { MaterialKit, paint } from '../world/material-kit';
import { Palette, PurposeColor } from '../world/palette';
import { createPropRegistry } from '../world/props/catalog';
import { CanvasSignPainter } from '../world/props/sign-painter';
import { Stage } from '../world/stage';
import { groups } from './course';

const CELL = { w: 400, h: 400 };
const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** The line-up: every prop drawn by the game's own stage on a round of lawn, a kid beside it, in a sheet three wide. */
export async function lineup(root: HTMLElement, assets: string): Promise<void> {
  installHaze();
  const kit = new MaterialKit('standard');
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'absolute', left: '-9999px', width: `${CELL.w}px`, height: `${CELL.h}px` });
  document.body.append(host);
  const stage = new Stage(host, kit, { antialias: true, shadowMapSize: 1024, post: false }, CAMPUS);
  stage.scene.fog = new Fog(0xffffff, 5000, 6000);
  stage.resize(2);
  const lawn = new Mesh(paint(new CylinderGeometry(9, 9, 0.6, 40), 0xa1c270), kit.plastic);
  lawn.position.y = 0;
  lawn.receiveShadow = true;
  stage.add(lawn);
  const kids = await AvatarKit.load(assets);
  const kid = await kids.create({ skin: 'b', tint: Palette.red });
  kid.root.position.set(-2.9, 0.3, 0.7);
  kid.root.rotation.y = 2.0;
  kid.play('idle');
  kid.update(0.4);
  stage.add(kid.root);
  stage.focusShadow(0, 0, 7);
  const registry = createPropRegistry();
  const signs = new CanvasSignPainter(() => undefined);
  const report: Record<string, number> = {};
  Object.assign(document.body.style, { margin: '0', background: '#12202e', overflow: 'auto', height: 'auto' });
  document.documentElement.style.height = 'auto';
  Object.assign(root.style, { font: '700 34px Nunito, "Trebuchet MS", system-ui, sans-serif', color: '#eaf6ff', width: '1200px' });
  for (const g of groups()) {
    const head = document.createElement('div');
    head.textContent = g.title;
    Object.assign(head.style, { padding: '26px 24px 12px', font: 'inherit', fontSize: '40px', color: '#9fe8f5' });
    const grid = document.createElement('div');
    Object.assign(grid.style, { display: 'grid', gridTemplateColumns: `repeat(3, ${CELL.w}px)` });
    root.append(head, grid);
    for (const a of g.list) {
      const prop = registry.resolve(a).create(a, { x: 0, z: 0, radius: 2.5, facing: 0, activityId: a.id, sectionId: 0 }, { kit, signs });
      stage.add(prop.root);
      await new Promise((r) => setTimeout(r, 120));
      let tris = 0;
      prop.root.traverse((o) => {
        const geo = (o as Mesh).geometry;
        if (geo && o.visible) tris += (geo.index?.count ?? geo.getAttribute('position').count) / 3;
      });
      report[a.name] = Math.round(tris);
      stage.camera.fov = 27;
      stage.camera.position.set(1.9, 5.5, 16.2);
      stage.camera.lookAt(-0.35, 2.55, 0);
      stage.camera.updateProjectionMatrix();
      stage.render();
      const img = document.createElement('img');
      img.src = stage.renderer.domElement.toDataURL('image/png');
      Object.assign(img.style, { width: `${CELL.w}px`, height: `${CELL.h}px`, display: 'block' });
      const cell = document.createElement('div');
      cell.dataset['prop'] = a.name;
      const label = document.createElement('div');
      label.textContent = a.name;
      Object.assign(label.style, { padding: '10px 14px 18px', borderTop: `8px solid ${css(PurposeColor[a.purpose] ?? Palette.pink)}` });
      cell.append(img, label);
      grid.append(cell);
      prop.root.removeFromParent();
    }
  }
  Object.assign(window, { mooblox: { report } });
  root.dataset['ready'] = '1';
}
