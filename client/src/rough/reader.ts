import { BackSide, BufferGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { block, join, plate } from '../world/loft';
import { paint as tint } from '../world/landmarks/shapes';
import { star } from '../world/props/prop-shapes';
import { seededRandom } from '../world/random';
import { SKY_GLSL, SKY_UNIFORMS } from '../world/sky';
import { haze, place, sky, type Live, type Shot } from './moments';

const STONE = [0x9a92b0, 0xa9a1bd, 0x8a82a2, 0xb5adc4] as const;
const [MOSS, LEAF, NIGHT, PAGE, GLOW, BLUE] = [0x6fa85c, 0x4f9a5a, 0x35304f, 0xfff6e0, 0xffc65a, 0x1f62c4];
const SEA = -3;

/** Cut stones laid in rows to a block of w x h x d round its middle, moss on top of it. */
function wall(w: number, h: number, d: number, rows: number, seed: number, moss = true): BufferGeometry[] {
  const rand = seededRandom(seed);
  const out: BufferGeometry[] = [block(w * 0.94, h * 0.97, d * 0.94, 0x6f688a, 0, 0, 0)];
  for (let r = 0; r < rows; r++) {
    const n = w < 14 ? 1 : 2 + (r % 2);
    let x = -w / 2;
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? w : (w / n) * (i === n - 1 ? 1 : 0.85 + rand() * 0.3);
      const end = i === n - 1 ? w / 2 : Math.min(w / 2 - 3, x + s);
      const k = 0.97 + rand() * 0.05;
      const top = r === rows - 1 && moss;
      const c = STONE[Math.floor(rand() * 4)]!;
      out.push(block((end - x) * 0.985, (h / rows) * 0.975, d * k, (_, q) => (q.y > 0.7 && (top || rand() > 0.8) ? MOSS : c), (x + end) / 2, -h / 2 + (r + 0.5) * (h / rows), 0));
      x = end;
    }
  }
  return out;
}
const turn = (g: BufferGeometry[], x: number, y: number, z: number, rx: number, rz = 0, ry = 0): BufferGeometry[] => g.map((p) => p.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z));
const ball = (r: number, c: number, x: number, y: number, z: number, sy = 0.8): BufferGeometry => tint(new IcosahedronGeometry(r, 1).scale(1, sy, 1).toNonIndexed(), c).translate(x, y, z);

/** The reader of the horizon on its feet: book under one arm, the other hand up. Looks along +z, the sea at y 0. */
function giant(look: number): BufferGeometry {
  const hang = (g: BufferGeometry[], h: number): BufferGeometry[] => g.map((p) => p.translate(0, -h / 2, 0));
  const head: BufferGeometry[] = [
    ...wall(33, 29, 28, 3, 9, false),
    block(36, 8, 31, MOSS, 0, 17, -1.5), block(36, 19, 8, MOSS, 0, 8, -14), block(9, 7, 5, MOSS, -14, 12, 13), block(7, 5, 5, MOSS, 12, 12.5, 13),
    ...[-1, 1].flatMap((s) => [block(5.6, 8, 1.4, NIGHT, s * 7.6, 0.5, 14.3), block(2.1, 2.6, 0.5, 0xffffff, s * 7.6 + 1.2, 2.6, 15.2)]),
    plate([[-6, -7.4, 14.6], [-5.2, -8.8, 14.6], [0, -10.6, 14.6], [0, -8.9, 14.6]], 0.8, NIGHT), plate([[6, -7.4, 14.6], [5.2, -8.8, 14.6], [0, -10.6, 14.6], [0, -8.9, 14.6]], 0.8, NIGHT),
    // The tree on its head, older than the islands.
    block(2.4, 12, 2.4, 0x7a5570, -7, 26, -3), ball(9.5, LEAF, -8, 36, -3), ball(6.5, 0x67b066, 0, 33, 0), ball(6, 0x67b066, -15, 32, -1),
  ];
  const book = [block(5.6, 40, 30, PAGE, 0, 0, 0), ...[-1, 1].map((s) => block(1.8, 43, 33, BLUE, s * 3.7, 0, 0)), block(9.2, 43, 2, BLUE, 0, 0, -16.4), block(1, 56, 3.4, GLOW, 0, -8, 9), tint(star(8, 3.6), GLOW).rotateY(-Math.PI / 2).translate(-4.8, 3, 1)];
  return join([
    ...turn(hang(wall(15.5, 50, 16, 4, 3), 50), 9.4, 37, 0, -0.42), ...turn(hang(wall(15.5, 50, 16, 4, 4), 50), -9.4, 37, 0, 0.36),
    ...turn(wall(38, 41, 22, 5, 5), 0, 56, 0, 0.05),
    ...turn(head, 0, 91, 3, 0.16, -0.05, look),
    // One hand says hello.
    ...turn(hang(wall(12, 24, 13, 2, 6), 24), -15.5, 70, 0, 0, -2.0), ...turn(hang(wall(11, 24, 12, 2, 7, false), 24), -36.5, 79, 0, 0, -2.95), ...turn([block(11, 11, 8, STONE[3], 0, 0, 0), ...[-3.9, 0, 3.9].map((x) => block(3, 7, 6, STONE[3], x, 8, 0)), block(3, 6, 5, STONE[3], 7, 2, 0)], -33, 108, 0, 0, 0.16),
    ...turn(hang(wall(12, 24, 13, 2, 8), 24), 24.5, 73, 0, 0.5, 0.2), ...turn(hang(wall(11, 24, 12, 2, 10, false), 24), 28.5, 53, -8, -1.35, -0.12),
    ...turn(book, 17, 48, 19, 0.1, 0.12, 1.25), ...turn([block(13, 9, 12, STONE[3], 0, 0, 0)], 21, 27, 20, 0, 0.12),
  ]);
}

