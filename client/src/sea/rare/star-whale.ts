import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { WATER_Y } from '../../world/dressing';
import { join, loft, plate, type Cut } from '../../world/loft';

/** Metres its middle swims under the water. */
const DEEP = 7;
/** Its swim, in its own frame (+z ahead), and its place on the water's face where the eye sees it through the water. */
const SWIM = /* glsl */ `
  uniform float uTime, uTurn;
  vec3 swim(vec3 p) {
    float tail = smoothstep(6.0, -22.0, p.z);
    float ahead = p.z / 20.0;
    return vec3(p.x + 1.4 * sin(p.z * 0.13 + 0.5) + uTurn * 9.0 * ahead * ahead, p.y + tail * 1.6 * sin(p.z * 0.1 + uTime * 1.5) + 0.1 * abs(p.x) * tail * cos(uTime * 1.5 + 0.6) + 0.10 * abs(p.x) * (1.0 - tail) * sin(uTime * 0.9), p.z);
  }
  vec3 under(vec3 w) {
    float y = ${(WATER_Y + 0.12).toFixed(2)};
    return w.y > y ? w : cameraPosition + (w - cameraPosition) * (cameraPosition.y - y) / (cameraPosition.y - w.y);
  }`;

/** Its stars: the place on it and how big each is. Along the back, round the head, out to the tips. */
const STARS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  nose: [0, 1.0, 18, 1.5], l1: [-3.0, 2.6, 12.5, 0.9], r1: [3.0, 2.6, 12.5, 0.9], top: [0, 3.5, 7, 1.6], l2: [-3.6, 2.6, 5, 0.8], r2: [3.6, 2.6, 5, 0.8], mid: [0, 3.2, -1, 1.1], back: [0, 2.3, -8, 1.3],
  tail: [0, 1.4, -14.5, 1], fl: [-7.2, 1.3, -21.8, 1.4], fr: [7.2, 1.3, -21.8, 1.4], pl: [-8.2, -1.0, 7, 1], pr: [8.2, -1.0, 7, 1], tl: [-12.9, -1.9, 1.8, 1.5], tr: [12.9, -1.9, 1.8, 1.5],
};
const LINKS = 'nose-l1 nose-r1 l1-top r1-top top-mid mid-back back-tail tail-fl tail-fr l1-pl r1-pr pl-tl pr-tr top-l2 top-r2'.split(' ').map((l) => l.split('-').map((k) => new Vector3(...(STARS[k]!.slice(0, 3) as [number, number, number]))) as [Vector3, Vector3]);

/** A great whale, 40 m, swimming along +z. */
function body(): BufferGeometry {
  const rows: Cut[] = ([[-18, 0.5, 0.45, 0.5], [-15.5, 0.5, 0.8, 0.9], [-12, 0.4, 1.3, 1.3], [-8, 0.2, 2.2, 2.0], [-4, 0.1, 3.1, 2.7], [0, 0, 3.9, 3.2], [4, 0, 4.4, 3.5], [8, 0, 4.5, 3.4], [12, -0.1, 4.1, 3.0], [15.5, -0.2, 3.2, 2.3], [18, -0.3, 2.0, 1.4], [19.2, -0.4, 0.9, 0.7]] as const).map(([z, y, w, h]) => ({ z, y, w, h, c: 0.5 }));
  const parts = [loft(rows, 0xffffff)];
  for (const s of [-1, 1]) {
    parts.push(plate([[s * 3.6, -0.8, 11], [s * 8.5, -1.6, 8.5], [s * 13.6, -2.2, 2.2], [s * 13.2, -2.2, 0.6], [s * 8.2, -1.6, 4.6], [s * 3.8, -0.8, 7]], 0.5, 0xffffff));
    parts.push(plate([[s * 0.1, 0.8, -16.4], [s * 4.2, 0.9, -18.2], [s * 7.8, 1.1, -22.4], [s * 4.0, 1.0, -21.2], [s * 0.1, 0.8, -20]], 0.35, 0xffffff));
  }
  return join(parts);
}

/** The lines between its stars. */
function threads(): BufferGeometry {
  const at = LINKS.flatMap(([a, b]) => {
    const d = b.clone().sub(a);
    const side = new Vector3(d.z, 0, -d.x).normalize().multiplyScalar(0.11);
    const [p, r] = [a.clone().addScaledVector(d, 0.09), b.clone().addScaledVector(d, -0.09)];
    const c = [p.clone().add(side), p.clone().sub(side), r.clone().add(side), r.clone().sub(side)];
    return [0, 2, 1, 1, 2, 3].flatMap((i) => [c[i]!.x, c[i]!.y + 0.3, c[i]!.z]);
  });
  return new BufferGeometry().setAttribute('position', floats(at, 3));
}

