import {
  AdditiveBlending, BufferAttribute, CatmullRomCurve3, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  Object3D, PlaneGeometry, Points, ShaderMaterial, Vector3, type MeshStandardMaterial,
} from 'three';
import type { SeaRig } from '../boot/sea';
import { focus } from '../player/attention';
import { zoneFrame } from '../world/land-plan';
import { CLIMATE, GUST_GLSL } from '../world/climate';
import { setWakes } from '../world/island-wake';
import { lawnTest } from '../world/ground-scatter';
import { lawnColour } from '../world/lawn-colour';
import { limb, join, plate } from '../world/loft';
import { facet } from '../world/landmarks/shapes';
import { CAMPUS } from '../world/look';
import { seededRandom } from '../world/random';
import { sceneryGeometry } from '../world/scenery';
import { SKY_UNIFORMS } from '../world/sky';
import { cub, heron, type Pose } from './folk';

/** Rough picture of a living world: `calm` = an autumn afternoon, `snow` = the same place on a snowy evening, `show` = an island is finished and the lights in the sky run to the one that opens. */
export type Moment = 'calm' | 'snow' | 'show';

interface Air {
  readonly sky: Partial<Record<keyof typeof SKY_UNIFORMS, number>>;
  readonly sun: number; readonly sunK: number; readonly dir: readonly [number, number, number];
  readonly hemi: number; readonly ground: number; readonly hemiK: number;
  readonly cloud: number; readonly water: readonly [number, number, number, number];
  readonly wind: number; readonly season: readonly [number, number, number]; readonly lawn: number; readonly snow: number;
}
const AIR: Record<Moment, Air> = {
  calm: {
    sky: { skyZenith: 0x3f6fb4, skyUpper: 0x7ba4d2, skyHorizon: 0xffdca8, skyGlow: 0xffb35c, skyLine: 0xfff0cf, skySeaHorizon: 0xb9d6df, skySea: 0x3c7fc0 },
    sun: 0xffd79a, sunK: 3.5, dir: [0, 0, 0], hemi: 0xdfe6fa, ground: 0x9a7a8c, hemiK: 1.6, cloud: 0xffe6cf, water: [0x5ed0c8, 0x46a6cc, 0x3473b8, 0xb9d6df],
    wind: 0.45, season: [0.94, 0.34, 0.3], lawn: 0xdcc870, snow: 0,
  },
  snow: {
    sky: { skyZenith: 0x47567f, skyUpper: 0x7484ad, skyHorizon: 0xf0bfae, skyGlow: 0xffa87c, skyLine: 0xffd9c4, skySeaHorizon: 0x9fb0cc, skySea: 0x4a6a98 },
    sun: 0xffc4a0, sunK: 1.5, dir: [0, 0, 0], hemi: 0xb4c2ee, ground: 0x6a6a98, hemiK: 1.5, cloud: 0xb9b6d2, water: [0x7fbcc6, 0x4f8cb0, 0x355f92, 0x9fb0cc],
    wind: 0.3, season: [0.5, 0.2, 0], lawn: 0xa9b0a0, snow: 1,
  },
  show: {
    sky: { skyZenith: 0x0a1238, skyUpper: 0x18296a, skyHorizon: 0x3f5c9c, skyGlow: 0x5a78b8, skyLine: 0x7fa6cf, skySeaHorizon: 0x2f8290, skySea: 0x10305c },
    sun: 0xa4d0ff, sunK: 1.2, dir: [0, 0, 0], hemi: 0x6f86dc, ground: 0x34406c, hemiK: 1.15, cloud: 0x3d4c86, water: [0x2f9f9c, 0x1f6a92, 0x123a6e, 0x2f8290],
    wind: 0.35, season: [0, 0, 0], lawn: 0x8fae78, snow: 0,
  },
};

type Step = (t: number) => void;
/** Where the hunting cub's nose goes into the snow. */
const HOLE = [13.4, 4.7] as const;

