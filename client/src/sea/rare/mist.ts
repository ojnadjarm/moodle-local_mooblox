import { BackSide, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import { smooth } from '../../world/climate';
import { WATER_Y } from '../../world/dressing';
import { SKY_GLSL, SKY_UNIFORMS } from '../../world/sky';

/** Metres from the eye at which the mist closes over everything. */
const CLOSED = 125;
/** The banks that drift before and behind what stands in the mist: metres from it towards the eye, how high, how thick. */
const BANKS = [[-26, 40, 0.7], [26, 17, 0.55], [70, 8, 0.5]] as const;
const WIDE = 620;

/** The morning mist over the sea: a wall all round that takes the horizon and the clouds, and banks low on the water. One number shows it. */
export class Mist {
  readonly group = new Group();
  private readonly k = { value: 0 };
  private readonly low = { value: 0 };
  private readonly time = { value: 0 };
  private readonly wall: Mesh;
  private readonly banks: readonly Mesh[];

  constructor() {
    this.group.name = 'mist';
    this.wall = new Mesh(new SphereGeometry(CLOSED, 20, 12), new ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, side: BackSide, uniforms: { ...SKY_UNIFORMS, uMist: this.k },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.0); }',
      fragmentShader: `${SKY_GLSL} uniform float uMist; varying vec3 vD; void main() { gl_FragColor = vec4(pow(skyColour(normalize(vD)), vec3(2.2)), 0.96 * uMist);\n#include <colorspace_fragment>\n}`,
    }));
    this.wall.frustumCulled = false;
    this.wall.renderOrder = 2.5;
    this.banks = BANKS.map(([, h, a], i) => {
      const m = new Mesh(new PlaneGeometry(WIDE, h).translate(0, h / 2, 0), new ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, toneMapped: false, side: DoubleSide, uniforms: { ...SKY_UNIFORMS, uMist: this.low, uTime: this.time },
        defines: { THICK: a.toFixed(2), SEED: (i * 3.7 + 1).toFixed(1) },
        vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `${SKY_GLSL}
          uniform float uMist, uTime;
          varying vec2 vUv; varying vec3 vW;
          void main() {
            float x = vUv.x * ${(WIDE / 60).toFixed(2)} + SEED + uTime * 0.02;
            float top = 0.50 + 0.20 * sin(x * 2.1) + 0.12 * sin(x * 5.3 + 1.0) + 0.06 * sin(x * 11.0);
            float a = smoothstep(top + 0.22, top - 0.38, vUv.y) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
            vec3 c = pow(skyColour(normalize(vec3(vW.x - cameraPosition.x, 6.0, vW.z - cameraPosition.z))), vec3(2.2));
            gl_FragColor = vec4(c * 1.03, a * THICK * uMist);
            #include <colorspace_fragment>
          }`,
      }));
      m.renderOrder = 4 + i;
      m.visible = false;
      return m;
    });
    this.group.add(this.wall, ...this.banks);
    this.group.visible = false;
  }

  /** Lays the banks round (x, z) as seen from (ex, ez). */
  lay(x: number, z: number, ex: number, ez: number): void {
    const d = Math.hypot(ex - x, ez - z);
    this.banks.forEach((m, i) => {
      const k = BANKS[i]![0] / d;
      m.position.set(x + (ex - x) * k, WATER_Y - 1, z + (ez - z) * k);
      m.rotation.y = Math.atan2(ex - x, ez - z);
    });
  }

  /** Shows the mist `k` thick and its banks `low` (0-1). */
  show(k: number, low: number, time: number): void {
    this.group.visible = k > 0;
    this.k.value = smooth(k);
    this.time.value = time;
    this.low.value = smooth(low);
    for (const m of this.banks) m.visible = low > 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of [this.wall, ...this.banks]) m.geometry.dispose(), (m.material as ShaderMaterial).dispose();
  }
}
