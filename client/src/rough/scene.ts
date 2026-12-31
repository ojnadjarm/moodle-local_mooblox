import { Group, Vector3, type Mesh } from 'three';
import fixture from '../../test/fixtures/get_world_demo.json';
import type { WorldDto } from '../domain/dto';
import { FakeGateway } from '../moodle/fake-gateway';
import { AvatarKit } from '../player/avatar-kit';
import type { Avatar } from '../player/avatar';
import { SEAT } from '../player/clips';
import { CHEER, WAVE } from '../player/idle-acts';
import { DEFAULT_LOOK } from '../player/character/look';
import { PetLibrary } from '../player/pets';
import { startSea } from '../boot/sea';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { Boat } from '../sea/boat';
import { DEFAULT_BOAT } from '../sea/boat-look';
import { PORT, portPoint } from '../sea/ports';
import { DECK_Y, modelIds, WATER_Y } from '../world/dressing';
import { keepClear } from '../world/haze';
import { MaterialKit } from '../world/material-kit';
import { ModelLibrary } from '../world/model-library';
import { foam, roughBoat, wake, type BoatKind } from './boats';
import { KIDS } from './kids';
import { paintTiles } from './tiles';

const POSE = { none: -1, wave: WAVE, cheer: CHEER, stretch: 2, talk: 5 } as const;