export function living(rig: SeaRig, moment: Moment, island: number): void {
  const view = rig.view;
  const zone = view.layout.zones[island]!;
  const f = zoneFrame(zone);
  const R = zone.radius;
  const air = AIR[moment];
  const [snowy, show] = [moment === 'snow', moment === 'show'];
  const steps: Step[] = [];
  const g = new Group();
  g.name = 'living';
  view.stage.add(g);

  // The wind runs from the back left of the island towards the right of its port.
  const from = f.at(-R * 0.5, -R * 0.3, 5);
  const wind = f.at(R * 0.5, R * 0.62).sub(from).setY(0).normalize();
  sunFrom(show ? f.at(56, 40, 60) : snowy ? f.at(30, -60, 34) : f.at(62, -52, 58));
  climate();
  if (show) finish();
  else {
    grass();
    trees();
    leaves();
    folk();
    if (snowy) lights(), snowfall(), splash();
  }
  view.onFrame((dt) => {
    time += dt;
    CLIMATE.uWind.value.w = time;
    for (const step of steps) step(time);
  });

  function sunFrom(p: Vector3): void {
    const d = p.sub(f.at(0, 0)).normalize();
    const dir = (view.stage as unknown as { sunDir: { x: number; y: number; z: number } }).sunDir;
    Object.assign(dir, { x: d.x, y: d.y, z: d.z });
  }

  /** Light, sky, sea and season; written before every render, after the sea's own weather. */
  function climate(): void {
    const st = view.stage;
    CLIMATE.uWind.value.set(wind.x, wind.z, air.wind, 0);
    CLIMATE.uSeason.value.set(...air.season);
    CLIMATE.uLawn.value.set(air.lawn);
    CLIMATE.uCloudTint.value.set(air.cloud);
    CLIMATE.uSnow.value = air.snow;
    if (snowy) CLIMATE.uLeafA.value.set(0x5d8f78), CLIMATE.uLeafB.value.set(0x86a384);
    const water = st.scene.getObjectByName('water') as Mesh | undefined;
    const u = (water?.material as ShaderMaterial | undefined)?.uniforms;
    if (u?.['uDeep']) for (const [i, k] of (['uShallow', 'uMid', 'uDeep', 'uSky'] as const).entries()) (u[k]!.value as Color).set(air.water[i]!);
    if (show && u?.['uGlint']) (u['uGlint'].value as Color).set(0x9fffe0);
    const c = new Color();
    const sky = Object.entries(air.sky).map(([k, hex]) => [SKY_UNIFORMS[k as keyof typeof SKY_UNIFORMS].value, c.set(hex).getRGB({ r: 0, g: 0, b: 0 }, 'srgb')] as const);
    const sun = SKY_UNIFORMS.skySun.value;
    const dir = (st as unknown as { sunDir: { x: number; y: number; z: number } }).sunDir;
    const render = st.render.bind(st);
    st.render = () => {
      for (const [v, k] of sky) Object.assign(v, { x: k.r, y: k.g, z: k.b });
      Object.assign(sun, dir);
      st.sun.color.set(air.sun), (st.sun.intensity = air.sunK);
      st.hemi.color.set(air.hemi), st.hemi.groundColor.set(air.ground), (st.hemi.intensity = air.hemiK);
      render();
    };
  }

  /** Tall grass in swathes, short by the walks and before the props: one draw, bent by the gust and parted by the kid. */
  function grass(): void {
    const { layout, dressing } = view;
    const lawn = lawnTest([zone], zone.plots, [...dressing.paths, ...dressing.bridges], dressing.occupancy, 8.5);
    const rand = seededRandom(41);
    const spots: { x: number; z: number; h: number; tone: number }[] = [];
    const paths = dressing.paths.filter((p) => Math.hypot(p.ax - zone.x, p.az - zone.z) < R + 6);
    const wayside = (x: number, z: number): number => Math.min(...paths.map((p) => segment(x, z, p)));
    const swathe = (x: number, z: number): number => 0.5 + 0.28 * Math.sin(x * 0.31 + z * 0.13 + 1) + 0.28 * Math.cos(z * 0.27 - x * 0.17);
    for (let i = 0; i < 26000 && spots.length < (snowy ? 1500 : 5200); i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * (R - 1);
      const [x, z] = [zone.x + Math.cos(a) * d, zone.z + Math.sin(a) * d];
      const w = swathe(x, z);
      if (w < 0.42 || !lawn.open(x, z)) continue;
      const plot = Math.min(...zone.plots.map((p) => Math.hypot(p.x - x, p.z - z)));
      if (plot < 3.4) continue;
      const room = Math.min(1, (wayside(x, z) - 1.4) / 3.2, (plot - 3) / 4);
      spots.push({ x, z, h: (0.28 + 0.62 * Math.max(0, room)) * (0.75 + 0.5 * rand()) * Math.min(1, 0.5 + (w - 0.42) * 3), tone: w });
    }
    void layout;
    const pos: number[] = [];
    const col: number[] = [];
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2 + 0.4;
      const [cx, cz, lean] = [Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.16 + (b % 3) * 0.07];
      const [wx, wz] = [-Math.sin(a) * 0.055, Math.cos(a) * 0.055];
      const top = 0.8 + (b % 3) * 0.14;
      pos.push(cx - wx, 0, cz - wz, cx + wx, 0, cz + wz, cx + Math.cos(a) * lean, top, cz + Math.sin(a) * lean);
      col.push(0.72, 0.76, 0.7, 0.72, 0.76, 0.7, 1.35, 1.3, 1.05);
    }
    const blade = new BufferGeometry();
    blade.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    blade.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
    blade.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    const kid = { value: new Vector3() };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, CLIMATE, { uKid: kid });
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uKid;\n${GUST_GLSL}`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
        .replace('#include <project_vertex>', `vec4 wpos = instanceMatrix * vec4(transformed, 1.0);
