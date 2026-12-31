import { BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, type BufferGeometry, type Vector4 } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { SEA_VERTEX, SEA_VERTEX_PARS, WATER_ORDER } from '../world/water';
import { SURGE_FRONT, SWELL, SWELL_GLSL, swellShape } from './swell-shape';

/** The sea surface's height and slope where the boat floats (the boat rides it). */
export interface SeaSurface {
  height(x: number, z: number): number;
  /** Slope along x and z (m per m) into `out`. */
  slope(x: number, z: number, out: { x: number; z: number }): void;
}

/** The sea as it is drawn: its mesh, and the one material whose uniforms every wave reads. */
export type SeaMesh = Mesh<BufferGeometry, ShaderMaterial>;

/** How far the patch stands above the flat sea (m). */
const PROUD = 0.03;

/** How much swell a point carries: none on the beach, full past `shoreOut` m of open water. */
export function shoreFade(x: number, z: number, islands: readonly Circle[]): number {
  let shore = Infinity;
  for (const c of islands) shore = Math.min(shore, Math.hypot(x - c.x, z - c.z) - c.radius);
  const u = Math.min(1, Math.max(0, (shore - SWELL.shoreIn) / (SWELL.shoreOut - SWELL.shoreIn)));
  return u * u * (3 - 2 * u);
}

/**
 * The swell on the real sea surface: a grid patch round the boat drawn with the sea's own shader (its shade
 * goes with the swell each point carries, so its rim melts into the sea), crests lifted on the CPU from one height
 * function the boat rides too. The low tier has no patch: its sea lifts its own corners (`surge`), and inks
 * crests only while there are any (`rough`). `want(a)` asks for crests
 * `a` m high this frame (the biggest ask wins, eased); 0 hides it.
 */
export class SwellField implements SeaSurface {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  /** Low tier: the sea's material with its crests inked, and the one it wears in calm. */
  private readonly rough: ShaderMaterial | null = null;
  private readonly calm: ShaderMaterial | null;
  yaw = 0;
  /** Crest height now (m). */
  amp = 0;
  private asked = 0;
  private t = 0;
  private cx = Infinity;
  private cz = Infinity;
  private readonly weight: Float32Array = new Float32Array(0);

  constructor(
    private readonly islands: readonly Circle[],
    private readonly sea: SeaMesh | null,
    low: boolean,
  ) {
    this.calm = sea?.material ?? null;
    if (!sea) return;
    if (low) {
      const { vertexShader, fragmentShader, uniforms, defines } = sea.material;
      this.rough = new ShaderMaterial({ fog: true, defines: { ...defines, SURGE: '' }, uniforms, vertexShader, fragmentShader });
      return;
    }
    const g = new PlaneGeometry(SWELL.radius * 2, SWELL.radius * 2, SWELL.cells, SWELL.cells).rotateX(-Math.PI / 2);
    g.deleteAttribute('uv');
    this.weight = new Float32Array(g.getAttribute('position').count);
    g.setAttribute('weight', new BufferAttribute(this.weight, 1));
    this.mesh = new Mesh(g, swellMaterial(sea.material));
    this.mesh.renderOrder = WATER_ORDER + 0.01;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'swell';
  }

  /** What a swell is drawn with, to compile before the first one. */
  drawnWith(): Mesh | null {
    return this.rough ? new Mesh(this.sea!.geometry, this.rough) : this.mesh;
  }

  /** Asks for crests `a` m high this frame. */
  want(a: number): void {
    this.asked = Math.max(this.asked, a);
  }

  height(x: number, z: number): number {
    if (this.amp < 1e-3) return 0;
    const edge = this.edge(x - this.cx, z - this.cz);
    return edge > 0 ? this.amp * edge * shoreFade(x, z, this.islands) * swellShape(x, z, this.t, this.yaw) : 0;
  }

  slope(x: number, z: number, out: { x: number; z: number }): void {
    const e = 0.4;
    out.x = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    out.z = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
  }

