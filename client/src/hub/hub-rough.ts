import { Color, Group, Mesh, MeshBasicMaterial, PointLight, SphereGeometry, Vector3, type BufferAttribute, type BufferGeometry } from 'three';
import { LIGHT, portPoint, type Harbour } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import { bakeAo, cone, facet } from '../world/landmarks/shapes';
import { block, join, limb, plate, skin, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import type { MaterialKit } from '../world/material-kit';
import { sceneryGeometry } from '../world/scenery';
import { SKY_UNIFORMS } from '../world/sky';
import type { Stage } from '../world/stage';
import { Surface } from '../world/surfaces';
import { eggHall, type Tally } from './dragon-egg';
import { dragonTower } from './dragon-tower';
import { PLACES, TIERS } from './hub-island-plan';
import { ringHead, ringTower, RING_Y } from './ring-light';
import { DOOR_AT, TOWER_Z, towerDragon } from './tower-dragon';

const NIGHT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('night') === '1';

/** ROUGH (never merge): what the new layout puts on the hub: the dragon on her tower, the egg in its hall, the small light, and plain stand-ins for the wharf, the theatre and the maze. */
export class HubRough {
  readonly group = new Group();
  readonly solids: Mesh[] = [];
  /** The light's lamp in the world: where the beam starts. */
  readonly lamp: { readonly x: number; readonly y: number; readonly z: number };
  private readonly ring = new Group();

  constructor(private readonly port: Harbour, kit: MaterialKit, p: LookPalette, tally: Tally) {
    this.group.name = 'hub-rough';
    this.group.position.set(port.x, 0, port.z);
    this.group.rotation.y = port.yaw;
    const part = (g: BufferGeometry, name: string, solid = true, to: Group = this.group): Mesh => {
      const m = new Mesh(sceneryGeometry(g), kit.scenery);
      m.name = name;
      m.castShadow = m.receiveShadow = true;
      if (solid) this.solids.push(m);
      to.add(m);
      return m;
    };
    const shine = (g: BufferGeometry, k: number, name: string, to: Group = this.group): void => {
      const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, color: new Color().setScalar(k) }));
      m.name = name;
      to.add(m);
    };
    const mound = TIERS[0]!;
    const onMound = (g: BufferGeometry): BufferGeometry => g.translate(mound.v, mound.y, mound.u);
    const dragon = towerDragon();
    part(onMound(dragon.solid), 'dragon');
    shine(onMound(dragon.eyes), 1.15, 'dragon-eyes');
    shine(onMound(dragon.fire), 1.3, 'dragon-fire');
    const inTower = (g: BufferGeometry): BufferGeometry => onMound(g.rotateY(Math.PI).translate(0, 0, TOWER_Z));
    part(inTower(dragonTower(p)), 'dragon-tower');
    const hall = eggHall(tally, NIGHT);
    shine(inTower(hall.lit), 1, 'egg-hall');
    if (hall.fire) shine(inTower(hall.fire), 1.5, 'egg-fire');
    if (NIGHT) for (const [x, y, z, k, reach] of [[-3.6, 7.2, 15.5, 80, 24], [0, 3.2, 4.6, 30, 12]] as const) {
      const l = new PointLight(0xff8a3a, k, reach, 1.4);
      l.position.set(mound.v + x, mound.y + y, mound.u + z);
      this.group.add(l);
    }
    // The way from the stair to the egg's door.
    const [from, to] = [DOOR_AT[1] + 0.8, mound.r - 0.4];
    const way = Array.from({ length: 7 }, (_, k) => tag(block(3.4, 0.16, (to - from) / 7 - 0.08, k % 2 ? 0xd7dde1 : 0xc4ccd3, 0, 0, from + ((k + 0.5) * (to - from)) / 7), Surface.paving));
    part(onMound(join(way)), 'dragon-way');

    part(ringTower(p).translate(LIGHT.v, 0, LIGHT.u), 'light-tower');
    this.ring.position.set(LIGHT.v, RING_Y, LIGHT.u);
    this.group.add(this.ring);
    const head = ringHead(tally);
    part(head.solid, 'light-ring', false, this.ring);
    shine(head.lamp, 1.35, 'light-lamp', this.ring);
    if (head.lit) shine(head.lit, 1.25, 'light-gems', this.ring);
    this.lamp = { ...portPoint(port, LIGHT.u, LIGHT.v), y: RING_Y };
    this.face(null);

    part(join(wharf(p)), 'standin-wharf');
    part(join(theatre(p)), 'standin-theatre');
    part(bakeAo(join(maze()), 0, 1.2, 0.3), 'standin-maze');
  }

  /** Turns the ring to the marked course, or out over the sea. */
  face(to: { readonly x: number; readonly z: number } | null): void {
    this.ring.rotation.y = to ? Math.atan2(to.x - this.lamp.x, to.z - this.lamp.z) - this.port.yaw : 0.35;
  }
}

