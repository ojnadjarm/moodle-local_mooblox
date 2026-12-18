import { BufferGeometry, Color, Float32BufferAttribute, MeshLambertMaterial, Vector3, type Object3D } from 'three';
import { skyTint } from '../hub/rainbow-arch-art';
import { WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { hidden, type Isle, type Sector } from './far-isles-plan';
import { Herd, type SeaContext, type SeaSystem } from './sea-life';

/** How much the sky behind tints the isles (distant land in the haze). */
const HAZE = 0.7;
/** Metres over the water the feet melt into the far sea. */
const FEET = 3.5;
/** Shore, slope and crest tones before the haze. */
const TONES = [0xcbb88e, 0x6f9a5c, 0x587f4d] as const;

/** What keeps the isles out of the way: the hub's course arc, and the yaw from the ring centre to a raised placeholder. */
export interface FarClear {
  readonly arc: Sector | null;
  readonly raised: { readonly x: number; readonly z: number } | null;
}

/** One far isle, 1 m wide, deep and tall from the waterline: a main hill and a lower shoulder, flat-shaded, at most 120 triangles. */
export function isleGeometry(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const rand = seededRandom(22);
  const c = new Color();
  const hill = (cx: number, cz: number, seg: number, rings: readonly (readonly [number, number, number])[], peak: readonly [number, number, number]): void => {
    const pts = rings.map(([r, y, tone]) => Array.from({ length: seg }, (_, k) => {
      const a = (k / seg) * 2 * Math.PI;
      const j = r * (0.82 + rand() * 0.3);
      return [cx + Math.sin(a) * j, y, cz + Math.cos(a) * j, tone] as const;
    }));
    const put = (...vs: (readonly [number, number, number, number])[]): void => {
      for (const v of vs) {
        pos.push(v[0], v[1], v[2]);
        c.setHex(TONES[v[3]]!);
        col.push(c.r, c.g, c.b);
      }
    };
    for (let r = 0; r + 1 < pts.length; r++) {
      for (let k = 0; k < seg; k++) {
        const a = pts[r]![k]!;
        const b = pts[r]![(k + 1) % seg]!;
        const d = pts[r + 1]![k]!;
        const e = pts[r + 1]![(k + 1) % seg]!;
        put(a, b, e, a, e, d);
      }
    }
    const top = [cx + peak[0], peak[1], cz + peak[2], 2] as const;
    const last = pts[pts.length - 1]!;
    for (let k = 0; k < seg; k++) put(last[k]!, last[(k + 1) % seg]!, top);
  };
  hill(0.06, 0, 12, [[0.5, -0.12, 0], [0.47, 0.05, 0], [0.34, 0.36, 1], [0.18, 0.74, 2]], [0.07, 1, -0.05]);
  hill(-0.24, 0.06, 7, [[0.26, -0.1, 0], [0.16, 0.3, 1]], [-0.02, 0.5, 0.02]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The far isles (D22): 16 island shapes on a 360-460 m ring round the boat (round the eye on foot), so they never come
 * nearer; one instanced mesh, tinted by the sky behind, unfogged and depth-tested so anything real covers them. Scenery
 * only: no pick, no solid, no name. The ones `clear` says stand in the way of a course lower into the sea.
 */
export class FarIsles implements SeaSystem {
  private readonly herd: Herd;
  private readonly material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  private readonly eye = new Vector3();
  private shown: readonly number[] = [];

  constructor(
    add: (o: Object3D) => void,
    readonly isles: readonly Isle[],
    private readonly clear: (from: { x: number; z: number }) => FarClear,
  ) {
    this.material.onBeforeCompile = (shader) =>
      skyTint(shader, HAZE, `gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, 1.0 - smoothstep(${WATER_Y.toFixed(1)}, ${(WATER_Y + FEET).toFixed(1)}, vSpot.y));`);
    this.herd = new Herd(isleGeometry(), this.material, isles.length);
    this.herd.mesh.name = 'far-isles';
    this.herd.mesh.raycast = () => undefined;
    add(this.herd.mesh);
  }

  /** The mesh (probes). */
  get mesh() {
    return this.herd.mesh;
  }

  /** The isles standing now, by id (probes). */
  get standing(): readonly number[] {
    return this.shown;
  }

  update(ctx: SeaContext, _dt: number): void {
    const from = ctx.afloat ? ctx.boat : ctx.camera.getWorldPosition(this.eye);
    const c = this.clear(from);
    const raised = c.raised ? Math.atan2(c.raised.x - from.x, c.raised.z - from.z) : null;
    const off = new Set(hidden(this.isles, c.arc, raised));
    const shown: number[] = [];
    for (const i of this.isles) {
      if (off.has(i.id)) {
        this.herd.hide(i.id);
        continue;
      }
      shown.push(i.id);
      this.herd.set(i.id, from.x + Math.sin(i.yaw) * i.distance, WATER_Y, from.z + Math.cos(i.yaw) * i.distance, i.spin, 0, 0, i.width, i.height, i.depth);
    }
    this.shown = shown;
    this.herd.commit();
  }

  dispose(): void {
    this.herd.dispose();
    this.herd.mesh.geometry.dispose();
    this.material.dispose();
  }
}