/** The two rough pictures, set in the running sea: `kids` on the harbour stair, `boats` on open water. */
export async function scene(root: HTMLElement, assets: string, pic: string): Promise<void> {
  const q = new URLSearchParams(location.search);
  const preloaded = preloadAssets(assets, BOOT_MODELS);
  const dto = JSON.parse(JSON.stringify(fixture).replaceAll('https://moodle.example', location.origin)) as WorldDto;
  const world = await new FakeGateway(dto).getWorld(dto.courseid);
  await preloaded;
  const models = await ModelLibrary.load(assets, modelIds());
  // The kid's own boat stays out of the picture.
  const update = Boat.prototype.update;
  let own: Boat | null = null;
  Boat.prototype.update = function (...a): void {
    update.apply(this, a);
    if (this === own) return;
    this.group.visible = false;
  };
  const rig = await startSea(root, { world, models, assets, avatar: '', sound: 'off70', boat: '', savePreference: async () => undefined, homeSigns: { name: 'Mooblox', yard: 'Boatyard', tailor: 'Tailor' } });
  const stage = rig.sea.stage;
  const avatars = await AvatarKit.load(assets);
  paintTiles(avatars.material.map as never);
  const pets = await PetLibrary.load(assets);
  const kit = new MaterialKit('standard');
  rig.player.avatar.root.visible = false;
  const port = rig.sea.ports[Number(q.get('port') ?? 0)]!;
  const tris: Record<string, number> = {};
  const labels: [HTMLElement, Group][] = [];
  const all = new Group();
  stage.add(all);

  // Quay, stair (even steps down to the landing), landing.
  const ground = (u: number): number => (u <= PORT.quay ? DECK_Y + 0.02 : u >= PORT.stage ? PORT.stageY : DECK_Y + ((PORT.stageY - DECK_Y) * (u - PORT.quay)) / (PORT.stage - PORT.quay));
  const kid = async (name: string, pose: keyof typeof POSE, at: number, sit = false): Promise<Avatar> => {
    const k = KIDS[name]!();
    const a = await avatars.create(DEFAULT_LOOK, [], k.parts);
    if (sit) a.play('sit');
    a.update(0.3);
    if (pose !== 'none') a.emote(POSE[pose]);
    for (let t = 0; t < at; t += 0.05) a.update(0.05);
    return a;
  };

  if (pic === 'kids') {
    // [kid, metres out from the quay's rim, metres to the side, turn, pose, seconds into it]
    const plan = JSON.parse(q.get('plan') ?? 'null') as [string, number, number, number, keyof typeof POSE, number][] ?? KIDS_PLAN;
    for (const [name, u, v, turn, pose, at] of plan) {
      const a = await kid(name, pose, at);
      const p = portPoint(port, u, v);
      a.root.position.set(p.x, ground(u), p.z);
      a.root.rotation.y = port.yaw + turn;
      all.add(a.root);
    }
    for (const [id, u, v, turn] of [['pet-fox', 11.0, -0.4, 0.25], ['pet-penguin', 10.9, 1.62, -0.25]] as const) {
      const p = portPoint(port, u, v);
      const pet = pets.create(id);
      pet.update(0.3);
      pet.root.position.set(p.x, ground(u), p.z);
      pet.root.rotation.y = port.yaw + turn;
      all.add(pet.root);
    }
  } else {
    // [boat, metres out, metres to the side, turn, kid, pet, pose]
    for (const [kind, u, v, turn, who, pet, pose] of BOATS_PLAN) {
      const p = portPoint(port, u, v);
      const g = new Group();
      let seat: readonly [number, number, number];
      let spot: readonly [number, number, number];
      if (kind === 'today') {
        own = new Boat(kit, DEFAULT_BOAT);
        own.group.position.set(0, 0, 0);
        g.add(own.group);
        seat = [own.seat.position.x, own.seat.position.y, own.seat.position.z];
        spot = [0, 0.18, 1.2];
        tris[kind] = own.group.children.reduce((s, o) => s + (((o as Mesh).geometry?.index?.count ?? (o as Mesh).geometry?.getAttribute('position')?.count ?? 0) / 3), 0);
      } else {
        const b = roughBoat(kind, kit);
        g.add(b.group);
        [seat, spot] = [b.seat, b.pet];
        tris[kind] = b.tris;
      }
      const a = await kid(who, pose, 0.45, true);
      a.root.position.set(seat[0], seat[1] - SEAT, seat[2]);
      g.add(a.root);
      if (pet) {
        const m = pets.create(pet);
        m.update(0.3);
        m.root.position.set(...spot);
        m.root.rotation.y = 0.3;
        g.add(m.root);
      }
      g.add(foam(kind === 'tallShip' ? 5.2 : kind === 'outrigger' ? 4.0 : 3.4, kind === 'tallShip' ? 2.15 : kind === 'outrigger' ? 0.75 : 1.65, kind === 'outrigger' ? 0.9 : 0, kit));
      if (kind === 'outrigger') g.add(foam(2.9, 0.5, -2.1, kit), wake([0xe5484d, 0xff9a3c, 0xf6c445, 0x5db761, 0x2f7fe0, 0x8e5ad8], 16, 2.6, kit).translateZ(-3.4).translateX(0.9));
      g.position.set(p.x, WATER_Y - 0.02, p.z);
      g.rotation.y = port.yaw + turn;
      all.add(g);
      const pill = Object.assign(document.createElement('div'), { textContent: NAMES[kind] });
      pill.style.cssText = `position:absolute;z-index:9;visibility:visible!important;transform:translate(-50%,0);padding:3px 10px;border-radius:99px;font:800 13px Nunito,system-ui,sans-serif;white-space:nowrap;background:${kind === 'today' ? '#ffc21a' : 'rgba(255,255,255,.94)'};color:#2b2f3a`;
      pill.style.setProperty('visibility', 'visible', 'important');
      root.append(pill);
      labels.push([pill, g]);
    }
  }
  for (const n of Object.keys(KIDS)) tris[n] ??= 0;

  // The camera: [out, side, height] for the eye and the look point, in the port's frame.
  const cam = (q.get('cam') ?? (pic === 'kids' ? '28.5,0,2.6,7,0,0.95,29.8' : '120,0,34,54.6,0,0.2,24')).split(',').map(Number);
  const eye = portPoint(port, cam[0]!, cam[1]!);
  const look = portPoint(port, cam[3]!, cam[4]!);
  const render = stage.render.bind(stage);
  stage.render = () => {
    stage.camera.fov = cam[6]!;
    stage.camera.position.set(eye.x, cam[2]!, eye.z);
    stage.camera.lookAt(look.x, cam[5]!, look.z);
    stage.camera.updateProjectionMatrix();
    stage.camera.updateMatrixWorld();
    if (pic !== 'kids') { const c = portPoint(port, 42, 0); keepClear(c.x, c.z, 60, WATER_Y + 0.004); }
    const mid = pic === 'kids' ? portPoint(port, 8, 0) : look;
    stage.focusShadow(mid.x, mid.z, pic === 'kids' ? 9 : 22);
    render();
    for (const [pill, g] of labels) {
      const p = g.position.clone().addScaledVector(stage.camera.getWorldDirection(new Vector3()).setY(0).normalize(), -3.3).project(stage.camera);
      pill.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`;
      pill.style.top = `${(0.5 - p.y * 0.5) * innerHeight}px`;
    }
  };
  document.head.append(Object.assign(document.createElement('style'), { textContent: '#mooblox-root *:not(canvas):not(:has(canvas)):not(.mooblox-vignette){visibility:hidden!important}' }));
  Object.assign(window, { mooblox: Object.assign(Object.create(rig.sea) as object, { stage, tris }) });
}

const KIDS_PLAN: [string, number, number, number, keyof typeof POSE, number][] = [
  ['dancer', 4.5, -2.1, 0.12, 'none', 0],
  ['flyer', 4.3, 0, 0, 'none', 0],
  ['explorer', 4.5, 2.05, -0.1, 'none', 0],
  ['stargazer', 6.7, -0.95, 0.05, 'none', 0],
  ['reader', 6.7, 1.05, -0.12, 'none', 0],
  ['runner', 9.7, -3.05, 0.2, 'none', 0],
  ['sailor', 9.6, -1.2, 0.05, 'none', 0],
  ['artist', 9.7, 0.62, 0, 'wave', 0.4],
  ['dragon', 9.7, 2.45, -0.15, 'none', 0],
];
const BOATS_PLAN: ['today' | BoatKind, number, number, number, string, string | null, keyof typeof POSE][] = [
  ['tallShip', 33.5, -3.7, 0.95, 'stargazer', 'pet-panda', 'none'],
  ['cloudBoat', 33.5, 6.2, -0.75, 'flyer', null, 'none'],
  ['paddler', 50.5, -4.9, 0.9, 'dancer', 'pet-dog', 'none'],
  ['today', 52, 4.7, -0.95, 'artist', null, 'none'],
  ['narwhal', 67, -4.3, 0.85, 'dragon', 'pet-penguin', 'none'],
  ['outrigger', 68.5, 4.6, -0.45, 'explorer', 'pet-fox', 'none'],
];
/** What each boat is called in the picture, and how far below its middle the label sits (m). */
const NAMES: Record<string, string> = { today: 'Today', tallShip: 'Tall ship', cloudBoat: 'Sky boat', paddler: 'Paddle boat', narwhal: 'Narwhal', outrigger: 'Outrigger' };