/** A plank floor on piles, x0..x1 across, z0..z1 out to sea, its top at `y`. */
function deck(p: LookPalette, x0: number, x1: number, z0: number, z1: number, y: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const n = Math.round((z1 - z0) / 1.1);
  const d = (z1 - z0) / n;
  for (let k = 0; k < n; k++) out.push(tag(block(x1 - x0, 0.22, d - 0.07, k % 2 ? p.wood : 0xc99a62, (x0 + x1) / 2, y - 0.11, z0 + (k + 0.5) * d), Surface.wood));
  for (const x of [x0 + 0.2, x1 - 0.2]) for (let z = z0 + 0.4; z < z1; z += 4) out.push(tag(limb([[x, WATER_Y - 1.2, z, 0.26], [x, y + 0.7, z, 0.2]], p.woodDark, 6), Surface.wood));
  return out;
}

/** Stand-in for T3320's wharf: planks out from the walk's round end, and the angler fish hut with its mouth for a counter. */
function wharf(p: LookPalette): BufferGeometry[] {
  const y = 0;
  const out = [...deck(p, -26.4, -22.6, -8.4, 13, y), ...deck(p, -32.4, -22.6, 13, 20.5, y)];
  const [x, z] = [-28.8, 16.8];
  const blue = 0x2f6fb0;
  out.push(tag(limb([[x - 4.2, 2.0, z, 0.3], [x - 2.6, 2.3, z, 1.9], [x, 2.5, z, 2.5], [x + 2.0, 2.4, z, 2.2], [x + 2.9, 2.3, z, 1.7]], (q, n) => (n.y < -0.3 ? 0xf4e6cc : Math.floor(q.x + 40) % 2 ? blue : 0x3b82c4), 9), Surface.rock));
  out.push(plate([[x - 3.6, 2.2, z], [x - 5.8, 4.4, z], [x - 5.2, 2.2, z], [x - 5.8, 0.4, z]], 0.3, 0xf6c445), plate([[x - 1.4, 4.7, z], [x + 1.2, 4.9, z], [x - 0.8, 6.3, z]], 0.3, 0xf6c445));
  out.push(limb([[x + 1.4, 4.6, z, 0.12], [x + 2.6, 6.4, z, 0.09], [x + 4.3, 6.2, z, 0.06], [x + 4.6, 5.4, z, 0.05]], p.woodDark, 5), facet(new SphereGeometry(0.42, 8, 6), 0xffe08a, x + 4.6, 5.1, z));
  out.push(block(0.4, 1.7, 2.6, 0x3a2340, x + 2.95, 2.3, z), tag(block(0.9, 0.2, 3.0, p.wood, x + 3.2, 1.35, z), Surface.wood));
  for (const s of [-1, 1]) out.push(facet(new SphereGeometry(0.5, 8, 6), 0xfffbf2, x + 2.1, 3.9, z + s * 1.25), facet(new SphereGeometry(0.24, 6, 5), 0x2b2030, x + 2.5, 3.95, z + s * 1.35));
  return out;
}

