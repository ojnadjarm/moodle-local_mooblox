import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Avatar } from '../player/avatar';
import type { AvatarFactory } from '../player/avatar-kit';
import { DEFAULT_LOOK, type CharacterLook } from '../player/character/look';
import { block, box, type Part } from '../player/character/parts';
import type { Wearable } from '../player/character/compose';
import { paintPlace } from '../world/dressing';

/** The rainbow keeper: a yellow raincoat (hoodie), navy trousers, yellow boots. */
export const KEEPER_LOOK: CharacterLook = {
  ...DEFAULT_LOOK,
  skin: 's6',
  hair: 'bob',
  hairc: 'auburn',
  top: 'hoodie',
  topc: 'yellow',
  bottom: 'trousers',
  bottomc: 'navy',
  shoes: 'boots',
  shoesc: 'yellow',
};

const COAT = 0xf6c445;
const BAND = 0xe0a12a;
/** The umbrella's seven panels, red to violet. */
export const RAINBOW = [0xe5484d, 0xff9a3c, 0xf6c445, 0x5db761, 0x2f7fe0, 0x2e3f7f, 0x8e5ad8] as const;
/** Canopy radius and rise, shaft length below the canopy (m, bind scale). */
const UMBRELLA = { r: 1.3, rise: 0.7, shaft: 2.3 } as const;

/** A sou'wester in the raincoat's yellow: a domed crown and a brim longer at the back. */
const SOUWESTER: Wearable = {
  id: 'keeper-souwester',
  slot: 'hat',
  hides: ['crown'],
  parts: (): Part[] => [
    block('head', -0.44, 0.44, 2.6, 2.92, -0.44, 0.44, COAT, 0.12),
    block('head', -0.34, 0.34, 2.92, 3.02, -0.34, 0.34, COAT, 0.1),
    box('head', -0.45, 0.45, 2.6, 2.68, -0.45, 0.45, BAND),
    box('head', -0.62, 0.62, 2.54, 2.62, -0.78, 0.56, COAT),
  ],
};

/** The umbrella: seven rainbow panels round a white tip, a shaft and a crook handle; spins round its shaft (local y). */
export function umbrellaGeometry(): BufferGeometry {
  const n = RAINBOW.length;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const tri = (a: number[], b: number[], d: number[], colour: number): void => {
    pos.push(...a, ...b, ...d);
    c.set(colour);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  const rim = (k: number, r: number, y: number): number[] => [Math.cos((k / n) * Math.PI * 2) * r, y, Math.sin((k / n) * Math.PI * 2) * r];
  const apex = [0, UMBRELLA.rise, 0];
  for (let k = 0; k < n; k++) {
    // Each panel bellies out a little between its ribs, so the canopy reads scalloped from below and round from above.
    const a = rim(k, UMBRELLA.r, 0);
    const b = rim(k + 1, UMBRELLA.r, 0);
    const mid = rim(k + 0.5, UMBRELLA.r * 0.97, UMBRELLA.rise * 0.18);
    tri(apex, b, mid, RAINBOW[k]!);
    tri(apex, mid, a, RAINBOW[k]!);
    tri(a, mid, b, RAINBOW[k]!);
    const under = new Color(RAINBOW[k]!).multiplyScalar(0.72).getHex();
    tri(apex, a, b, under);
  }
  const canopy = new BufferGeometry();
  canopy.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  canopy.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  canopy.computeVertexNormals();
  const parts = [
    canopy,
    paintPlace(new BoxGeometry(0.07, UMBRELLA.shaft + UMBRELLA.rise, 0.07), 0xf6ead3, 0, (UMBRELLA.rise - UMBRELLA.shaft) / 2, 0, 0),
    paintPlace(new BoxGeometry(0.12, 0.18, 0.12), 0xf6ead3, 0, UMBRELLA.rise + 0.09, 0, 0),
    paintPlace(new BoxGeometry(0.1, 0.1, 0.3), 0x8a5636, 0, -UMBRELLA.shaft, 0.11, 0),
    paintPlace(new BoxGeometry(0.1, 0.2, 0.1), 0x8a5636, 0, -UMBRELLA.shaft + 0.1, 0.24, 0),
  ];
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

/** One keeper: the avatar on its quay and the umbrella it holds up (spun by `twirl`). */
export interface Keeper {
  readonly island: number;
  readonly avatar: Avatar;
  readonly umbrella: Mesh;
}

/** Builds a keeper standing at (x, y, z) facing `yaw`, the umbrella held up in the right hand over the shoulder. */
export async function makeKeeper(avatars: AvatarFactory, island: number, at: { x: number; y: number; z: number; yaw: number }, umbrella: BufferGeometry, material: Material): Promise<Keeper> {
  const avatar = await avatars.create(KEEPER_LOOK, [SOUWESTER]);
  const root = avatar.root;
  root.name = 'rainbow-keeper';
  avatar.play('idle');
  root.position.set(at.x, at.y, at.z);
  root.rotation.y = at.yaw;
  const mesh = new Mesh(umbrella, material);
  mesh.name = 'rainbow-umbrella';
  mesh.castShadow = true;
  // Held in the right hand and steady over the head (on the body, so the arm's idle swing never tips the canopy).
  const holder = new Group();
  holder.position.set(-0.62, 0.95, 0.12);
  holder.rotation.set(-0.12, 0, 0.14);
  mesh.position.set(0, UMBRELLA.shaft, 0);
  holder.add(mesh);
  root.add(holder);
  return { island, avatar, umbrella: mesh };
}
