import { AdditiveBlending, BufferGeometry, CircleGeometry, Mesh, Points, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { join, loft, plate, type Cut } from '../world/loft';
import { attr, group, haze, place, px, type Live, type Shot } from './moments';

const SEA = -3;
/** Puts what swims under the sea on its surface, where the eye sees it. */
const UNDER = /* glsl */ `
  vec3 under(vec3 w) {
    float y = ${(SEA + 0.12).toFixed(2)};
    return w.y > y ? w : cameraPosition + (w - cameraPosition) * (cameraPosition.y - y) / (cameraPosition.y - w.y);
  }`;

/** A great whale, 40 m, swimming along +z, seen from above. */
function whale(): { skin: BufferGeometry; bend: (p: Vector3) => Vector3 } {
  const rows: Cut[] = ([[-18, 0.5, 0.45, 0.5], [-15.5, 0.5, 0.8, 0.9], [-12, 0.4, 1.3, 1.3], [-8, 0.2, 2.2, 2.0], [-4, 0.1, 3.1, 2.7], [0, 0, 3.9, 3.2], [4, 0, 4.4, 3.5], [8, 0, 4.5, 3.4], [12, -0.1, 4.1, 3.0], [15.5, -0.2, 3.2, 2.3], [18, -0.3, 2.0, 1.4], [19.2, -0.4, 0.9, 0.7]] as const).map(([z, y, w, h]) => ({ z, y, w, h, c: 0.5 }));
  const parts = [loft(rows, 0xffffff)];
  for (const s of [-1, 1]) {
    parts.push(plate([[s * 3.6, -0.8, 11], [s * 8.5, -1.6, 8.5], [s * 13.6, -2.2, 2.2], [s * 13.2, -2.2, 0.6], [s * 8.2, -1.6, 4.6], [s * 3.8, -0.8, 7]], 0.5, 0xffffff));
    parts.push(plate([[s * 0.1, 0.8, -16.4], [s * 4.2, 0.9, -18.2], [s * 7.8, 1.1, -22.4], [s * 4.0, 1.0, -21.2], [s * 0.1, 0.8, -20]], 0.35, 0xffffff));
  }
  const skin = join(parts);
  const bend = (p: Vector3): Vector3 => p.set(p.x + 1.9 * Math.sin(p.z * 0.13 + 0.5), p.y + 0.5 * Math.sin(p.z * 0.16), p.z);
  const pos = skin.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) bend(v.fromBufferAttribute(pos, i)), pos.setXYZ(i, v.x, v.y, v.z);
  skin.computeVertexNormals();
  return { skin, bend };
}

