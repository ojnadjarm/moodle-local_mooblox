import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Points, ShaderMaterial } from 'three';
import { BIG } from '../sea/harbour-rough';
import { portPoint, type Harbour } from '../sea/ports';
import type { Placement } from '../world/dressing';
import { CLIMATE } from '../world/climate';
import { CAMPUS } from '../world/look';
import { SKY_UNIFORMS } from '../world/sky';
import type { Stage } from '../world/stage';
import { WATER_Y } from '../world/dressing';
import { roughTown, townLights } from './hub-rough-town';

/** ROUGH: one night for the stills (the real one is the living world's, T3268): sky, moonlight, lit panes, pools under lamps, stars. */
const SKY = { skyZenith: 0x121a45, skyUpper: 0x2a3a78, skyHorizon: 0xb98aa6, skyGlow: 0xd9929a, skyLine: 0x9c86ac, skySeaHorizon: 0x55699c, skySea: 0x1d3a6a } as const;
const WATER = [0x3a8f9e, 0x235f8c, 0x173f70, 0x55699c] as const;
const WARM = 0xffc062;

interface Handle {
  readonly ports: readonly Harbour[];
  readonly view: { readonly stage: Stage; readonly dressing: { readonly districts: readonly { readonly placements: readonly Placement[] }[] } };
}

export function roughNight(m: Handle, index: number, sea: boolean, lit: boolean): void {
  const { stage, dressing } = m.view;
  const port = m.ports[index]!;
  const g = new Group();
  const halo: number[] = [];
  let pool = 0;
  const light = (x: number, y: number, z: number, r: number, k: number, size: number): void => {
    if (r > 0 && pool < CLIMATE.uPools.value.length) CLIMATE.uPools.value[pool++]!.set(x, z, r, k);
    if (size > 0) halo.push(x, y, z, size);
  };
  if (sea) {
    const { u, v } = BIG.tower;
    if (lit) for (const s of [-1, 1]) {
      const q = portPoint(port, u + 3.3, s * v);
      light(q.x, WATER_Y + 7, q.z, 11, 0.55, 4.5);
      g.add(beam(q.x, WATER_Y + 6.6, q.z, port.yaw + 1.9 * s));
    }
  } else {
    for (const [u, v, y, r, k, size] of townLights()) {
      const q = portPoint(port, u, v);
      light(q.x, y, q.z, r, k, size);
    }
    for (const pane of roughTown(port, CAMPUS.palette).panes) g.add(new Mesh(pane, new MeshBasicMaterial({ color: WARM, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  }
  for (const p of dressing.districts.flatMap((d) => d.placements)) if (/lantern|lamp/.test(p.id) && Math.hypot(p.x - port.x, p.z - port.z) < 70) light(p.x, p.y + p.height * 0.86, p.z, 5, 0.6, 2.6);
  g.add(dots(halo), stars());
  stage.scene.add(g);
  CLIMATE.uCloudTint.value.set(0x5c6796);
  const c = new Color();
  const sky = Object.entries(SKY).map(([k, hex]) => [SKY_UNIFORMS[k as keyof typeof SKY_UNIFORMS].value, c.set(hex).getRGB({ r: 0, g: 0, b: 0 }, 'srgb')] as const);
  const water = (stage.scene.getObjectByName('water') as Mesh | undefined)?.material as ShaderMaterial | undefined;
  const render = stage.render.bind(stage);
  stage.render = () => {
    for (const [v, k] of sky) Object.assign(v, { x: k.r, y: k.g, z: k.b });
    (['uShallow', 'uMid', 'uDeep', 'uSky'] as const).forEach((k, i) => (water?.uniforms[k]?.value as Color | undefined)?.set(WATER[i]!));
    stage.sun.color.set(0xa9c0ff), (stage.sun.intensity = 1.25);
    stage.hemi.color.set(0x8494d8), stage.hemi.groundColor.set(0x4c4a78), (stage.hemi.intensity = 1.25);
    render();
  };
}

/** A sweeping light over the sea, fading out along its length. */
function beam(x: number, y: number, z: number, yaw: number): Mesh {
  const geo = new CylinderGeometry(4.2, 0.6, 1, 12, 6, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  const pos = geo.getAttribute('position');
  geo.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: pos.count }, (_, i) => [1, 0.85, 0.5, 0.2 * (1 - pos.getZ(i)) ** 1.4]).flat()), 4));
  const o = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: AdditiveBlending }));
  o.position.set(x, y, z);
  o.rotation.set(-0.12, yaw, 0, 'YXZ');
  o.scale.set(1, 1, 90);
  return o;
}

/** Soft round lights: x, y, z, metres across. */
function dots(at: readonly number[]): Points {
  const n = at.length / 4;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => at.slice(i * 4, i * 4 + 3)).flat()), 3));
  geo.setAttribute('size', new BufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => at[i * 4 + 3]!)), 1));
  const o = new Points(geo, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute float size; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); p.z += 0.6; gl_Position = projectionMatrix * p; gl_PointSize = size * 1000.0 / -p.z; }',
    fragmentShader: 'void main() { float d = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord * 2.0 - 1.0)); gl_FragColor = vec4(vec3(1.0, 0.68, 0.3) * (d * d * 0.75 + pow(d, 8.0) * 0.8), 1.0); }',
  }));
  o.frustumCulled = false;
  return o;
}

function stars(): Points {
  const at: number[] = [];
  for (let i = 0; i < 420; i++) {
    const [a, h] = [i * 2.39996, 0.14 + 0.8 * (((i * 7919) % 997) / 997)];
    at.push(Math.cos(a) * Math.sqrt(1 - h * h) * 800, h * 800, Math.sin(a) * Math.sqrt(1 - h * h) * 800);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  const o = new Points(geo, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying float k; void main() { k = 0.5 + 0.5 * fract(position.x * 7.3); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_PointSize = 1.6 + 2.4 * k * k; }',
    fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * k * (1.0 - smoothstep(0.4, 1.0, length(gl_PointCoord * 2.0 - 1.0))), 1.0); }',
  }));
  o.frustumCulled = false;
  return o;
}