vec2 root = instanceMatrix[3].xz;
float hh = position.y, tall = wpos.y;
float gg = gustAt(root);
vec2 away = root - uKid.xz;
float part = smoothstep(1.3, 0.3, length(away)) * hh;
wpos.xz += uWind.xy * (gg * 0.95 + 0.1 * sin(uWind.w * 3.0 + root.x * 1.3 + root.y)) * hh * hh * (0.4 + tall) + normalize(away + 1e-3) * part * 0.5;
wpos.y -= (gg * 0.42 + part * 0.6) * hh * tall;
vColor.xyz *= 1.0 + gg * hh * 0.75;
vec4 mvPosition = viewMatrix * wpos;
gl_Position = projectionMatrix * mvPosition;`);
    };
    const mesh = new InstancedMesh(blade, m, spots.length);
    const [o, c, dry] = [new Object3D(), new Color(), new Color()];
    spots.forEach((p, i) => {
      o.position.set(p.x, -0.02, p.z);
      o.rotation.y = rand() * 6.28;
      o.scale.set(1 + p.h * 0.4, p.h, 1 + p.h * 0.4);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      lawnColour(CAMPUS.palette, p.x, p.z, c).lerp(dry.set(snowy ? 0xe6e4ee : p.tone > 0.72 ? 0xf2c264 : 0xd3cf74), (snowy ? 0.5 : 0.3) + 0.5 * Math.min(1, Math.max(0, p.tone - 0.45) * 2));
      mesh.setColorAt(i, c);
    });
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = 'meadow';
    g.add(mesh);
    steps.push(() => kid.value.set(focus.x, 0, focus.z));
  }

  /** Two old maples on the rim, crowns leaning with the wind. */
  function trees(): void {
    for (const [u, v, k, seed] of [[-3, 21.5, 1.5, 1], [5.5, 20.5, 1.15, 2], [3, -21, 1.35, 3]] as const) {
      const rand = seededRandom(seed * 77);
      const at = f.at(u, v);
      const parts = [limb([[0, -0.2, 0, 0.5], [0.1, 1.2, 0, 0.34], [0.35, 2.4, 0.1, 0.28], [0.9, 3.6, 0.1, 0.2]], 0x7a4a3a, 6), limb([[0.3, 2.1, 0.1, 0.2], [-0.4, 3.0, 0.4, 0.14], [-0.8, 3.8, 0.5, 0.1]], 0x7a4a3a, 5)];
      const blobs = [[0.9, 4.4, 0, 1.7], [-0.7, 4.2, 0.6, 1.2], [2.1, 4.0, 0.5, 1.15], [1.5, 5.5, -0.4, 1.15], [0.4, 3.9, -1.1, 1.1], [2.9, 4.7, -0.2, 0.8]] as const;
      const tones = [0xd8432c, 0xee6a2e, 0xf6a13a];
      for (const [x, y, z, r] of blobs) {
        const b = facet(new IcosahedronGeometry(r, 1), tones[Math.floor(rand() * 3)]!, x, y, z);
        const [p, c, k2] = [b.getAttribute('position'), b.getAttribute('color') as BufferAttribute, new Color()];
        for (let i = 0; i < p.count; i++) {
          const n = 0.92 + rand() * 0.02;
          p.setXYZ(i, x + (p.getX(i) - x) * n, y + (p.getY(i) - y) * n * 0.88, z + (p.getZ(i) - z) * n);
          k2.fromBufferAttribute(c, i).multiplyScalar(0.62 + 0.5 * Math.min(1, Math.max(0, (p.getY(i) - y) / r + 0.55)));
          c.setXYZ(i, k2.r, k2.g, k2.b);
        }
        b.computeVertexNormals();
        parts.push(b);
      }
      const geo = sceneryGeometry(join(parts));
      const [p, sway] = [geo.getAttribute('position'), new Float32Array(geo.getAttribute('position').count)];
      for (let i = 0; i < sway.length; i++) sway[i] = Math.min(1.5, Math.max(0, p.getY(i) - 2) * 0.42);
      geo.setAttribute('sway', new BufferAttribute(sway, 1));
      const tree = new Mesh(geo, view.kit.scenery);
      tree.position.copy(at).setY(-0.05);
      tree.rotation.y = Math.atan2(-wind.z, wind.x);
      tree.scale.setScalar(k);
      tree.castShadow = tree.receiveShadow = true;
      g.add(tree);
    }
  }

  /** Leaves: drifts on the ground under the trees, and a few on the wind. */
  function leaves(): void {
    if (snowy) return;
    const rand = seededRandom(9);
    const leaf = new BufferGeometry();
    leaf.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.2, 0.13, 0.05, 0, 0, 0, 0.22, 0, 0, -0.2, 0, 0, 0.22, -0.13, 0.05, 0]), 3));
    leaf.computeVertexNormals();
    const fly = 40;
    const lie = 420;
    const mesh = new InstancedMesh(leaf, new MeshLambertMaterial({ side: DoubleSide }), fly + lie);
    mesh.frustumCulled = false;
    const tones = [0xd8432c, 0xf07a2e, 0xf6b03a, 0xc9362e, 0xffcf5a];
    const [o, c] = [new Object3D(), new Color()];
    for (let i = 0; i < fly + lie; i++) mesh.setColorAt(i, c.set(tones[Math.floor(rand() * tones.length)]!));
    const heaps = [[-3, 19], [5, 18.5], [3, -18.5], [12, 6.5], [15, -7]] as const;
    for (let i = 0; i < lie; i++) {
      const [u, v] = heaps[i % heaps.length]!;
      const a = rand() * 6.28;
      const d = rand() ** 0.8 * (i % 5 > 2 ? 3 : 4.5);
      o.position.copy(f.at(u + Math.cos(a) * d, v + Math.sin(a) * d, 0.05 + rand() * 0.05));
      o.rotation.set(rand() * 0.5, rand() * 6.28, rand() * 0.5);
      o.scale.setScalar(0.8 + rand() * 0.6);
      o.updateMatrix();
      mesh.setMatrixAt(fly + i, o.matrix);
    }
    const seeds = Array.from({ length: fly }, () => [(rand() + 0.53) % 1, (rand() + rand() - 1) * 9, rand(), rand() * 6.28] as const);
    const side = new Vector3(-wind.z, 0, wind.x);
    steps.push((t) => {
      seeds.forEach(([p, across, h, ph], i) => {
        const run = ((p + t * 0.06) % 1) * 46;
        const y = 0.5 + h * h * 6 + Math.sin(run * 0.35 + ph) * 0.7;
        o.position.set(from.x + wind.x * run, y, from.z + wind.z * run).addScaledVector(side, across + Math.sin(run * 0.25 + ph) * 1.2);
        o.rotation.set(t * 2 + ph, ph * 2 + t, t * 1.4 + ph);
        o.scale.setScalar(1.15);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    g.add(mesh);
  }

  /** Dusk: pools of lantern light at every activity, lit names, lamp halos. */
  function lights(): void {
    zone.plots.forEach((p, i) => CLIMATE.uPools.value[i]?.set(p.x, p.z, 7.5, 0.8));
    const lamps = f.at(R * 0.47, 0);
    CLIMATE.uPools.value[7]!.set(lamps.x, lamps.z, 6, 0.4);
    const glowGround = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float d = 1.0 - smoothstep(0.0, 1.0, length(vUv)); gl_FragColor = vec4(vec3(1.0, 0.52, 0.18) * d * d * 0.42, 1.0); }',
    });
    const discs = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowGround, zone.plots.length);
    const m = new Matrix4();
    zone.plots.forEach((p, i) => discs.setMatrixAt(i, m.makeScale(6.4, 1, 6.4).setPosition(p.x, 0.09, p.z)));
    discs.frustumCulled = false;
    g.add(discs);
    // Names read as lit panels.
    const lit = new Set<unknown>();
    steps.push(() => view.props.group.traverse((o) => {
      const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
      if (!mat || Array.isArray(mat) || !mat.map || lit.has(mat)) return;
      lit.add(mat);
      mat.emissive?.set(0xffe2b8);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = 0.75;
      mat.needsUpdate = true;
    }));

    const posts = view.dressing.districts.flatMap((d) => d.placements).filter((p) => /lamp|lantern/.test(p.id) && Math.hypot(p.x - zone.x, p.z - zone.z) < R + 2);
    g.add(dots(new Float32Array(posts.flatMap((p) => [p.x, 2.35, p.z])), new Float32Array(posts.length).fill(64), [0.8, 0.5, 0.2], 5));
  }

  /** The finish show: a fox of northern lights runs in from the finished island and dives at the one that opens; colour spreads over it from the dock. */
  function finish(): void {
    stars();
    const port = f.at(R, 0);
    const gate = { x: zone.x, z: zone.z, radius: R + 10, fromX: port.x, fromZ: port.z, front: 31 };
    steps.push(() => setWakes([gate]));
    zone.plots.forEach((p, i) => { if (i < 9 && Math.hypot(p.x - port.x, p.z - port.z) < 30) CLIMATE.uPools.value[i]!.set(p.x, p.z, 8, 0.9); });
    const uT = { value: 0 };
    steps.push((t) => (uT.value = t));
    const k = 16.5;
    const at = f.at(-14, -3, 35);
    const [dive, turn] = [0.86, -Math.PI / 2 - 0.3];
    const body = new Mesh(cub('leap').rotateX(dive).rotateY(turn), new ShaderMaterial({
      vertexColors: true, transparent: true, blending: AdditiveBlending, uniforms: { uT },
      vertexShader: 'varying vec3 vP; varying vec3 vC; varying vec3 vN; varying vec3 vV; void main() { vP = position; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec3 vP; varying vec3 vC; varying vec3 vN; varying vec3 vV;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          float ray = 0.75 + 0.25 * sin(vP.x * 9.0 + sin(vP.y * 5.0 + uT) * 1.5 + uT * 2.0);
          vec3 c = mix(vec3(0.75, 0.32, 0.95), vec3(0.2, 1.0, 0.66), smoothstep(-1.3, 0.2, -vP.x));
          c = mix(c, vec3(0.5, 1.0, 0.8), smoothstep(0.3, 1.0, -vP.x));
          float lum = dot(vC, vec3(0.33));
          gl_FragColor = vec4(c * (0.34 + 1.25 * rim) * ray * (0.55 + 1.1 * lum), 1.0);
        }`,
    }));
    body.position.copy(at);
    body.rotation.y = Math.atan2(-f.uz, f.ux) - Math.PI / 2;
    body.scale.setScalar(k);
    body.frustumCulled = false;
    body.renderOrder = 6;
    g.add(body);
    body.updateMatrix();
    const X = new Vector3(1, 0, 0);
    const tip = new Vector3(0, 0.86, -1.36).applyAxisAngle(X, -0.42).add(new Vector3(0, 0.75, 0)).applyAxisAngle(X, dive).applyAxisAngle(new Vector3(0, 1, 0), turn).applyMatrix4(body.matrix);
    const eye = new Vector3(-0.15, 0.86, 0.83).applyAxisAngle(X, -0.42).add(new Vector3(0, 0.75, 0)).applyAxisAngle(X, dive).applyAxisAngle(new Vector3(0, 1, 0), turn).applyMatrix4(body.matrix);
    g.add(dots(new Float32Array([eye.x, eye.y, eye.z]), new Float32Array([30]), [1, 1, 0.9], 9));
    aurora(uT, tip);
    sparks();
  }

  /** Northern lights: curtains hung from lines given as [metres across, height, metres behind the island, how tall]. */
  function aurora(uT: { value: number }, tip: Vector3): void {
    const rel = tip.clone().sub(f.at(0, 0));
    const [tu, tv] = [rel.x * f.ux + rel.z * f.uz, rel.x * f.uz - rel.z * f.ux];
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uT },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vUv;
        void main() {
          float x = vUv.x * 60.0, y = vUv.y;
          float ray = 0.55 + 0.25 * sin(x * 1.7 + uT * 0.6) + 0.2 * sin(x * 4.1 - uT * 0.9 + sin(x * 0.6) * 2.0);
          float foot = smoothstep(0.0, 0.07, y), fall = pow(clamp(1.0 - y, 0.0, 1.0), 1.5);
          vec3 c = mix(vec3(0.16, 1.0, 0.62), vec3(0.32, 0.5, 1.0), smoothstep(0.1, 0.5, y));
          c = mix(c, vec3(0.85, 0.3, 0.9), smoothstep(0.4, 0.95, y));
          float ends = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          gl_FragColor = vec4(c * foot * fall * ray * ends * 0.7, 1.0);
        }`,
    });
    const curtains = [
      [[tv, tip.y - 1, -tu, 3], [tv - 7, tip.y + 2, 4 - tu, 9], [tv - 16, tip.y - 3, 14 - tu, 18], [tv - 34, tip.y + 4, 34 - tu, 30], [tv - 60, tip.y + 2, 60 - tu, 40], [tv - 120, tip.y + 20, 90 - tu, 50]],
      [[190, 84, 190, 40], [120, 64, 210, 46], [60, 78, 220, 50], [0, 62, 230, 46], [-60, 80, 230, 50], [-130, 60, 220, 50], [-200, 80, 200, 44]],
    ] as const;
    for (const pts of curtains) {
      const curve = new CatmullRomCurve3(pts.map(([v, y, d]) => f.at(-d, v, y)));
      const tall = new CatmullRomCurve3(pts.map(([, , , h]) => new Vector3(h, 0, 0)));
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      const n = 150;
      for (let i = 0; i <= n; i++) {
        const s1 = i / n;
        const p = curve.getPoint(s1);
        const h = tall.getPoint(s1).x;
        p.y += Math.sin(s1 * 38) * h * 0.05;
        pos.push(p.x, p.y, p.z, p.x, p.y + h, p.z);
        uv.push(s1, 0, s1, 1);
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
      }
      const b = new BufferGeometry();
      b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      b.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      b.setIndex(idx);
      const mesh = new Mesh(b, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      g.add(mesh);
    }
  }

  function stars(): void {
    const rand = seededRandom(5);
    const n = 420;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [a, e] = [rand() * 6.28, 0.1 + rand() * 1.1];
      pos.set([zone.x + Math.cos(a) * Math.cos(e) * 700, Math.sin(e) * 700, zone.z + Math.sin(a) * Math.cos(e) * 700], i * 3);
      size[i] = 2.2 + rand() ** 5 * 7;
    }
    g.add(dots(pos, size, [0.85, 0.92, 1], 3));
  }

  /** Sparks that rain from the light fox's paws on the island. */
  function sparks(): void {
    const rand = seededRandom(15);
    const n = 260;
    const pos = new Float32Array(n * 3);
    const seeds = Array.from({ length: n }, () => [rand(), rand() * 6.28, Math.sqrt(rand())] as const);
    const pts = dots(pos, new Float32Array(n).map(() => 2.5 + rand() ** 2 * 7), [0.6, 1, 0.75], 7);
    steps.push((t) => {
      seeds.forEach(([p, a, d], i) => {
        const q = (p + t * 0.08) % 1;
        const w = 4 + q * R * 0.8;
        const at = f.at(-10 + Math.cos(a) * d * w, 9 - q * 7 + Math.sin(a) * d * w, 40 * (1 - q) ** 1.4 + 1);
        pos.set([at.x, at.y, at.z], i * 3);
      });
      pts.geometry.getAttribute('position').needsUpdate = true;
    });
    g.add(pts);
  }

  /** Falling snow in a box that goes with the camera: all in the vertex program, one draw. */
  function snowfall(): void {
    const n = 1400;
    const rand = seededRandom(23);
    const b = new BufferGeometry();
    b.setAttribute('position', new BufferAttribute(new Float32Array(n * 3).map(() => rand()), 3));
    const uT = { value: 0 };
    const p = new Points(b, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT, uWind: CLIMATE.uWind },
      vertexShader: /* glsl */ `
        uniform float uT; uniform vec4 uWind; varying float vA;
        void main() {
          vec3 box = vec3(34.0, 16.0, 34.0), q = position * box;
          q.y -= uT * (1.0 + position.x * 0.8);
          q.xz += uWind.xy * uT * 0.9 + vec2(sin(uT * 0.8 + position.z * 40.0), cos(uT * 0.7 + position.x * 40.0)) * 0.5;
          vec3 at = cameraPosition + mod(q - cameraPosition, box) - box * 0.5;
          vec4 mv = viewMatrix * vec4(at, 1.0);
          vA = smoothstep(1.5, 4.0, -mv.z) * step(0.0, at.y);
          gl_PointSize = min(16.0, (58.0 + 50.0 * position.y) / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.97, 0.98, 1.0), vA * 0.92 * smoothstep(1.0, 0.55, d)); }',
    }));
    p.frustumCulled = false;
    p.renderOrder = 8;
    steps.push((t) => (uT.value = t));
    g.add(p);
  }

  /** The mound and the crumbs the diving cub threw up. */
  function splash(): void {
    const rand = seededRandom(3);
    const puff = Array.from({ length: 30 }, () => {
      const [a, d] = [rand() * 6.28, 0.45 + rand() * 0.55];
      return facet(new IcosahedronGeometry(0.05 + rand() ** 3 * 0.17, 0), 0xf4f7ff, Math.cos(a) * d, 0.05 + rand() * d * 0.9, Math.sin(a) * d);
    });
    puff.push(facet(new IcosahedronGeometry(0.74, 1).scale(1, 0.55, 1), 0xf4f7ff, 0, 0.02, 0));
    const burst = new Mesh(sceneryGeometry(join(puff)), new MeshLambertMaterial({ vertexColors: true }));
    burst.position.copy(f.at(...HOLE, 0));
    g.add(burst);
  }

  function dots(pos: Float32Array, size: Float32Array, c: readonly [number, number, number], order: number): Points {
    const b = new BufferGeometry();
    b.setAttribute('position', new BufferAttribute(pos, 3));
    b.setAttribute('size', new BufferAttribute(size, 1));
    const p = new Points(b, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uC: { value: new Vector3(...c) } },
      vertexShader: 'attribute float size; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 1.6; }',
      fragmentShader: 'uniform vec3 uC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uC * (smoothstep(1.0, 0.0, d) * 0.6 + smoothstep(0.35, 0.1, d)), 1.0); }',
    }));
    p.frustumCulled = false;
    p.renderOrder = order;
    return p;
  }

  /** Fox cubs that play, hunt and sleep, a heron fishing in the stream, geese going south. */
  function folk(): void {
    const fur = new MeshLambertMaterial({ vertexColors: true });
    const put = (geo: BufferGeometry, u: number, v: number, y: number, faceTo: readonly [number, number], k: number): Mesh => {
      const m = new Mesh(sceneryGeometry(geo), snowy ? fur : view.kit.scenery);
      m.geometry.deleteAttribute('sway');
      m.geometry.setAttribute('sway', new BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count), 1));
      m.position.copy(f.at(u, v, y));
      const to = f.at(...faceTo);
      m.rotation.y = Math.atan2(to.x - m.position.x, to.z - m.position.z);
      m.scale.setScalar(k);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const cubs: readonly (readonly [Pose, number, number, number, readonly [number, number], number])[] = snowy
      ? [['dive', 13.2, 5.3, -0.12, HOLE, 1.25], ['sit', 9.6, 5.6, 0, HOLE, 1.25], ['curl', -9.6, -6.4, 0, [10, 0], 1.4]]
      : [['leap', 13.7, 5.7, 0.2, [10.2, 3.4], 1.2], ['bow', 10.2, 3.4, 0, [14, 5.4], 1.3], ['curl', -9.6, -6.4, 0, [10, 0], 1.4]];
    for (const [pose, u, v, y, to, k] of cubs) put(cub(pose), u, v, y, to, k);
    put(heron(), 8.7, -4.5, -0.1, [9.4, 0], 0.95);
    if (!snowy) geese();
  }

  /** Geese going south on the wind: the season passes over every island. */
  function geese(): void {
    const parts: BufferGeometry[] = [];
    const lead = f.at(-40, -14, 31);
    const side = new Vector3(-wind.z, 0, wind.x);
    for (let i = -6; i <= 6; i++) {
      const p = lead.clone().addScaledVector(wind, -Math.abs(i) * 2.6).addScaledVector(side, i * 2.2 + (i % 2) * 0.4);
      p.y += (i % 3) * 0.4;
      const flap = 0.5 + 0.5 * Math.sin(i * 2.1);
      const [t, w] = [wind, side];
      const q = (a: number, b: number, y: number): [number, number, number] => [p.x + t.x * a + w.x * b, p.y + y, p.z + t.z * a + w.z * b];
      parts.push(plate([q(1.3, 0, 0), q(0.1, 0.16, 0), q(-0.8, 0, 0), q(0.1, -0.16, 0)], 0.16, 0x5a5568));
      for (const k of [-1, 1]) parts.push(plate([q(0.4, 0, 0.05), q(0, k * 1.5, 0.3 + flap * 0.9), q(-0.4, 0, 0.05)], 0.06, 0x7a7488));
    }
    g.add(new Mesh(sceneryGeometry(join(parts)), new MeshLambertMaterial({ vertexColors: true })));
  }

}

let time = 3;

function segment(x: number, z: number, s: { ax: number; az: number; bx: number; bz: number }): number {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
}