  /** Eases toward this frame's ask, follows the boat at (x, z) and lifts the crests. */
  update(x: number, z: number, dt: number): void {
    this.t += dt;
    this.amp += (this.asked - this.amp) * Math.min(1, dt * SWELL.ease);
    if (this.asked === 0 && this.amp < 0.01) this.amp = 0;
    this.asked = 0;
    const { mesh, sea } = this;
    if (mesh) mesh.visible = this.amp > 0;
    if (this.amp > 0) {
      const sx = Math.round(x / SWELL.step) * SWELL.step;
      const sz = Math.round(z / SWELL.step) * SWELL.step;
      if (sx !== this.cx || sz !== this.cz) this.recentre(sx, sz);
    }
    if (sea) {
      if (this.rough) sea.material = this.amp > 0 ? this.rough : this.calm!;
      (this.calm!.uniforms['uSwell']!.value as Vector4).set(this.cx, this.cz, this.amp, this.yaw);
      this.calm!.uniforms['uSwellTime']!.value = this.t;
    }
    if (!mesh?.visible) return;
    const { cx: sx, cz: sz } = this;
    const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    for (let i = 0; i < this.weight.length; i++) {
      const w = this.weight[i]!;
      // Troughs stay just above the flat sea, which would show through them.
      a[i * 3 + 1] = w > 0 ? this.amp * w * swellShape(a[i * 3]! + sx, a[i * 3 + 2]! + sz, this.t, this.yaw) + PROUD * Math.min(1, w * 8) : 0;
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  dispose(): void {
    if (this.rough) this.sea!.material = this.calm!;
    this.rough?.dispose();
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
  }

  /** 1 inside the patch, easing to 0 at its rim. */
  private edge(dx: number, dz: number): number {
    const r = Math.hypot(dx, dz) / SWELL.radius;
    const u = Math.min(1, Math.max(0, (0.95 - r) / 0.4));
    return u * u * (3 - 2 * u);
  }

  private recentre(x: number, z: number): void {
    this.cx = x;
    this.cz = z;
    if (!this.mesh) return;
    this.mesh.position.set(x, WATER_Y, z);
    const a = this.mesh.geometry.getAttribute('position').array as Float32Array;
    for (let i = 0; i < this.weight.length; i++) {
      const lx = a[i * 3]!;
      const lz = a[i * 3 + 2]!;
      const e = this.edge(lx, lz);
      this.weight[i] = e > 0 ? e * shoreFade(lx + x, lz + z, this.islands) : 0;
    }
    this.mesh.geometry.getAttribute('weight').needsUpdate = true;
  }
}

/**
 * The sea's own shader on the swell patch: same uniforms (shared by reference, so time, haze and sky stay in step), the vertex
 * stage passes the lifted surface and its normal, and the faces are shaded by the sun.
 */
export function swellMaterial(sea: ShaderMaterial): ShaderMaterial {
  const marker = 'gl_FragColor = vec4(col, 1.0);';
  if (!sea.fragmentShader.includes(marker)) throw new Error('swell: sea shader changed');
  const fragment = sea.fragmentShader
    .replace('varying vec2 vShade;', 'varying vec2 vShade, vSurge;\n      varying vec3 vNrm;\n      varying float vLift, vWeight;\n      uniform vec4 uSwell;')
    .replace(
      marker,
      `float amp = max(uSwell.z, 0.01);
        float up = vLift / amp;
        col *= mix(1.0, (1.0 + 2.2 * (dot(normalize(vNrm), uSun) - uSun.y)) * (0.78 + 0.3 * up), vWeight * smoothstep(0.1, 0.4, amp));
        // Each crest inked as the sea's own rows are, its lace trailing down its back.
        float behind = fract(${SURGE_FRONT} - vSurge.x);
        float pixel = fwidth(vSurge.x) * 1.1 + 1e-4;
        float ink = vSurge.y * smoothstep(0.3, 0.6, up);
        float crest = stroke(behind, ink * (0.115 - 0.060 * luck), pixel);
        crest = max(crest, smoothstep(0.1, 0.6, ink) * (1.0 - smoothstep(0.0, 0.06 + pixel, luck - 0.56 + behind * 1.3)) * min(1.0, behind / pixel) * 0.50);
        col = mix(col, uFoam * vMood, crest);
        ${marker}`,
    );
  return new ShaderMaterial({
    fog: true,
    defines: { ...sea.defines },
    uniforms: sea.uniforms,
    vertexShader: /* glsl */ `${SEA_VERTEX_PARS}${SWELL_GLSL}
      varying vec3 vNrm;
      attribute float weight;
      varying float vLift, vWeight;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNrm = normal;
        vLift = position.y;
        vWeight = min(1.0, weight * 2.0);
        surge(world.xz);
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        ${SEA_VERTEX}
      }`,
    fragmentShader: fragment,
  });
}