/** Stone in the mist: it fades into the sky behind it, most at the water. */
function inMist(thin: number, low: number, high: number): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${SKY_GLSL}\nvoid main() {`).replace('#include <fog_fragment>', `
      vec3 air = pow(skyColour(normalize(vHazeWorld - cameraPosition)), vec3(2.2));
      float k = mix(1.0, ${thin.toFixed(2)}, smoothstep(${low.toFixed(1)}, ${high.toFixed(1)}, vHazeWorld.y));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(air, 1.0)).rgb, k);`);
  };
  return m;
}

/** A bank of mist over the water, its top torn by the wind. */
function bank(w: number, h: number, a: number, seed: number): Mesh {
  return new Mesh(new PlaneGeometry(w, h).translate(0, h / 2, 0), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, side: DoubleSide, uniforms: { ...SKY_UNIFORMS },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `${SKY_GLSL}
      varying vec2 vUv; varying vec3 vW;
      void main() {
        float x = vUv.x * ${(w / 60).toFixed(2)} + ${seed.toFixed(1)};
        float top = 0.50 + 0.20 * sin(x * 2.1) + 0.12 * sin(x * 5.3 + 1.0) + 0.06 * sin(x * 11.0);
        float a = smoothstep(top + 0.22, top - 0.38, vUv.y) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
        vec3 c = pow(skyColour(normalize(vec3(vW.x - cameraPosition.x, 6.0, vW.z - cameraPosition.z))), vec3(2.2));
        gl_FragColor = vec4(c * 1.03, a * ${a.toFixed(2)});
        #include <colorspace_fragment>
      }`,
  }));
}

/** 1. Fog at dawn: the giant that always sits reading on the horizon has finished its book and wades past to fetch another. */
export function reader(m: Live): Shot {
  const island = 2;
  const at = place(m, island);
  const stand = at(-18.9, 18.9);
  const far = at(-136, 124, SEA);
  m.player.teleport(stand.x, stand.z, Math.atan2(far.x - stand.x, far.z - stand.z));
  const g = new Group();
  g.name = 'moment';
  const body = new Mesh(giant(-0.42), inMist(0.28, -46, 50));
  const to = Math.atan2(stand.x - far.x, stand.z - far.z);
  body.position.copy(far);
  body.rotation.y = to + 0.42;
  g.add(body);
  for (const [d, h, a, s] of [[-26, 40, 0.7, 1], [26, 17, 0.55, 4], [70, 8, 0.5, 8]] as const) {
    const p = far.clone().addScaledVector(stand.clone().sub(far).setY(0).normalize(), d);
    const b = bank(620, h, a, s);
    b.position.set(p.x, SEA - 1, p.z);
    b.rotation.y = to;
    b.renderOrder = 3 + s;
    g.add(b);
  }
  // Gulls round its head, for the size of it.
  const wing = (k: number): BufferGeometry => join([plate([[0, 0, 0.5], [k * 2, 0.9, 0.2], [k * 4, 0.3, -0.7], [k * 2, 0.7, -0.5]], 0.12, 0xffffff)]);
  for (const [x, y, z, yaw] of [[-20, 126, 12, 0.5], [14, 131, 4, -0.7], [30, 118, 10, -1.2], [-32, 134, 0, 0.9], [44, 108, 6, 2.2]] as const) {
    const b = new Mesh(join([wing(1), wing(-1)]), new MeshBasicMaterial({ color: 0x5f6484 }));
    b.position.copy(far).add(new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), to));
    b.rotation.y = to + yaw;
    b.scale.setScalar(0.8);
    g.add(b);
  }
  // The fog swallows the clouds too.
  const veil = new Mesh(new SphereGeometry(200, 24, 16), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, side: BackSide, uniforms: { ...SKY_UNIFORMS },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.0); }',
    fragmentShader: `${SKY_GLSL} varying vec3 vD; void main() { gl_FragColor = vec4(skyColour(normalize(vD)), 0.93); }`,
  }));
  veil.frustumCulled = false;
  veil.renderOrder = 2.5;
  g.add(veil);
  m.stage.add(g);
  const sun = at(-60, 150).sub(at(0, 0)).setY(0).normalize().setY(0.16).normalize();
  const dawn = sky(m, { skyZenith: 0x7f9cc4, skyUpper: 0xa9bdd6, skyHorizon: 0xf3dfcf, skyGlow: 0xffd2a0, skyLine: 0xf0dccc, skySeaHorizon: 0xd6d3d8, skySea: 0x8fb0c4 }, [0xffdcb8, 2.2], [0xdde4f4, 0x9a8fa6, 1.7], sun);
  return {
    island, eye: [-15.6, 13.6, 2.7], look: [-76, 69, 19], fov: 62,
    each: () => {
      dawn();
      haze(m, 2, 85);
      m.player.avatar.root.getObjectByName('arm-right')?.rotation.set(-0.3, 0, -2.6);
      for (const o of m.stage.scene.children) if (/^far-|isle-shadow/.test(o.name)) o.visible = false;
    },
  };
}