/** 2. A clear night without a breath of wind: the sea lies so still that the stars are in it, and one of its whales has them on its back. */
export function mirror(m: Live): Shot {
  const island = 3;
  const at = place(m, island);
  const boat = at(112, 34);
  const goal = at(0, 6);
  const yaw = Math.atan2(goal.x - boat.x, goal.z - boat.z);
  (Object.getPrototypeOf(m) as Live).place(boat.x, boat.z, yaw, 0);

  const lake = new Reflector(new CircleGeometry(780, 48), {
    textureWidth: 1200, textureHeight: 900, multisample: 4,
    shader: {
      name: 'mirror-sea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uBoat: { value: new Vector4() }, uRing: { value: new Vector4() } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main() { vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform sampler2D tDiffuse; uniform float uT; uniform vec4 uBoat, uRing;
        varying vec4 vUv; varying vec3 vW;
        void main() {
          vec2 p = vW.xz, g = 0.0018 * vec2(sin(p.x * 0.11 + p.y * 0.05), cos(p.y * 0.09 - p.x * 0.03));
          vec2 d = p - uBoat.xy, dir = vec2(sin(uBoat.z), cos(uBoat.z));
          float a = -dot(d, dir) + 2.4, s = dot(d, vec2(dir.y, -dir.x));
          float arm = abs(s) - a * 0.36 - 0.5;
          float wake = a > 0.0 ? exp(-arm * arm * 9.0) * exp(-a / 15.0) + 0.5 * exp(-(arm + 1.3) * (arm + 1.3) * 12.0) * exp(-a / 12.0) : 0.0;
          g += vec2(dir.y, -dir.x) * sign(s) * wake * 0.02;
          float r = length(p - uRing.xy);
          for (int i = 0; i < 3; i++) { float q = r - uRing.z - float(i) * 2.1; float k = exp(-q * q * 5.0) * (1.0 - 0.28 * float(i)); wake += k * 0.5; g += normalize(p - uRing.xy) * k * 0.014; }
          vec4 uv = vUv; uv.xy += g * uv.w;
          vec3 sky = texture2DProj(tDiffuse, uv).rgb;
          float up = normalize(cameraPosition - vW).y;
          vec3 c = mix(sky, vec3(0.008, 0.022, 0.075), 0.42 * smoothstep(0.1, 0.75, up));
          c += vec3(0.16, 0.34, 0.60) * wake * 0.3;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    },
  });
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(boat.x, SEA, boat.z);
  lake.renderOrder = 1;

  const { skin, bend } = whale();
  const swim = at(93, 14, SEA - 7);
  const body = new Mesh(skin, new ShaderMaterial({
    transparent: true, fog: false, toneMapped: false,
    vertexShader: `${UNDER} varying vec3 vN, vV, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(under(w.xyz), 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vV, vP;
      void main() {
        vec3 n = normalize(vN);
        float rim = pow(max(0.0, 1.0 - abs(dot(n, normalize(vV)))), 2.0);
        vec3 c = mix(vec3(0.008, 0.020, 0.080), vec3(0.018, 0.070, 0.19), smoothstep(-0.1, 1.0, n.y));
        c += vec3(0.10, 0.55, 0.72) * rim * 0.9;
        gl_FragColor = vec4(c, 0.94);
        #include <colorspace_fragment>
      }`,
  }));
  // Its stars: along the back, round the head, out to the tips.
  const S: Record<string, readonly [number, number, number, number]> = {
    nose: [0, 1.0, 18, 1.5], l1: [-3.0, 2.6, 12.5, 0.9], r1: [3.0, 2.6, 12.5, 0.9], top: [0, 3.5, 7, 1.6], l2: [-3.6, 2.6, 5, 0.8], r2: [3.6, 2.6, 5, 0.8], mid: [0, 3.2, -1, 1.1], back: [0, 2.3, -8, 1.3], tail: [0, 1.4, -14.5, 1], fl: [-7.2, 1.3, -21.8, 1.4], fr: [7.2, 1.3, -21.8, 1.4], pl: [-8.2, -1.0, 7, 1], pr: [8.2, -1.0, 7, 1], tl: [-12.9, -1.9, 1.8, 1.5], tr: [12.9, -1.9, 1.8, 1.5],
  };
  const P = Object.fromEntries(Object.entries(S).map(([k, [x, y, z]]) => [k, bend(new Vector3(x, y, z))]));
  const links = 'nose-l1 nose-r1 l1-top r1-top top-mid mid-back back-tail tail-fl tail-fr l1-pl r1-pr pl-tl pr-tr top-l2 top-r2'.split(' ').map((l) => l.split('-').map((k) => P[k]!) as [Vector3, Vector3]);
  const line = links.flatMap(([a, b]) => {
    const d = b.clone().sub(a), q = new Vector3(d.z, 0, -d.x).normalize().multiplyScalar(0.11);
    const [A, B] = [a.clone().addScaledVector(d, 0.09), b.clone().addScaledVector(d, -0.09)];
    const c = [A.clone().add(q), A.clone().sub(q), B.clone().add(q), B.clone().sub(q)] as const;
    return [c[0], c[2], c[1], c[1], c[2], c[3]].flatMap((p) => [p.x, p.y + 0.3, p.z]);
  });
  const thread = new Mesh(new BufferGeometry().setAttribute('position', attr(line, 3)), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2, fog: false, toneMapped: false,
    vertexShader: `${UNDER} void main() { vec4 w = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(under(w.xyz) + vec3(0.0, 0.02, 0.0), 1.0); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(vec3(0.30, 0.62, 0.95), 0.62);\n#include <colorspace_fragment>\n}',
  }));
  const dust = Array.from({ length: 90 }, (_, i) => {
    const [a, b, c] = [1, 2, 3].map((k) => (Math.sin(i * 127.1 * k + k * 31.7) * 43758.5453) % 1);
    const z = -12 + Math.abs(a!) * 29;
    const wide = 4.3 * Math.sin(Math.min(1, (z + 17) / 24) * 1.57) * (z > 12 ? 1 - (z - 12) / 9 : 1);
    return [...bend(new Vector3(b! * wide * 0.9, 2.7, z)).toArray(), 0.16 + 0.3 * Math.abs(c!) ** 3];
  });
  const all = [...Object.entries(S).map(([k, s]) => [...P[k]!.toArray(), s[3]]), ...dust];
  const stars = new Points(new BufferGeometry().setAttribute('position', attr(all.flatMap((s) => s.slice(0, 3)), 3)).setAttribute('size', attr(all.map((s) => s[3]!), 1)), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false, uniforms: { uPx: { value: 1 } },
    vertexShader: `${UNDER} attribute float size; uniform float uPx; void main() { vec4 w = modelMatrix * vec4(position + vec3(0.0, 0.4, 0.0), 1.0); vec4 mv = viewMatrix * vec4(under(w.xyz) + vec3(0.0, 0.03, 0.0), 1.0); gl_PointSize = size * uPx * 1.25 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `void main() {
      vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float d = length(q);
      float ray = max(0.0, 1.0 - d) * (smoothstep(0.10, 0.0, q.x) + smoothstep(0.10, 0.0, q.y)) * 0.8;
      gl_FragColor = vec4(vec3(0.72, 0.90, 1.0) * (smoothstep(0.34, 0.16, d) + ray + 0.35 * pow(max(0.0, 1.0 - d), 3.0)), 1.0);
      #include <colorspace_fragment>
    }`,
  }));
  const way = yaw + 0.22;
  const g = group(m, lake as unknown as Mesh);
  [body, thread, stars].forEach((o, i) => {
    o.position.copy(swim);
    o.rotation.y = way;
    o.frustumCulled = false;
    o.renderOrder = 3 + i;
    o.layers.set(1);
    g.add(o);
  });
  m.stage.camera.layers.enable(1);
  const u = lake.getRenderTarget() && (lake.material as ShaderMaterial).uniforms;
  let big: number | undefined;
  const fin = bend(new Vector3(0, 0, -7)).applyAxisAngle(new Vector3(0, 1, 0), way).add(swim);
  return {
    island, eye: [133, 38, 12], look: [88, 20, -5], fov: 60,
    each: (t) => {
      const scene = m.stage.scene;
      for (const n of ['water', 'swell']) scene.getObjectByName(n)?.traverse((o) => void (o.visible = false));
      lake.getReflectionCamera(m.stage.camera).layers.set(0);
      haze(m, 130, 420);
      const dot = ((scene.getObjectByName('stars') as Points).material as ShaderMaterial).uniforms['uDot']!;
      big ??= dot.value * 1.7;
      dot.value = big;
      u['uT']!.value = t;
      (u['uBoat']!.value as Vector4).set(m.boat.x, m.boat.z, m.boat.yaw, 0);
      (u['uRing']!.value as Vector4).set(fin.x, fin.z, 400, 0);
      (stars.material as ShaderMaterial).uniforms['uPx']!.value = px(m);
    },
  };
}
