import {
  AdditiveBlending, BufferAttribute, CatmullRomCurve3, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PlaneGeometry, Points, Quaternion, ShaderMaterial, Vector3, type MeshStandardMaterial,
} from 'three';
import type { SeaRig } from '../boot/sea';
import { focus } from '../player/attention';
import { BEAST_TURN, beastAt, beastScale, zoneFrame, type Frame } from '../world/land-plan';
import { CLIMATE, GUST_GLSL } from '../world/climate';
import { FOX_TAIL, foxEyes, foxFace, MOOD } from '../world/beasts';
import { lawnTest } from '../world/ground-scatter';
import { lawnColour } from '../world/lawn-colour';
import { limb, join, plate } from '../world/loft';
import { facet } from '../world/landmarks/shapes';
import { CAMPUS } from '../world/look';
import { seededRandom } from '../world/random';
import { sceneryGeometry } from '../world/scenery';
import { SKY_UNIFORMS } from '../world/sky';
import { cub, hare, heron, kite, type Pose } from './folk';

/** Rough picture of a living island: `gust` = the sleeping fox breathes out over its autumn; `foxfire` = its island is finished, it is up and paints the sky. */
export type Moment = 'gust' | 'foxfire';

interface Air {
  readonly sky: Partial<Record<keyof typeof SKY_UNIFORMS, number>>;
  readonly sun: number; readonly sunK: number; readonly dir: readonly [number, number, number];
  readonly hemi: number; readonly ground: number; readonly hemiK: number;
  readonly cloud: number; readonly water: readonly [number, number, number, number];
  readonly wind: number; readonly season: readonly [number, number, number]; readonly lawn: number;
}
const AIR: Record<Moment, Air> = {
  gust: {
    sky: { skyZenith: 0x3f6fb4, skyUpper: 0x7ba4d2, skyHorizon: 0xffdca8, skyGlow: 0xffb35c, skyLine: 0xfff0cf, skySeaHorizon: 0xb9d6df, skySea: 0x3c7fc0 },
    sun: 0xffd79a, sunK: 3.5, dir: [0, 0, 0], hemi: 0xdfe6fa, ground: 0x9a7a8c, hemiK: 1.6, cloud: 0xffe6cf, water: [0x5ed0c8, 0x46a6cc, 0x3473b8, 0xb9d6df],
    wind: 1, season: [0.94, 0.34, 0.3], lawn: 0xdcc870,
  },
  foxfire: {
    sky: { skyZenith: 0x0a1238, skyUpper: 0x18296a, skyHorizon: 0x3f5c9c, skyGlow: 0x5a78b8, skyLine: 0x7fa6cf, skySeaHorizon: 0x2f8290, skySea: 0x10305c },
    sun: 0xa4d0ff, sunK: 1.2, dir: [0, 0, 0], hemi: 0x6f86dc, ground: 0x34406c, hemiK: 1.15, cloud: 0x3d4c86, water: [0x2f9f9c, 0x1f6a92, 0x123a6e, 0x2f8290],
    wind: 0.35, season: [0.9, 0.3, 0], lawn: 0x8fae78,
  },
};

type Step = (t: number) => void;