/** Stand-in for T3320's sea theatre: rows of stone seats down to a round stage over the lagoon under a scallop shell. */
function theatre(p: LookPalette): BufferGeometry[] {
  const { u, v } = PLACES.theatre;
  const stage = v - 7.4;
  const out: BufferGeometry[] = [tag(limb([[stage, WATER_Y - 0.8, u, 3.4], [stage, 0.3, u, 3.7]], p.trim, 14), Surface.rock), tag(limb([[stage, 0.3, u, 3.4], [stage, 0.42, u, 3.4]], p.wood, 14), Surface.wood)];
  const n = 9;
  const rib = (k: number, y: number): Vector3 => { const a = Math.PI * (k / n); const r = 3.5 * (1 - 0.35 * y * y); return new Vector3(stage + 0.6 - Math.sin(a) * r * (0.55 + 0.45 * Math.cos(y * 1.2)), 0.42 + y * 4.6 * (0.45 + 0.55 * Math.sin(a)), u + Math.cos(a) * r); };
  for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) {
    const [a, b, c, d] = [rib(k, j / 4), rib(k + 1, j / 4), rib(k + 1, (j + 1) / 4), rib(k, (j + 1) / 4)];
    out.push(plate([a, b, c, d].map((q) => [q.x, q.y, q.z] as const), 0.14, k % 2 ? 0xf7a58e : 0xfdeee0));
  }
  for (let row = 0; row < 3; row++) {
    const r = 6.0 + row * 1.6;
    const m = Math.round(r * 1.1);
    for (let k = 0; k < m; k++) {
      const a = (-56 + (112 * (k + 0.5)) / m) * (Math.PI / 180);
      const h = 0.5 + row * 0.42;
      out.push(tag(block(1.3, h, (1.95 * r) / m + 0.05, (k + row) % 2 ? 0xf4e6cc : 0xe6d3b2, 0, h / 2, 0).rotateY(-a).translate(stage + Math.cos(a) * r, 0, u + Math.sin(a) * r), Surface.rock));
    }
  }
  return out;
}

/** Stand-in for the maze: hedges round a golden star. */
function maze(): BufferGeometry[] {
  const { u, v } = PLACES.maze;
  const cell = 1.5;
  const plan = ['####.####', '#...#...#', '#.#.#.#.#', '#.#...#.#', '#.##*##.#', '#.#...#.#', '#.#.#.#.#', '#...#...#', '#########'];
  const out: BufferGeometry[] = [];
  const hedge = (i: number, j0: number, j1: number): void => void out.push(tag(block((j1 - j0) * cell, 1.6, cell, i % 2 ? 0x4aa257 : 0x3f9350, v + ((j0 + j1) / 2 - 4.5) * cell, 0.8, u + (4 - i) * cell, 1), Surface.foliage));
  plan.forEach((line, i) => {
    let from = -1;
    [...line, '.'].forEach((c, j) => {
      if (c === '#') { if (from < 0) from = j; } else if (from >= 0) hedge(i, from, j), (from = -1);
    });
  });
  const ring = (r: number, z: number): Vector3[] => Array.from({ length: 10 }, (_, k) => new Vector3(v + Math.sin((k / 10) * 6.2832) * (k % 2 ? r * 0.45 : r), 2.5 + Math.cos((k / 10) * 6.2832) * (k % 2 ? r * 0.45 : r), u + z));
  out.push(tag(block(1.1, 0.9, 1.1, 0xf4e6cc, v, 0.45, u), Surface.rock), skin([ring(0.5, -0.3), ring(1.05, 0), ring(0.5, 0.3)], 0xf6c445), cone(0.1, 0.8, 5, 0xd9a441, v, 0.9, u));
  return out;
}

/** Night for the stills: the sky's colours, moonlight, clouds a step darker; the sea takes its colour from the sky. */
export function roughNight(stage: Stage): void {
  if (!NIGHT) return;
  const sky = { skyZenith: 0x16204e, skyUpper: 0x2b3a7c, skyHorizon: 0x9a6f9e, skyGlow: 0xc98a94, skyLine: 0x7c80b4, skySeaHorizon: 0x3c4f8c, skySea: 0x1d2c5e } as const;
  const c = new Color();
  const set = Object.entries(sky).map(([k, hex]) => [SKY_UNIFORMS[k as keyof typeof SKY_UNIFORMS].value, c.set(hex).getRGB({ r: 0, g: 0, b: 0 }, 'srgb')] as const);
  const clouds = (stage.scene.getObjectByName('sky') as Mesh | undefined)?.geometry.getAttribute('color') as BufferAttribute | undefined;
  if (clouds) {
    const k = new Color(0x5c6796);
    for (let i = 0; i < clouds.count; i++) clouds.setXYZ(i, clouds.getX(i) * k.r, clouds.getY(i) * k.g, clouds.getZ(i) * k.b);
    clouds.needsUpdate = true;
  }
  const render = stage.render.bind(stage);
  stage.render = () => {
    for (const [v, k] of set) Object.assign(v, { x: k.r, y: k.g, z: k.b });
    stage.sun.color.set(0xa9c0ff), (stage.sun.intensity = 1.1);
    stage.hemi.color.set(0x8494d8), stage.hemi.groundColor.set(0x4c4a78), (stage.hemi.intensity = 1.2);
    render();
  };
}
