import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, PointLight, Points, ShaderMaterial, Vector3 } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import type { TerrainPart } from '../world/dressing';
import type { MaterialKit } from '../world/material-kit';
import type { LookPalette } from '../world/look';
import { bakeAo } from '../world/landmarks/shapes';
import { block, join, tag } from '../world/loft';
import { sceneryGeometry } from '../world/scenery';
import { SKY_UNIFORMS } from '../world/sky';
import { Surface } from '../world/surfaces';
import { blossomTree } from '../world/tree';
import { archGems, eggHall, type Tally } from './great-lighthouse-egg';
import { dragonHead, GREAT, greatLighthouse, H, hallPanes, HEAD, headGlow, LAMP, shaftPanes } from './great-lighthouse';
import { TIERS } from './hub-island-plan';
import type { Stage } from '../world/stage';

/** ROUGH (never merge): puts the great lighthouse into the dev Lobby. `?old=1` today's hub, `?night=1` night, `?look=` where the lamp turns with no course marked (degrees off the harbour axis). */
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const NEW = query.get('old') !== '1';
const NIGHT = query.get('night') === '1';
const REST = Number(query.get('look') ?? 20) * (Math.PI / 180);
/** How far off (m) its small parts go. */
const FINE = 85;

export class GreatLighthouse {
  readonly group = new Group();
  /** The lamp in her jaws, in the world: where the beam starts. */
  readonly lamp = { x: 0, y: 0, z: 0 };
  readonly solids: Mesh[];
  private readonly head = new Group();
  private readonly fine: Mesh;

  constructor(private readonly port: Harbour, kit: MaterialKit, p: LookPalette, tally: Tally) {
    const at = portPoint(port, GREAT.u, GREAT.v);
    this.group.name = 'great-lighthouse';
    this.group.position.set(at.x, 0, at.z);
    this.group.rotation.y = port.yaw;
    const part = (g: BufferGeometry, name: string, to: Group = this.group): Mesh => {
      const m = new Mesh(sceneryGeometry(g), kit.scenery);
      m.name = name;
      m.castShadow = m.receiveShadow = true;
      to.add(m);
      return m;
    };
    const shine = (g: BufferGeometry, colour: Color, name: string, to: Group = this.group): void => {
      const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, color: colour }));
      m.name = name;
      to.add(m);
    };
    const tower = greatLighthouse(p);
    this.solids = [part(tower.base, 'tower'), part(tower.crag, 'crag')];
    this.fine = part(tower.fine, 'tower-fine');
    shine(tower.webs, new Color().setScalar(NIGHT ? 0.22 : 1), 'wing-skin');
    this.head.position.y = H.head;
    this.group.add(this.head);
    part(join(dragonHead()), 'dragon-head', this.head);
    const { lamp, eyes } = headGlow();
    shine(lamp, new Color().setScalar(NIGHT ? 2.4 : 1.5), 'lamp', this.head);
    shine(eyes, new Color().setScalar(NIGHT ? 1.6 : 1), 'eyes', this.head);
    // The hall carries its own light.
    const f = tally.all ? tally.done / tally.all : 0;
    const hall = eggHall(tally, NIGHT);
    shine(hall.lit, new Color(0xffffff), 'egg-hall');
    if (hall.fire) shine(hall.fire, new Color().setScalar(1.5), 'egg-fire');
    const gems = archGems(tally);
    if (gems.dark) part(gems.dark, 'gems-dark');
    if (gems.lit) shine(gems.lit, new Color().setScalar(1.25), 'gems');
    shine(join(hallPanes()), new Color(0x3b2a3a).lerp(new Color(0xffa040), 0.25 + 0.75 * f).multiplyScalar(NIGHT ? 0.5 + f : 0.4 + 0.6 * f), 'hall-panes');
    if (NIGHT) {
      shine(join(shaftPanes()), new Color().setScalar(1.3), 'shaft-panes');
      const pool = (x: number, y: number, z: number, k: number, reach: number): void => {
        const l = new PointLight(0xffa550, k, reach, 1.4);
        l.position.set(x, y, z);
        this.group.add(l);
      };
      pool(0, 2.4, -8.2, 40 * (0.35 + f), 16);
      pool(0, H.head + 0.5, 5.5, 150, 30);
      this.group.add(halo(this.head, 11));
    }
    this.face(null);
  }

  /** Turns her head so the lamp looks at (x, z) of the marked course, or out over the sea. */
  face(to: { readonly x: number; readonly z: number } | null): void {
    const c = this.group.position;
    const yaw = to ? Math.atan2(to.x - c.x, to.z - c.z) - this.port.yaw : REST;
    this.head.rotation.set(HEAD.tip, yaw, 0, 'YXZ');
    this.group.updateMatrixWorld(true);
    const q = this.head.localToWorld(new Vector3(0, LAMP.y, LAMP.z).multiplyScalar(HEAD.size));
    Object.assign(this.lamp, { x: q.x, y: q.y, z: q.z });
  }

  update(eye: Vector3): void {
    this.fine.visible = eye.distanceTo(this.group.position) < FINE;
  }
}

/** The lamp's soft light in the night air. */
function halo(on: Group, size: number): Points {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, LAMP.y * HEAD.size, LAMP.z * HEAD.size]), 3));
  const o = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); p.z += 3.0; gl_Position = projectionMatrix * p; gl_PointSize = ${size.toFixed(1)} * 900.0 / -p.z; }`,
    fragmentShader: 'void main() { float d = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord * 2.0 - 1.0)); gl_FragColor = vec4(vec3(1.0, 0.7, 0.34) * (d * d * 0.42), 1.0); }',
  }));
  o.frustumCulled = false;
  on.add(o);
  return o;
}

/** The hill without its lighthouse: one old tree with room for a class in its shade, stone seats in a ring open to the stair. */
export function classTree(port: Harbour, p: LookPalette): TerrainPart[] {
  const t = TIERS[1]!;
  const at = portPoint(port, t.u - 0.6, t.v);
  const out: TerrainPart[] = [];
  const tree = blossomTree(19);
  const green = [0xd9e07a, 0xaed45c, 0x7fbf57, 0x57a35a].map((c) => new Color(c));
  for (const [g, detail] of [[tree.solid, false], [tree.loose, true]] as const) {
    const [col, n] = [g.getAttribute('color') as BufferAttribute, g.getAttribute('normal')];
    const sun = new Vector3(0.35, 0.85, 0.4).normalize();
    for (let i = 0; i < col.count; i++) {
      if (col.getX(i) < 0.6 || col.getZ(i) < 0.4) continue;
      const k = new Vector3().fromBufferAttribute(n, i).dot(sun);
      const c = green[k > 0.72 ? 0 : k > 0.2 ? 1 : k > -0.35 ? 2 : 3]!;
      col.setXYZ(i, c.r, c.g, c.b);
    }
    out.push({ geometry: g.scale(2.1, 2.15, 2.1).translate(at.x, t.y, at.z), solid: false, detail });
  }
  const seats = Array.from({ length: 9 }, (_, k) => {
    const a = port.yaw - 0.35 + 0.75 + (k / 8) * (Math.PI * 2 - 1.5);
    return tag(block(1.5, 0.5, 0.75, k % 2 ? p.trim : p.trimShade, 0, 0.25, 0, 0.9).rotateY(a).translate(at.x + Math.sin(a) * 4.6, t.y, at.z + Math.cos(a) * 4.6), Surface.rock);
  });
  out.push({ geometry: bakeAo(join(seats), t.y, 0.5, 0.2), solid: true, detail: false });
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
