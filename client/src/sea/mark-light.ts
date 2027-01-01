import { CylinderGeometry, DoubleSide, Mesh, ShaderMaterial, Vector4 } from 'three';
import type { Destination } from '../domain/destination';
import type { Plot } from '../world/layout';

/**
 * Where the lit `dest` (the student's own mark, else the guide's next step) is in course `course`: on its activity once ashore on its island, else (no plot) on the
 * port of its island; null for a mark beyond this sea (the arch is its sign) or an island this sea does not have.
 */
export function markSpot(
  dest: Destination | null,
  course: number,
  here: { readonly walking: boolean; readonly current: number },
  islandOf: (section: number) => number,
  plotOf: (activity: number) => Plot | null,
  ports: number,
): { readonly island: number; readonly plot: Plot | null } | null {
  if (!dest || (dest.kind !== 'island' && dest.kind !== 'activity') || dest.course !== course) return null;
  const island = islandOf(dest.section);
  if (island < 0 || island >= ports) return null;
  return { island, plot: dest.kind === 'activity' && here.walking && here.current === island ? plotOf(dest.activity) : null };
}

/** A light's foot, radius and height (m). */
export interface LightAt {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly h: number;
}

/** Seconds the light takes to come or go, and how far off (m) it stops getting smaller. */
const FADE = 0.6;
const FAR = 90;

/** The light over the student's own mark, or the guide's next step: amber air round the whole of it, seen through an open shell; the ground's shader lights what stands in it (`pool`). */
export class MarkLight {
  /** Middle x, y, z and radius of what is lit. */
  readonly pool = new Vector4(0, 0, 0, 1);
  readonly on = { value: 0 };
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;
  private readonly time = { value: 0 };
  private at: LightAt | null = null;
  private woke = 0;

  constructor() {
    const shell = new CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    const air = new ShaderMaterial({
      uniforms: { uOn: this.on, uTime: this.time },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vAt;
        varying vec3 vOut;
        varying float vIn;
        varying float vFar;
        void main() {
          float off = length(cameraPosition.xz - modelMatrix[3].xz);
          // Far across the sea it stays as wide to the eye as from ${FAR} m.
          vAt = (modelMatrix * vec4(position * max(1.0, off / ${FAR.toFixed(1)}), 1.0)).xyz;
          vOut = position;
          vIn = smoothstep(0.9, 2.0, off / length(modelMatrix[0].xyz));
          vFar = smoothstep(25.0, 90.0, off);
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOn;
        uniform float uTime;
        varying vec3 vAt;
        varying vec3 vOut;
        varying float vIn;
        varying float vFar;
        void main() {
          // Thick in the middle and nothing at the rim, as the air of a round light is.
          float thick = abs(dot(normalize(vOut.xz), normalize(cameraPosition.xz - vAt.xz)));
          float up = 1.0 - vOut.y;
          float low = up * up * up;
          float turn = atan(vOut.x, vOut.z);
          float rays = 0.86 + 0.14 * sin(turn * 9.0 + uTime * 0.11) * sin(turn * 5.0 - uTime * 0.17);
          float a = pow(thick, 2.6) * smoothstep(0.0, 0.7, thick) * mix(up * mix(0.66, 1.0, vFar), 0.95, low * low) * mix(1.0, smoothstep(0.0, 0.15, vOut.y), vFar) * rays * (gl_FrontFacing ? 0.2 : 1.0) * mix(0.1, 1.0, vIn) * uOn;
          gl_FragColor = vec4(mix(vec3(1.0, 0.87, 0.60), vec3(1.0, mix(0.71, 0.64, vFar), mix(0.20, 0.10, vFar)), max(low, vFar * 0.85)), a);
        }`,
    });
    this.mesh = new Mesh(shell, air);
    this.mesh.name = 'mark-light';
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
  }

  /** Where it stands (null: nowhere). */
  get spot(): LightAt | null {
    return this.at;
  }

  /** Shines at `to`, or goes out with null; it goes out before it comes up elsewhere. Call once per frame. */
  update(dt: number, to: LightAt | null): void {
    const stay = to && (!this.at || (to.x === this.at.x && to.z === this.at.z));
    this.woke = Math.max(0, Math.min(1, this.woke + (stay ? dt : -dt) / FADE));
    if (stay) this.at = to;
    else if (this.woke === 0) this.at = null;
    this.mesh.visible = this.woke > 0;
    this.time.value += dt;
    this.on.value = this.woke * this.woke * (3 - 2 * this.woke) * (0.94 + 0.06 * Math.sin(this.time.value * 1.7593));
    if (!this.at) return;
    const { x, y, z, r, h } = this.at;
    this.pool.set(x, y, z, r);
    this.mesh.position.set(x, y, z);
    this.mesh.scale.set(r, h, r);
  }
}
