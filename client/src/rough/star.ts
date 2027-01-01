import { AdditiveBlending, BufferGeometry, ConeGeometry, DoubleSide, IcosahedronGeometry, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { BREEDS } from '../world/fauna/breeds';
import { POSES } from '../world/fauna/poses';
import { FamilyRig } from '../world/fauna/rig';
import { block, join } from '../world/loft';
import { paint as tint } from '../world/landmarks/shapes';
import { AT, COUNT, LIT, withNight } from '../world/night';
import { seededRandom } from '../world/random';
import { attr, group, paint, patch, place, px, type Live, type Shot } from './moments';

/** A star: six long points and eight short ones. */
function crystal(): BufferGeometry {
  const out: BufferGeometry[] = [tint(new IcosahedronGeometry(0.34, 0), 0xffffff)];
  const up = new Vector3(0, 1, 0);
  const spike = (d: Vector3, l: number, r: number): void => {
    const g = tint(new ConeGeometry(r, l, 4, 1).toNonIndexed().translate(0, l / 2 + 0.1, 0), 0xffffff);
    out.push(g.applyQuaternion(new Mesh().quaternion.setFromUnitVectors(up, d.normalize())));
  };
  for (const [x, y, z, l] of [[1, 0, 0, 0.95], [-1, 0, 0, 0.95], [0, 1, 0, 1.35], [0, -1, 0, 1.35], [0, 0, 1, 0.95], [0, 0, -1, 0.95]] as const) spike(new Vector3(x, y, z), l, 0.2);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) spike(new Vector3(x, y, z), 0.55, 0.15);
  return join(out);
}