export function living(rig: SeaRig, moment: Moment, island: number): void {
  const view = rig.view;
  const zone = view.layout.zones[island]!;
  const f = zoneFrame(zone);
  const R = zone.radius;
  const air = AIR[moment];
  const night = moment === 'foxfire';
  const steps: Step[] = [];
  const g = new Group();
  g.name = 'living';
  view.stage.add(g);
  const s = beastScale(R);
  const beast = new Matrix4().compose(f.at(...beastAt(R), -0.05), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), f.yaw + BEAST_TURN), new Vector3(s, s, s));
  const face = foxFace();
  const head = beast.clone().multiply(new Matrix4().makeTranslation(face.at)).multiply(new Matrix4().makeRotationY(face.turn));
  const nose = new Vector3(0, -0.6, 4.4).applyMatrix4(head);

  // The wind is the fox's breath: from its nose across the island towards the right of the port.
  const wind = f.at(R * 0.5, R * 0.62).sub(nose).setY(0).normalize();
  sunFrom(night ? f.at(56, 40, 60) : f.at(62, -52, 58));
  climate();
  grass();
  trees();
  leaves();
  if (night) lights();
  else breath();
  folk();
  void kids();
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
    if (night) CLIMATE.uLeafA.value.set(0xc4405a), CLIMATE.uLeafB.value.set(0xd98a4a);
    const water = st.scene.getObjectByName('water') as Mesh | undefined;
    const u = (water?.material as ShaderMaterial | undefined)?.uniforms;
    if (u?.['uDeep']) for (const [i, k] of (['uShallow', 'uMid', 'uDeep', 'uSky'] as const).entries()) (u[k]!.value as Color).set(air.water[i]!);
    if (night && u?.['uGlint']) (u['uGlint'].value as Color).set(0x9fffe0);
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
    for (let i = 0; i < 26000 && spots.length < 5200; i++) {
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
      lawnColour(CAMPUS.palette, p.x, p.z, c).lerp(dry.set(night ? 0x7fa88a : p.tone > 0.72 ? 0xf2c264 : 0xd3cf74), 0.3 + 0.5 * Math.min(1, Math.max(0, p.tone - 0.45) * 2));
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
      const tones = night ? [0x8f3350, 0xa8485a, 0xb86a4c] : [0xd8432c, 0xee6a2e, 0xf6a13a];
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

  /** Leaves: drifts on the ground under the trees, and a stream of them riding the breath. */
  function leaves(): void {
    const rand = seededRandom(9);
    const leaf = new BufferGeometry();
    leaf.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.2, 0.13, 0.05, 0, 0, 0, 0.22, 0, 0, -0.2, 0, 0, 0.22, -0.13, 0.05, 0]), 3));
    leaf.computeVertexNormals();
    const fly = night ? 40 : 230;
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
    const seeds = Array.from({ length: fly }, () => [rand(), (rand() + rand() - 1) * 9, rand(), rand() * 6.28] as const);
    const side = new Vector3(-wind.z, 0, wind.x);
    steps.push((t) => {
      seeds.forEach(([p, across, h, ph], i) => {
        const run = ((p + t * 0.06) % 1) * 46;
        const y = 0.5 + h * h * 6 + Math.sin(run * 0.35 + ph) * 0.7;
        o.position.set(nose.x + wind.x * run, y, nose.z + wind.z * run).addScaledVector(side, across + Math.sin(run * 0.25 + ph) * 1.2);
        o.rotation.set(t * 2 + ph, ph * 2 + t, t * 1.4 + ph);
        o.scale.setScalar(night ? 0.8 : 1.15);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    g.add(mesh);
  }

  /** The breath itself: brush strokes that swell, thin out and curl, fanning from the fox's nose over the meadow. */
  function breath(): void {
    const side = new Vector3(-wind.z, 0, wind.x);
    const eye = f.at(24.6, 2.7, 5);
    const pos: number[] = [];
    const stroke = (across: number, y: number, from: number, len: number, curl: number, wide: number, spread = 0): void => {
      const n = 46;
      const line: Vector3[] = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const run = Math.min(k / 0.55, 1);
        const p = new Vector3(nose.x, y, nose.z).addScaledVector(wind, from + run * len).addScaledVector(side, across + run * spread + Math.sin(run * 3 + across) * 0.7);
        p.y += Math.sin(run * 4 + across) * 0.4;
        if (k > 0.55) {
          const q = (k - 0.55) / 0.45;
          const a = q * Math.PI * 2 * 1.25;
          const rr = curl * (1 - 0.62 * q);
          p.addScaledVector(wind, Math.sin(a) * rr);
          p.y += curl - Math.cos(a) * rr - curl * 0.38 * q * 0;
        }
        line.push(p);
      }
      const edge = line.map((p, i) => {
        const t = line[Math.min(n, i + 1)]!.clone().sub(line[Math.max(0, i - 1)]!).normalize();
        const w = wide * Math.sin(Math.PI * Math.min(1, (i / n) * 0.96 + 0.02)) ** 0.8;
        const o = t.cross(eye.clone().sub(p).normalize()).normalize().multiplyScalar(w);
        return [p.clone().add(o), p.clone().sub(o)] as const;
      });
      for (let i = 0; i < n; i++) {
        const [[a1, b1], [a2, b2]] = [edge[i]!, edge[i + 1]!];
        for (const q of [a1, b1, a2, a2, b1, b2]) pos.push(q.x, q.y, q.z);
      }
    };
    stroke(0, nose.y, 0.6, 9, 1.15, 0.13, 0.5);
    stroke(-0.3, nose.y - 1.0, 0.9, 5, 0.75, 0.11, -1.5);
    stroke(0.6, nose.y - 1.3, 8, 13, 1.1, 0.12, 0.5);
    stroke(-6, 1.7, 9, 8, 0.6, 0.08);
    stroke(-9, 1.3, 14, 9, 0.6, 0.08);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.add(new Mesh(geo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide })));
  }

  /** The night: pools of lantern light at every activity, lit names, fireflies, stars, and the fires from the fox's tail. */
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

    const eyes = new Mesh(join(foxEyes().filter((_, i) => i % 4 === 1)).applyMatrix4(new Matrix4().makeTranslation(0, 0, 0.02)), new MeshBasicMaterial({ color: new Color(0xffc64a).multiplyScalar(1.25) }));
    eyes.applyMatrix4(head);
    g.add(eyes, rings());

    const tip = new Vector3(...(FOX_TAIL[FOX_TAIL.length - 1]!.slice(0, 3) as [number, number, number])).applyMatrix4(beast);
    aurora(tip);
    const posts = view.dressing.districts.flatMap((d) => d.placements).filter((p) => /lamp|lantern/.test(p.id) && Math.hypot(p.x - zone.x, p.z - zone.z) < R + 2);
    g.add(dots(new Float32Array(posts.flatMap((p) => [p.x, 2.35, p.z])), new Float32Array(posts.length).fill(44), [0.62, 0.36, 0.13], 5));
    stars();
    sparks(tip);
  }

  /** A ring of light round the tail for every finished activity. */
  function rings(): Mesh {
    const at = (t: number): [number, number, number, number] => {
      const i = Math.min(FOX_TAIL.length - 2, Math.floor(t));
      const [p, q] = [FOX_TAIL[i]!, FOX_TAIL[i + 1]!];
      return [0, 1, 2, 3].map((k) => p[k]! + (q[k]! - p[k]!) * (t - i)) as [number, number, number, number];
    };
    const parts = zone.plots.map((_, i) => {
      const t = 1.75 + i * 0.46;
      const [lo, hi] = [at(t - 0.035), at(t + 0.035)];
      return limb([[lo[0], lo[1], lo[2], lo[3] * 1.07], [hi[0], hi[1], hi[2], hi[3] * 1.07]], 0xffffff, 7);
    });
    const mesh = new Mesh(join(parts), new MeshBasicMaterial({ color: new Color(0x4dffc4).multiplyScalar(1.35) }));
    mesh.applyMatrix4(beast);
    return mesh;
  }

  /** Northern lights: curtains hung from one line that leaves the tail's tip and swings over the whole bay. */
  function aurora(tip: Vector3): void {
    const time0 = { value: 0 };
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uT: time0 },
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
          gl_FragColor = vec4(c * foot * fall * ray * ends * 0.8, 1.0);
        }`,
    });
    // Curtains as [bearing from the gate, slope up, metres away, slope of its height]: one leaves the tail, one hangs behind.
    const gate = f.at(24.8, 1.2, 5.2);
    const rel = tip.clone().sub(gate);
    const [tu, tv] = [-(rel.x * f.ux + rel.z * f.uz), rel.x * f.uz - rel.z * f.ux];
    const curtains = [
      [[tv / tu, rel.y / tu, tu, 0.01], [-0.06, 0.33, 60, 0.07], [0.08, 0.27, 85, 0.17], [0.24, 0.31, 120, 0.25], [0.4, 0.25, 150, 0.3], [0.62, 0.33, 180, 0.3], [0.9, 0.3, 190, 0.3]],
      [[0.9, 0.5, 240, 0.2], [0.55, 0.47, 250, 0.2], [0.28, 0.5, 260, 0.2], [0.02, 0.42, 270, 0.22], [-0.22, 0.46, 270, 0.2], [-0.42, 0.38, 260, 0.2], [-0.7, 0.42, 250, 0.2]],
    ] as const;
    for (const pts of curtains) {
      const curve = new CatmullRomCurve3(pts.map(([x, y, d]) => f.at(24.8 - d, 1.2 + x * d, 5.2 + y * d)));
      const tall = new CatmullRomCurve3(pts.map(([, , d, h]) => new Vector3(h * d, 0, 0)));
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
    steps.push((t) => (time0.value = t));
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

  /** Fireflies in the grass and fox sparks falling from the tail. */
  function sparks(tip: Vector3): void {
    const rand = seededRandom(15);
    const n = 90;
    const base = Array.from({ length: n }, (_, i) => {
      if (i >= 60) return tip.clone().add(new Vector3((rand() - 0.5) * 7, 1 - 9 * rand() ** 1.5, (rand() - 0.5) * 7));
      const a = rand() * 6.28;
      const d = Math.sqrt(rand()) * R * 0.95;
      return new Vector3(zone.x + Math.cos(a) * d, 0.5 + rand() * 2.2, zone.z + Math.sin(a) * d);
    });
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n).map((_, i) => (i < 60 ? 5 + rand() * 4 : 4 + rand() * 6));
    const pts = dots(pos, size, [0.75, 1, 0.55], 5);
    steps.push((t) => {
      base.forEach((b, i) => pos.set([b.x + Math.sin(t * 0.7 + i) * 0.6, b.y + Math.sin(t * 1.1 + i * 2) * 0.3, b.z + Math.cos(t * 0.6 + i) * 0.6], i * 3));
      pts.geometry.getAttribute('position').needsUpdate = true;
    });
    g.add(pts);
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

  /** The fox's cubs, the hares they put up, a heron off the pond, a kite. */
  function folk(): void {
    const put = (geo: BufferGeometry, u: number, v: number, y: number, faceTo: readonly [number, number], k: number): Mesh => {
      const m = new Mesh(sceneryGeometry(geo), view.kit.scenery);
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
    const cubs: readonly (readonly [Pose, number, number, number, readonly [number, number], number])[] = night
      ? [['sit', 10.6, 3.9, 0, [-20, 14], 1.4], ['sit', 10.2, 5.4, 0, [-20, 12], 1.05], ['sit', 10.4, -3.9, 0, [-14, -8], 1.15], ['curl', -9.6, -6.4, 0, [10, 0], 1.4]]
      : [['leap', 14.2, 4.5, 0.3, [10, 12], 1.2], ['run', 11.6, -4.9, 0, [13.5, 0], 1.15], ['curl', -9.6, -6.4, 0, [10, 0], 1.4]];
    for (const [pose, u, v, y, to, k] of cubs) put(cub(pose), u, v, y, to, k);
    if (night) return;
    put(hare(), 9.6, 7.0, 0.35, [7, 16], 1.25);
    put(hare(), 7.2, 8.4, 0, [3, 18], 1.1);
    geese();
    put(heron(), 1, 0.4, 7.7, [15, 16], 1.5);
    const k = put(kite(), -4, 10.6, 13.2, [26, 4], 1.35);
    k.rotateZ(-0.45);
    const hand = f.at(4.2, 5.0, 1.95);
    const mid = k.position.clone().lerp(hand, 0.5).add(new Vector3(0, -1.6, 0));
    const pts = [0, 0.25, 0.5, 0.75, 1].map((q) => hand.clone().multiplyScalar((1 - q) ** 2).addScaledVector(mid, 2 * q * (1 - q)).addScaledVector(k.position, q * q));
    g.add(new Mesh(limb(pts.map((p) => [p.x, p.y, p.z, 0.022]), 0xffffff, 3), new MeshBasicMaterial({ color: 0xfff6e4 })));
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

  /** Two classmates: one flying the kite, one at the forum's logs; at night both look up. */
  async function kids(): Promise<void> {
    for (const [skin, tint, u, v, to, act] of [['c', 0x2f7fe0, 4.2, 5.2, [-4, 10.6], 'jump'], ['b', 0xf6c445, -2, 0.35, [-7, -3.4], 'idle']] as const) {
      const a = await rig.avatars.create({ skin, tint });
      a.root.position.copy(f.at(u, v, 0.06));
      const p = f.at(to[0], to[1]);
      a.root.rotation.y = Math.atan2(p.x - a.root.position.x, p.z - a.root.position.z);
      a.play(night ? 'idle' : act);
      a.update(0.3);
      g.add(a.root);
    }
  }
}

let time = 3;

function segment(x: number, z: number, s: { ax: number; az: number; bx: number; bz: number }): number {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
}

/** Set before the islands are built: the fox's mood. */
export function wake(moment: string | null): void {
  MOOD.now = moment === 'foxfire' ? 'awake' : moment === 'gust' ? 'peek' : 'asleep';
}
export type { Frame };
