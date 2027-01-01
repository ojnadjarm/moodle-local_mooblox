import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, ConeGeometry, DoubleSide, IcosahedronGeometry, Mesh, MeshLambertMaterial, Points, Quaternion, ShaderMaterial, TetrahedronGeometry, Vector3 } from 'three';
import { paint } from '../../world/landmarks/shapes';
import { join } from '../../world/loft';
import { withNight } from '../../world/night';
import { seededRandom } from '../../world/random';

/** Radius (m) of the spring round the star. */
export const MELT = 2.25;

/** A star: six long points and eight short ones. */
export function crystal(): Mesh<BufferGeometry, ShaderMaterial> {
  const out: BufferGeometry[] = [paint(new IcosahedronGeometry(0.34, 0), 0xffffff)];
  const up = new Vector3(0, 1, 0);
  const spike = (d: Vector3, l: number, r: number): void => {
    const g = paint(new ConeGeometry(r, l, 4, 1, true).toNonIndexed().translate(0, l / 2 + 0.1, 0), 0xffffff);
    out.push(g.applyQuaternion(new Quaternion().setFromUnitVectors(up, d.normalize())));
  };
  for (const [x, y, z, l] of [[1, 0, 0, 0.95], [-1, 0, 0, 0.95], [0, 1, 0, 1.35], [0, -1, 0, 1.35], [0, 0, 1, 0.95], [0, 0, -1, 0.95]] as const) spike(new Vector3(x, y, z), l, 0.2);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) spike(new Vector3(x, y, z), 0.55, 0.15);
  const mesh = new Mesh(join(out), new ShaderMaterial({
    fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vN, vV; varying float vR; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; vR = length(position); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vR; void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.20, 0.78, 1.0), vec3(0.93, 1.0, 1.0), smoothstep(0.15, 0.85, f)); c = mix(c, vec3(1.0), 1.0 - smoothstep(0.2, 0.7, vR)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  mesh.raycast = () => undefined;
  return mesh;
}

/** The star's shine: one soft glint at its own place, `uShine` strong and as wide (m) as `uWide`. */
export function glint(): Points<BufferGeometry, ShaderMaterial> {
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  const p = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms: { uPx: { value: 1 }, uShine: { value: 0 }, uWide: { value: 5 } },
    vertexShader: 'uniform float uPx, uWide; void main() { vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0); gl_PointSize = min(900.0, uWide * uPx / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; gl_Position.z -= 0.02; }',
    fragmentShader: /* glsl */ `uniform float uShine;
      void main() {
        vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
        float soft = max(0.0, 1.0 - length(q));
        float ray = soft * soft * (2.0 - smoothstep(0.0, 0.035, q.x) - smoothstep(0.0, 0.035, q.y));
        gl_FragColor = vec4(vec3(0.22, 0.62, 0.85) * (soft * soft * soft * 0.55 + ray * 0.55) * uShine, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  p.frustumCulled = false;
  p.renderOrder = 7;
  p.raycast = () => undefined;
  return p;
}

/** A place on the star's way down: `k` 1 high up, 0 on the ground. Twin: `wayAt` in the trail's shaders. */
export function wayDown(to: Vector3, from: Vector3, k: number, out: Vector3): Vector3 {
  out.lerpVectors(to, from, k ** 1.5);
  out.y -= 20 * k ** 1.5 * (1 - k);
  return out;
}
const WAY = 'uniform vec3 uTo, uFrom; uniform float uK, uFade; vec3 wayAt(float k) { float m = pow(k, 1.5); vec3 p = mix(uTo, uFrom, m); p.y -= 20.0 * m * (1.0 - k); return p; }';

/** What the star leaves in the air: a ribbon, and bits of it that cool as they fall behind. */
export function trail(low: boolean): { ribbon: Mesh<BufferGeometry, ShaderMaterial>; bits: Points<BufferGeometry, ShaderMaterial> } {
  const n = 40;
  const uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    for (const s of [-1, 1]) uv.push(i / n, s);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(uv.length * 1.5), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  const uniforms = { uTo: { value: new Vector3() }, uFrom: { value: new Vector3() }, uK: { value: 1 }, uFade: { value: 0 }, uPx: { value: 1 } };
  const ribbon = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms,
    vertexShader: `${WAY} varying vec2 vUv; void main() { float k = mix(uK, 1.0, uv.x); vUv = vec2(k, uv.y); vec3 p = wayAt(k); vec3 side = normalize(cross(uFrom - uTo, p - cameraPosition)); p += side * uv.y * (0.09 + 0.014 * distance(p, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uFade; varying vec2 vUv;
      void main() {
        float e = min(1.0, abs(vUv.y)), k = clamp(vUv.x, 0.0, 1.0);
        float body = pow(1.0 - e, 2.2) * 0.8 + (1.0 - smoothstep(0.0, 0.24, e)) * (1.0 - k);
        vec3 c = mix(vec3(0.55, 0.92, 1.0), vec3(0.50, 0.42, 0.95), smoothstep(0.1, 0.8, k));
        // It goes out from the top down.
        gl_FragColor = vec4(c * body * (1.0 - smoothstep(0.55, 1.0, k)) * 0.8 * uFade * uFade * smoothstep(0.0, 0.5, uFade * 1.5 - k), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const rand = seededRandom(5);
  const count = low ? 36 : 70;
  const bits = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(count * 3).map(() => rand()), 3)).setAttribute('at', new BufferAttribute(new Float32Array(count).map(() => 0.015 + rand() ** 1.6 * 0.4), 1)), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms,
    vertexShader: `${WAY} uniform float uPx; attribute float at; varying float vHot;
      void main() {
        float s = 0.3 + at * 9.0;
        vec3 p = wayAt(at) + (position - 0.5) * vec3(s, 0.0, s);
        p.y = max(0.3, p.y - position.y * s * 1.3 - (1.0 - uFade) * (3.0 + 4.0 * position.x));
        vHot = step(uK, at) * smoothstep(0.0, 0.6, uFade * (0.7 + 0.5 * position.z) - 0.1);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_PointSize = vHot > 0.0 ? (0.05 + 0.1 * position.x * position.x + at * 0.35) * uPx / -mv.z : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'varying float vHot; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.6, 0.93, 1.0) * (1.0 - smoothstep(0.2, 1.0, d)) * vHot, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  for (const o of [ribbon, bits]) o.frustumCulled = false, o.raycast = () => undefined;
  ribbon.renderOrder = 6;
  bits.renderOrder = 7;
  return { ribbon, bits };
}

/** The spring that stands round the star and the snow pushed up at its edge, each round its own middle. */
export function spring(): { lawn: Mesh; rim: Mesh } {
  const rand = seededRandom(3);
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const snow = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x3c4660 });
  withNight(snow);
  withNight(material);
  const green: BufferGeometry[] = [paint(new CircleGeometry(MELT - 0.05, 22).rotateX(-Math.PI / 2).toNonIndexed(), 0x6fae4e)];
  for (let i = 0; i < 130; i++) {
    const [a, r] = [rand() * Math.PI * 2, 0.45 + Math.sqrt(rand()) * (MELT - 0.65)];
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const h = 0.22 + rand() * 0.26;
    green.push(paint(new ConeGeometry(0.06, h, 3, 1, true).toNonIndexed(), rand() > 0.5 ? 0x8fd05c : 0x6fb44f).rotateZ((rand() - 0.5) * 0.5).translate(x, h / 2, z));
    if (i % 5) continue;
    const c = [0xff8fb8, 0xffe26a, 0xffffff, 0xb79bff][(i / 5) % 4]!;
    for (let k = 0; k < 5; k++) green.push(paint(new ConeGeometry(0.085, 0.2, 3, 1, true).toNonIndexed().scale(1, 1, 0.35).rotateX(-Math.PI / 2 + 0.35).translate(0, 0, 0.09), c).rotateY((k / 5) * Math.PI * 2).translate(x + 0.1, h + 0.08, z));
    green.push(paint(new TetrahedronGeometry(0.07), 0xffc83d).translate(x + 0.1, h + 0.12, z));
  }
  const rim: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const [r, k] = [MELT + 0.04 + rand() * 0.2, 0.28 + rand() * 0.18];
    rim.push(paint(new IcosahedronGeometry(k, 0).scale(1.3, 0.62, 1.3).rotateY(rand() * 6), rand() > 0.5 ? 0xf3f6ff : 0xdfe8fb).translate(Math.cos(a) * r, 0.03, Math.sin(a) * r));
  }
  const mesh = (parts: BufferGeometry[], material: MeshLambertMaterial): Mesh => {
    const m = new Mesh(join(parts), material);
    m.receiveShadow = true;
    m.raycast = () => undefined;
    return m;
  };
  return { lawn: mesh(green, material), rim: mesh(rim, snow) };
}