/** 5. A clear winter dusk: one of the first stars comes down on the lawn, the snow round it melts and spring stands there. */
export function star(m: Live): Shot {
  const island = 1;
  const at = place(m, island);
  const rand = seededRandom(3);
  const [su, sv] = [13.5, -13];
  const spot = at(su, sv, 0);
  const kid = at(16.6, -16.1);
  m.player.teleport(kid.x, kid.z, Math.atan2(spot.x - kid.x, spot.z - kid.z));
  const g = group(m);

  const glow = new Mesh(crystal(), new ShaderMaterial({
    fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vN, vV; varying float vR; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; vR = length(position); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vR; void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.20, 0.78, 1.0), vec3(0.93, 1.0, 1.0), smoothstep(0.15, 0.85, f)); c = mix(c, vec3(1.0), 1.0 - smoothstep(0.2, 0.7, vR)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  glow.position.copy(spot).setY(0.95);
  glow.rotation.set(0.25, 0.5, 0.35);
  glow.scale.setScalar(1.2);

  // Snow pushed up round it, and the furrow it came by.
  const snow = withLamp(paint());
  const rim: BufferGeometry[] = [];
  const from = at(-16, 9).sub(at(0, 0)).normalize();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const d = new Vector3(Math.cos(a), 0, Math.sin(a));
    const open = d.dot(from) > 0.86;
    if (open) continue;
    const r = 2.75 + rand() * 0.25, k = 0.34 + rand() * 0.2;
    rim.push(tint(new IcosahedronGeometry(k, 0).scale(1.25, 0.72, 1.25).rotateY(rand() * 6), rand() > 0.5 ? 0xf3f6ff : 0xdfe8fb).translate(d.x * r, 0.05, d.z * r));
  }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const r = 2.9 + i * 0.75, w = 1.0 - i * 0.07;
    rim.push(tint(new IcosahedronGeometry(0.36 - i * 0.02, 0).scale(1.2, 0.7, 1.2).rotateY(rand() * 6), 0xe9f0ff).translate(from.x * r - from.z * s * w, 0.02, from.z * r + from.x * s * w));
  }
  const drift = new Mesh(join(rim), snow);
  drift.position.copy(spot);
  drift.castShadow = drift.receiveShadow = true;
  const lawn = new Mesh(tint(patch(2.72, 26).toNonIndexed(), 0x7fbf5a), withLamp(paint()));
  lawn.position.copy(spot).setY(0.045);
  lawn.receiveShadow = true;
  const green: BufferGeometry[] = [];
  for (let i = 0; i < 120; i++) {
    const [a, r] = [rand() * Math.PI * 2, 0.5 + Math.sqrt(rand()) * 2.05];
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const h = 0.22 + rand() * 0.26;
    green.push(tint(new ConeGeometry(0.06, h, 3, 1, true).toNonIndexed(), rand() > 0.5 ? 0x8fd05c : 0x6fb44f).rotateZ((rand() - 0.5) * 0.5).translate(x, h / 2, z));
    if (i % 4) continue;
    const c = [0xff8fb8, 0xffe26a, 0xffffff, 0xb79bff][(i / 4) % 4]!;
    for (let k = 0; k < 5; k++) green.push(block(0.1, 0.03, 0.14, c, 0, 0, 0.1).rotateX(-0.35).rotateY((k / 5) * Math.PI * 2).translate(x + 0.1, h + 0.08, z));
    green.push(block(0.08, 0.06, 0.08, 0xffc83d, x + 0.1, h + 0.1, z));
  }
  const spring = new Mesh(join(green), withLamp(paint()));
  spring.position.copy(lawn.position);

  // Its way down, still in the air.
  const far = at(-48, 196, 165);
  const n = 40;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const p = new Vector3().lerpVectors(glow.position, far, k ** 1.5);
    p.y -= 20 * k ** 1.5 * (1 - k);
    for (const s of [-1, 1]) pos.push(p.x, p.y, p.z), uv.push(k, s);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const tail = new BufferGeometry().setAttribute('position', attr(pos, 3)).setAttribute('uv', attr(uv, 2));
  tail.setIndex(index);
  const trail = new Mesh(tail, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms: { uSide: { value: new Vector3() } },
    vertexShader: 'uniform vec3 uSide; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); float d = distance(w.xyz, cameraPosition); w.xyz += uSide * uv.y * (0.16 + 0.021 * d); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec2 vUv;
      void main() {
        float e = min(1.0, abs(vUv.y)), k = clamp(vUv.x, 0.0, 1.0);
        float body = pow(1.0 - e, 2.2) * 0.8 + (1.0 - smoothstep(0.0, 0.24, e)) * (1.0 - k);
        vec3 c = mix(vec3(0.55, 0.92, 1.0), vec3(0.50, 0.42, 0.95), smoothstep(0.1, 0.8, k));
        gl_FragColor = vec4(c * body * (1.0 - smoothstep(0.55, 1.0, k)) * 0.85, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  trail.frustumCulled = false;
  trail.renderOrder = 6;
  // Bits of it that cool as they fall behind.
  const bits = Array.from({ length: 70 }, () => {
    const k = rand() ** 1.6 * 0.4;
    const p = new Vector3().lerpVectors(glow.position, far, k ** 1.5);
    const s = 0.3 + k * 9;
    return [p.x + (rand() - 0.5) * s, Math.max(0.3, p.y - rand() * s * 1.3), p.z + (rand() - 0.5) * s, 0.05 + rand() ** 2 * 0.1 + k * 0.35];
  });
  const halo = [spot.x, 0.8, spot.z, 5.2];
  const dots = [halo, ...bits];
  const shine = new Points(new BufferGeometry().setAttribute('position', attr(dots.flatMap((d) => d.slice(0, 3)), 3)).setAttribute('size', attr(dots.map((d) => d[3]!), 1)), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms: { uPx: { value: 1 } },
    vertexShader: 'attribute float size; uniform float uPx; varying float vBig; void main() { vBig = step(2.0, size); vec4 mv = viewMatrix * vec4(position, 1.0); gl_PointSize = size * uPx / -mv.z; gl_Position = projectionMatrix * mv; if (vBig > 0.5) gl_Position.z -= 0.02; }',
    fragmentShader: /* glsl */ `varying float vBig;
      void main() {
        vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
        float d = length(q), soft = max(0.0, 1.0 - d);
        float ray = soft * soft * (2.0 - smoothstep(0.0, 0.035, q.x) - smoothstep(0.0, 0.035, q.y));
        vec3 c = vBig > 0.5 ? vec3(0.22, 0.62, 0.85) * (soft * soft * soft * 0.55 + ray * 0.55) : vec3(0.6, 0.93, 1.0) * (1.0 - smoothstep(0.2, 1.0, d));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  shine.frustumCulled = false;
  shine.renderOrder = 7;

  // The cubs of the island have seen it too.
  const cubs = new FamilyRig(withLamp(paint()), { ...BREEDS.fox(), toys: [] }, 2);
  for (const [i, [u, v, pose]] of ([[su + 3.1, sv + 3.0, 'sit'], [su - 1.1, sv + 3.8, 'stalk']] as const).entries()) {
    const p = at(u, v);
    cubs.put(i, p.x, 0.02, p.z, Math.atan2(spot.x - p.x, spot.z - p.z), 1.15, POSES.fox[pose]);
  }
  g.add(drift, lawn, spring, glow, trail, shine, cubs.mesh);
  const side = new Vector3();
  return {
    island, eye: [22.6, -17.0, 2.9], look: [11, -8.6, 3.0], fov: 60,
    each: () => {
      const cam = m.stage.camera;
      side.copy(far).sub(glow.position).cross(cam.getWorldDirection(new Vector3())).normalize();
      (trail.material.uniforms['uSide']!.value as Vector3).copy(side);
      shine.material.uniforms['uPx']!.value = px(m);
      const k = Math.min(COUNT.value, 23);
      AT.set([spot.x, 1.3, spot.z, 1 / (9.5 * 9.5)], k * 4);
      LIT.set([0.5, 1.15, 1.45, 0], k * 4);
      COUNT.value = k + 1;
    },
  };
}
const withLamp = <T extends Parameters<typeof withNight>[0]>(m: T): T => (withNight(m), m);
