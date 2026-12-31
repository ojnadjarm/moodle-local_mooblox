import { BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { NO_SWELL, SEA_VERTEX, SEA_VERTEX_PARS, SHORE_PAD, WATER_ORDER } from '../world/water';

/**
 * Swell sets: wave length and speed (m, m/s: a little faster than cruise, so crests overtake the boat and lift it from the
 * stern), the patch round the boat (radius, cells per side), its re-centring step, and the shore fade (m).
 */
export const SWELL = { length: 30, speed: 12, radius: 85, cells: 64, step: 10, shoreIn: 6, shoreOut: 24, ease: 0.6 } as const;

/** The sea surface's height and slope where the boat floats (the boat rides it). */
export interface SeaSurface {
  height(x: number, z: number): number;
  /** Slope along x and z (m per m) into `out`. */
  slope(x: number, z: number, out: { x: number; z: number }): void;
}

const K = (Math.PI * 2) / SWELL.length;
/** GLSL: the foam on a facet `lift` m up, by its `luck`: broken chips along the crests. */
const CREST = 'smoothstep(0.88, 0.96, lift / max(uSwell.z, 0.01) + (luck - 0.5) * 0.9) * (0.3 + 0.5 * luck) * smoothstep(0.1, 0.4, uSwell.z)';

/** Raw swell shape at (x, z), time `t`, travelling along `yaw`: 0..1, sharp crests, wide troughs, in sets of three. */
export function swellShape(x: number, z: number, t: number, yaw: number): number {
  const along = x * Math.sin(yaw) + z * Math.cos(yaw);
  const across = x * Math.cos(yaw) - z * Math.sin(yaw);
  const phase = K * along - K * SWELL.speed * t;
  const crest = Math.pow(0.5 + 0.5 * Math.cos(phase), 1.6);
  const set = 0.72 + 0.28 * Math.cos(phase / 3 + across * 0.035);
  return crest * set;
}

/** How much swell a point carries: none on the beach, full past `shoreOut` m of open water. */
export function shoreFade(x: number, z: number, islands: readonly Circle[]): number {
  let shore = Infinity;
  for (const c of islands) shore = Math.min(shore, Math.hypot(x - c.x, z - c.z) - c.radius);
  const u = Math.min(1, Math.max(0, (shore - SWELL.shoreIn) / (SWELL.shoreOut - SWELL.shoreIn)));
  return u * u * (3 - 2 * u);
}

/**
 * The swell on the real sea surface: a grid patch round the boat drawn with the sea's own shader (flat where the swell is
 * zero, so it melts into the sea; pushed back in depth so only raised water wins), crests lifted on the CPU from one height
 * function the boat rides too. The low tier has no patch: its sea lifts its own facets (`liftSea`). `want(a)` asks for crests
 * `a` m high this frame (the biggest ask wins, eased); 0 hides it.
 */
export class SwellField implements SeaSurface {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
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
    private readonly sea: ShaderMaterial | null,
    private readonly low: boolean,
  ) {
    if (!sea) return;
    if (low) {
      liftSea(sea);
      return;
    }
    const g = new PlaneGeometry(SWELL.radius * 2, SWELL.radius * 2, SWELL.cells, SWELL.cells).rotateX(-Math.PI / 2);
    g.deleteAttribute('uv');
    this.weight = new Float32Array(g.getAttribute('position').count);
    // Flat water loses the depth test to the sea itself; raised water (a few cm up) wins.
    this.mesh = new Mesh(g, Object.assign(swellMaterial(sea), { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }));
    this.mesh.renderOrder = WATER_ORDER + 0.01;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'swell';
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
    if (sea && this.low) {
      (sea.uniforms['uSwell']!.value as Vector4).set(this.cx, this.cz, this.amp, this.yaw);
      sea.uniforms['uSwellTime']!.value = this.t;
    }
    if (!mesh?.visible) return;
    const { cx: sx, cz: sz } = this;
    const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    for (let i = 0; i < this.weight.length; i++) {
      const w = this.weight[i]!;
      const h = w > 0 ? this.amp * w * swellShape(a[i * 3]! + sx, a[i * 3 + 2]! + sz, this.t, this.yaw) : 0;
      a[i * 3 + 1] = h;
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.material.uniforms['uAmp']!.value = this.amp;
  }

  dispose(): void {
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
  }
}

/** Lets the low tier's sea lift its own facets: `swellShape` and its fades as GLSL, whole facets white on the crests. */
export function liftSea(sea: ShaderMaterial): void {
  if (!sea.vertexShader.includes(NO_SWELL)) throw new Error('swell: low sea shader changed');
  sea.uniforms['uSwell'] = { value: new Vector4() };
  sea.uniforms['uSwellTime'] = { value: 0 };
  sea.vertexShader = sea.vertexShader.replace(NO_SWELL, /* glsl */ `uniform vec4 uSwell;
      uniform float uSwellTime;
      float swellAt(vec2 p) {
        if (uSwell.z <= 0.0) return 0.0;
        vec2 d = vec2(sin(uSwell.w), cos(uSwell.w));
        float phase = ${K.toFixed(6)} * (dot(p, d) - ${SWELL.speed.toFixed(1)} * uSwellTime);
        float shape = pow(0.5 + 0.5 * cos(phase), 1.6) * (0.72 + 0.28 * cos(phase / 3.0 + (p.x * d.y - p.y * d.x) * 0.035));
        float fade = (1.0 - smoothstep(0.55, 0.95, length(p - uSwell.xy) / ${SWELL.radius.toFixed(1)})) * smoothstep(${(SWELL.shoreIn - SHORE_PAD).toFixed(1)}, ${(SWELL.shoreOut - SHORE_PAD).toFixed(1)}, shoreAt(p));
        return uSwell.z * fade * shape;
      }
      float whitecap(float lift, float luck) { return ${CREST}; }`);
}

/**
 * The sea's own shader on the swell patch: same uniforms (shared by reference, so time, haze and sky stay in step), the vertex
 * stage passes the lifted surface and its normal, and the faces are shaded by the sun, whole facets white on the crests.
 */
export function swellMaterial(sea: ShaderMaterial): ShaderMaterial {
  const marker = 'gl_FragColor = vec4(col, 1.0);';
  if (!sea.fragmentShader.includes(marker)) throw new Error('swell: sea shader changed');
  const fragment = sea.fragmentShader
    .replace('varying vec2 vShade;', 'varying vec2 vShade;\n      varying vec3 vNrm;\n      varying float vLift;\n      uniform float uAmp;')
    .replace(
      marker,
      `float swFace = dot(normalize(vNrm), uSun) - uSun.y;
        float swUp = vLift / max(uAmp, 0.01);
        float swOn = smoothstep(0.1, 0.4, uAmp);
        col *= mix(1.0, (1.0 + 2.2 * swFace) * (0.78 + 0.3 * swUp), swOn);
        float lift = vLift - dot(vNrm.xz / vNrm.y, at - p);
        col = mix(col, uFoam * vMood, ${CREST.replaceAll('uSwell.z', 'uAmp')});
        ${marker}`,
    );
  return new ShaderMaterial({
    fog: true,
    defines: { ...sea.defines },
    uniforms: { ...sea.uniforms, uAmp: { value: 0 } },
    vertexShader: /* glsl */ `${SEA_VERTEX_PARS}
      varying vec3 vNrm;
      varying float vLift;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNrm = normal;
        vLift = position.y;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        ${SEA_VERTEX}
      }`,
    fragmentShader: fragment,
  });
}