/** Its stars, and the dust of small ones on its back. */
function sky(): BufferGeometry {
  const dust = Array.from({ length: 90 }, (_, i) => {
    const [a, b, c] = [1, 2, 3].map((k) => (Math.sin(i * 127.1 * k + k * 31.7) * 43758.5453) % 1) as [number, number, number];
    const z = -12 + Math.abs(a) * 29;
    const wide = 4.3 * Math.sin(Math.min(1, (z + 17) / 24) * 1.57) * (z > 12 ? 1 - (z - 12) / 9 : 1);
    return [b * wide * 0.9, 2.7, z, 0.16 + 0.3 * Math.abs(c) ** 3];
  });
  const all = [...Object.values(STARS), ...dust];
  return new BufferGeometry().setAttribute('position', floats(all.flatMap(([x, y, z]) => [x!, y! + 0.4, z!]), 3)).setAttribute('size', floats(all.map((s) => s[3]!), 1));
}
const floats = (a: readonly number[], n: number): BufferAttribute => new BufferAttribute(new Float32Array(a), n);

/** One of the sea's great whales with the stars on its back, seen in the still water. */
export class StarWhale {
  readonly group = new Group();
  /** How much of its body and of its stars shows (0-1). */
  readonly skin = { value: 0 };
  readonly stars = { value: 0 };
  /** Which way it bends (-1 to 1), and pixels a metre covers at 1 m. */
  readonly turn = { value: 0 };
  readonly px = { value: 1 };
  private readonly time = { value: 0 };
  private readonly parts: readonly (Mesh | Points)[];

  constructor() {
    const shared = { uTime: this.time, uTurn: this.turn };
    const light = { transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false } as const;
    this.parts = [
      new Mesh(body(), new ShaderMaterial({
        transparent: true, fog: false, toneMapped: false, uniforms: { ...shared, uShow: this.skin },
        vertexShader: `${SWIM} varying vec3 vN, vV; void main() { vec4 w = modelMatrix * vec4(swim(position), 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(under(w.xyz), 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uShow; varying vec3 vN, vV;
          void main() {
            vec3 n = normalize(vN);
            float rim = pow(max(0.0, 1.0 - abs(dot(n, normalize(vV)))), 3.0);
            vec3 c = mix(vec3(0.008, 0.020, 0.080), vec3(0.018, 0.070, 0.19), smoothstep(-0.1, 1.0, n.y));
            c += vec3(0.05, 0.36, 0.50) * rim * 0.8;
            gl_FragColor = vec4(c, 0.94 * uShow);
            #include <colorspace_fragment>
          }`,
      })),
      new Mesh(threads(), new ShaderMaterial({
        ...light, side: DoubleSide, uniforms: { ...shared, uShow: this.stars },
        vertexShader: `${SWIM} void main() { vec4 w = modelMatrix * vec4(swim(position), 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(under(w.xyz) + vec3(0.0, 0.02, 0.0), 1.0); }`,
        fragmentShader: 'uniform float uShow; void main() { gl_FragColor = vec4(vec3(0.30, 0.62, 0.95) * uShow, 0.62);\n#include <colorspace_fragment>\n}',
      })),
      new Points(sky(), new ShaderMaterial({
        ...light, uniforms: { ...shared, uShow: this.stars, uPx: this.px },
        vertexShader: `${SWIM} attribute float size; uniform float uPx; varying float vOn; void main() { vec4 w = modelMatrix * vec4(swim(position), 1.0); vec4 mv = viewMatrix * vec4(under(w.xyz) + vec3(0.0, 0.03, 0.0), 1.0); vOn = 0.85 + 0.15 * sin(uTime * 1.3 + position.z * 2.0 + position.x); gl_PointSize = size * uPx * 1.25 / -mv.z; // A little nearer on the same line of sight, clear of its back.
 gl_Position = projectionMatrix * vec4(mv.xyz * 0.9, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uShow; varying float vOn;
          void main() {
            vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float d = length(q);
            float ray = max(0.0, 1.0 - d) * (smoothstep(0.10, 0.0, q.x) + smoothstep(0.10, 0.0, q.y)) * 0.8;
            gl_FragColor = vec4(vec3(0.72, 0.90, 1.0) * (smoothstep(0.34, 0.16, d) + ray + 0.35 * pow(max(0.0, 1.0 - d), 3.0)) * uShow * vOn, 1.0);
            #include <colorspace_fragment>
          }`,
      })),
    ];
    this.parts.forEach((o, i) => {
      o.frustumCulled = false;
      o.renderOrder = 3 + i;
      o.raycast = () => undefined;
    });
    this.group.name = 'star-whale';
    this.group.add(...this.parts);
    this.group.visible = false;
  }

  /** Its middle over the sea floor at (x, z), heading `yaw`. */
  place(x: number, z: number, yaw: number, time: number): void {
    this.group.position.set(x, WATER_Y - DEEP, z);
    this.group.rotation.y = yaw;
    this.time.value = time;
    this.group.visible = this.skin.value + this.stars.value > 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.parts) o.geometry.dispose(), (o.material as ShaderMaterial).dispose();
  }
}
