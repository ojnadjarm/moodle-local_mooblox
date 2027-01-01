import { BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, IcosahedronGeometry, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { block, join, limb } from '../world/loft';
import { paint as tint, prism } from '../world/landmarks/shapes';
import { star } from '../world/props/prop-shapes';
import { stone } from '../world/props/craft';
import { seededRandom } from '../world/random';
import { SKY_GLSL, SKY_UNIFORMS } from '../world/sky';
import { attr, group, haze, paint, place, put, type Live, type Shot } from './moments';

const SEA = -3;
const LOW = -6.1;
const [BRASS, BRASS_LO, BRASS_HI, GREEN, KELP] = [0xd9a441, 0xa8762a, 0xf2cf74, 0x4f9f8f, 0x4d7f3f];
/** Out from the island's middle along the way the road goes. */
const OUT = 2.45;

/** The sea's floor at `r` m from the middle, `a` rad off the road. */
function floorAt(r: number, a: number): number {
  const d = Math.max(0, r - 29);
  const wave = 0.16 * Math.sin(r * 0.55 + a * 9) + 0.22 * Math.sin(a * 17 + r * 0.16);
  return SEA + 0.1 - 1.9 * Math.min(1, d / 42) - 2.2 * Math.max(0, (d - 42) / 40) ** 1.2 + wave * Math.min(1, d / 6) * Math.min(1, Math.abs(a * r) / 4);
}

/** Wet sand with the sky in its pools. */
function sand(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xd6bb92 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${SKY_GLSL}\nfloat pool;\nvoid main() {`)
      .replace('#include <color_fragment>', `
        vec2 p = vHazeWorld.xz;
        float n = sin(p.x * 0.23 + 1.7 * sin(p.y * 0.11)) * sin(p.y * 0.19 + 1.3 * sin(p.x * 0.14)) + 0.28 * sin(p.x * 0.71 + p.y * 0.53);
        pool = smoothstep(0.50, 0.53, n);
        float edge = smoothstep(0.34, 0.50, n) * (1.0 - pool);
        float rib = smoothstep(0.55, 0.8, sin(dot(p, vec2(2.1, 1.3)) + 1.6 * sin(p.x * 0.37) + sin(p.y * 0.45)));
        diffuseColor.rgb *= mix(1.0, 0.86, rib * (1.0 - pool) * (1.0 - smoothstep(18.0, 45.0, length(vHazeWorld - cameraPosition)))) * mix(1.0, 0.72, edge);`)
      .replace('#include <opaque_fragment>', `
        vec3 eye = normalize(vHazeWorld - cameraPosition);
        vec3 refl = pow(skyColour(normalize(vec3(eye.x, abs(eye.y) + 0.02, eye.z))), vec3(2.2));
        outgoingLight = mix(outgoingLight, mix(vec3(0.10, 0.36, 0.42), refl, 0.62 + 0.38 * pow(1.0 - abs(eye.y), 3.0)), pool * 0.92);
        #include <opaque_fragment>`);
  };
  return m;
}

/** A flat hoop of brass, `r` m, its inner side darker, green where the sea has sat on it. */
function hoop(r: number, w: number, d: number): BufferGeometry {
  const n = 40;
  const at = (i: number, k: number, y: number): Vector3 => new Vector3(Math.cos((i / n) * Math.PI * 2) * (r + k), y, Math.sin((i / n) * Math.PI * 2) * (r + k));
  const out: BufferGeometry[] = [];
  const quad = (a: Vector3, b: Vector3, c: Vector3, e: Vector3, hex: number): void => void out.push(tint(new BufferGeometry().setAttribute('position', attr([a, b, c, a, c, e].flatMap((v) => v.toArray()), 3)), hex));
  for (let i = 0; i < n; i++) {
    const old = Math.sin(i * 1.7) + Math.sin(i * 0.6 + r) > 0.9;
    const c = old ? GREEN : i % 2 ? BRASS : BRASS_HI;
    quad(at(i, d, -w), at(i, d, w), at(i + 1, d, w), at(i + 1, d, -w), c);
    quad(at(i, -d, -w), at(i + 1, -d, -w), at(i + 1, -d, w), at(i, -d, w), BRASS_LO);
    quad(at(i, -d, w), at(i + 1, -d, w), at(i + 1, d, w), at(i, d, w), old ? GREEN : BRASS_HI);
    quad(at(i, -d, -w), at(i, d, -w), at(i + 1, d, -w), at(i + 1, -d, -w), BRASS_LO);
  }
  for (let i = 0; i < 12; i++) out.push(block(0.16, w * 1.3, 0.16, BRASS_LO, r + d, 0, 0).rotateY((i / 12) * Math.PI * 2));
  return join(out.map((g) => (g.computeVertexNormals(), g)));
}

/** The old star machine: three hoops round a crystal on a claw of stone, leaning where the sea left it. */
function machine(): { brass: BufferGeometry; rock: BufferGeometry; core: BufferGeometry } {
  const Y = 8.4;
  const lean = (g: BufferGeometry): BufferGeometry => g.rotateZ(-0.3).rotateX(0.12).translate(0, Y, 0);
  const rand = seededRandom(5);
  const weed = Array.from({ length: 13 }, (_, i) => {
    const a = i * 0.9 + rand();
    const [x, z, y] = [Math.cos(a) * 6, Math.sin(a) * 1.6, Y + Math.sin(a * 2.3) * 2.2 - 1.5];
    const l = 1.4 + rand() * 2.4;
    return limb([[x, y, z, 0.2, 0.35], [x + 0.12, y - l * 0.5, z + 0.1, 0.26, 0.3], [x - 0.05, y - l, z, 0.05, 0.3]], i % 2 ? KELP : 0x6b9a4a, 4);
  });
  const brass = join([
    lean(hoop(6.6, 0.42, 0.24).rotateX(Math.PI / 2)), lean(hoop(6.0, 0.34, 0.2)), lean(hoop(5.5, 0.34, 0.2).rotateZ(0.95).rotateY(0.5)), lean(hoop(3.2, 0.2, 0.14).rotateX(1.1).rotateZ(0.6)),
    lean(tint(new CylinderGeometry(0.16, 0.16, 15.4, 6).toNonIndexed(), BRASS_LO)), lean(tint(new ConeGeometry(0.5, 1.3, 6).toNonIndexed(), BRASS_HI).translate(0, 8.2, 0)), lean(tint(new IcosahedronGeometry(0.5, 0), BRASS).translate(0, -7.7, 0)),
    ...weed,
  ]);
  const cut = (i: number): number => [0xa79db4, 0x8e86a3, 0xb9aebf][i % 3]!;
  const rock = join([
    prism(7.2, 7.5, 0.6, 12, cut(1), 0, 0, 0), prism(5.9, 6.2, 0.6, 12, cut(0), 0, 0.6, 0), prism(4.6, 4.9, 0.6, 12, cut(2), 0, 1.2, 0),
    ...[0, 1, 2].map((i) => limb([[0, 0, 3.2, 1.0], [0, 1.6, 3.6, 0.85], [0, 3.4, 5.0, 0.6], [0, 5.6, 6.6, 0.28]], (_, n) => (n.y > 0.4 ? cut(2) : cut(i)), 5).rotateY((i * Math.PI * 2) / 3 + 0.9).translate(0, 1.4, 0)),
    ...Array.from({ length: 26 }, (_, i) => tint(new ConeGeometry(0.16 + rand() * 0.14, 0.24, 5).toNonIndexed(), 0xf4ead8).translate(Math.cos(i * 2.4) * (5.2 + rand() * 1.9), 0.66 + (i % 2) * 0.58, Math.sin(i * 2.4) * (5.2 + rand()))),
  ]);
  return { brass, rock, core: tint(new IcosahedronGeometry(1.25, 0), 0xaef6ff).scale(1, 1.35, 1).translate(0, Y, 0) };
}

/** A day moon, large and low: it is what pulls the sea away. */
function moon(): Mesh {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vP;
      float sea(vec2 c, float r) { return smoothstep(r, r - 0.09, length(vP - c)); }
      void main() {
        float d = length(vP);
        float s = min(1.0, sea(vec2(-0.25, 0.28), 0.40) + sea(vec2(0.24, 0.05), 0.33) + sea(vec2(-0.18, -0.40), 0.24) + sea(vec2(0.42, -0.42), 0.15));
        float lit = smoothstep(-0.9, 0.55, dot(vP, vec2(-0.55, 0.6)) + 0.35);
        gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.93), vec3(0.70, 0.79, 0.90), s * 0.55), smoothstep(1.0, 0.975, d) * mix(0.35, 0.92, lit));
      }`,
  }));
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

/** 4. A fair noon with the moon up: the sea draws back and an old road leads out to what it keeps. */
export function tide(m: Live): Shot {
  const island = 2;
  const at = place(m, island);
  const on = (r: number, a: number, y = 0): Vector3 => at(Math.cos(OUT + a) * r, Math.sin(OUT + a) * r, y);
  const rand = seededRandom(12);
  const rows = 54, cols = 72, wide = 1.25;
  const pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let k = 0; k <= cols; k++) {
    const r = 24 + 70 * (i / rows) ** 1.25, a = (k / cols - 0.5) * 2 * wide;
    pos.push(...on(r, a, floorAt(r, a)).toArray());
    const n = i * (cols + 1) + k;
    if (i < rows && k < cols) index.push(n, n + 1, n + cols + 1, n + 1, n + cols + 2, n + cols + 1);
  }
  const bed = new BufferGeometry().setAttribute('position', attr(pos, 3));
  bed.setIndex(index);
  bed.computeVertexNormals();
  if (bed.getAttribute('normal').getY(100) < 0) bed.setIndex(index.map((_, i) => index[i - (i % 3) + [0, 2, 1][i % 3]!]!)), bed.computeVertexNormals();
  const ground = new Mesh(bed, sand());
  ground.receiveShadow = true;

  const road: BufferGeometry[] = [];
  const yaw = Math.atan2(on(40, 0).x - on(30, 0).x, on(40, 0).z - on(30, 0).z);
  const lay = (g: BufferGeometry, r: number, side: number, up: number, turn = 0): void => {
    const p = on(r, side / r, floorAt(r, side / r) + up);
    road.push(g.rotateY(yaw + turn).translate(p.x, p.y, p.z));
  };
  for (let r = 29.5, i = 0; r < 52; r += 1.55, i++) for (const s of i % 2 ? [-0.95, 0.95] : [-1.5, 0, 1.5]) {
    if (rand() < 0.07) continue;
    lay(stone((i % 2 ? 1.82 : 1.42) * (0.94 + rand() * 0.06), 0.34, 1.44, Math.floor(rand() * 3)), r, s, 0.05 + rand() * 0.07, (rand() - 0.5) * 0.07);
  }
  for (const [i, r] of [33, 39.5, 46].entries()) for (const s of [-1, 1]) {
    const h = [2.3, 1.2, 2.9, 2.6, 1.9, 3.2][i * 2 + (s > 0 ? 1 : 0)]!;
    lay(join([stone(0.95, 0.5, 0.95, 1).translate(0, 0.2, 0), stone(0.68, h, 0.68, 0).translate(0, h / 2 + 0.4, 0), stone(0.8, 0.22, 0.8, 2).translate(0, h * 0.42, 0), limb([[0.36, h * 0.9, 0.1, 0.1], [0.44, h * 0.5, 0.2, 0.15], [0.4, 0.1, 0.25, 0.04]], KELP, 4), limb([[-0.1, h * 0.7, 0.36, 0.1], [-0.05, h * 0.35, 0.46, 0.13], [-0.1, 0.1, 0.42, 0.04]], 0x6b9a4a, 4)]), r, s * 3.0, 0, rand() * 0.3);
  }
  for (const [r, s, c] of [[32.5, -4.4, 0xf07a5f], [35.8, 3.9, 0xff9a3c], [41, -5.2, 0xf07a5f]] as const) lay(tint(star(0.55, 0.22).rotateX(-Math.PI / 2).toNonIndexed(), c), r, s, 0.14, rand() * 3);
  for (const [r, s, k] of [[36.5, -7.5, 1.5], [38, -9, 0.9], [43, 8.5, 1.8], [44.4, 10.3, 1], [50, -13, 2.2], [33, 9.5, 1.1]] as const) {
    lay(tint(new IcosahedronGeometry(k, 0).scale(1, 0.6, 1), 0x8e86a3), r, s, 0.1);
    for (let i = 0; i < 3; i++) lay(limb([[0, 0, 0, 0.16, 0.4], [0.2, 0.5, 0.1, 0.22, 0.35], [0.7, 0.5, 0.3, 0.12, 0.35], [1.0, 0.1, 0.4, 0.03]], i % 2 ? KELP : 0x6b9a4a, 4), r, s + k * 0.3, k * 0.35, i * 2.1);
  }
  const spot = on(57, 0, floorAt(57, 0) - 0.15);
  const { brass, rock, core } = machine();
  const g = group(m, ground, put(join(road), m.view.kit.sceneryBare, new Vector3()), put(rock, paint(), spot, yaw), put(brass, paint(), spot, yaw + 0.35), put(core, new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x39c9dd, emissiveIntensity: 0.75 }), spot, yaw));
  // The sea's edge where it has gone to.
  const foam = new Mesh(new PlaneGeometry(1, 1, 160, 1), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: DoubleSide, uniforms: { ...SKY_UNIFORMS }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float w = 0.5 + 0.28 * sin(vUv.x * 61.0) + 0.16 * sin(vUv.x * 143.0); float a = smoothstep(0.34, 0.22, abs(vUv.y - w)); gl_FragColor = vec4(1.0, 1.0, 1.0, a * 0.95); }',
  }));
  const f = foam.geometry.getAttribute('position');
  for (let i = 0; i < f.count; i++) {
    const a = (f.getX(i) * 2) * wide;
    let r = 60;
    while (floorAt(r, a) > LOW && r < 100) r += 0.5;
    const p = on(r + 1 - f.getY(i) * 2.6, a, LOW + 0.16);
    f.setXYZ(i, p.x, p.y, p.z);
  }
  foam.frustumCulled = false;
  foam.renderOrder = 3;
  const disc = moon();
  g.add(foam, disc);
  (m.stage.scene.getObjectByName('water') as Mesh).geometry.translate(0, LOW - SEA, 0);
  const kid = on(33.6, 0.018);
  // Its feet stay on the lawn, where there is ground to stand on; only what is seen walks out.
  const lawn = on(23, 0);
  m.player.teleport(lawn.x, lawn.z, yaw);
  const eye = on(27.4, 0.1, 0.9), look = on(60, -0.01, 1.6);
  const back = place(m, island);
  const o = back(0, 0), [x, z] = [back(1, 0).sub(o), back(0, 1).sub(o)];
  const local = (p: Vector3): readonly [number, number, number] => [p.clone().sub(o).setY(0).dot(x), p.clone().sub(o).setY(0).dot(z), p.y];
  return {
    island, eye: local(eye), look: local(look), fov: 60,
    each: () => {
      const scene = m.stage.scene;
      scene.getObjectByName('swell')?.traverse((o) => void (o.visible = false));
      haze(m, 90, 420);
      m.player.avatar.root.position.copy(kid).setY(floorAt(33.6, 0) + 0.28);
      const cam = m.stage.camera;
      disc.position.copy(cam.position).add(on(60, -0.34).sub(on(0, 0)).setY(0).normalize().setY(0.33).normalize().multiplyScalar(700));
      disc.lookAt(cam.position);
      disc.scale.setScalar(74);
    },
  };
}
