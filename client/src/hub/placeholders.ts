import { BufferAttribute, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_Y } from '../world/dressing';
import { box, prism, rock } from '../world/landmarks/shapes';
import { THEMES, type ThemeId } from '../world/landmarks/themes';
import { SKY_GLSL, SKY_UNIFORMS } from '../world/sky';
import { trophyModel } from '../world/trophy-cup';
import { ISLET_R, type Slot } from './horizon-plan';

/** What a placeholder shows: open (its colour), locked by a path (grey) or finished (gold flag and two gold cups). */
export type PlaceholderState = 'open' | 'locked' | 'done';

/** Heights above the water (m): the mast top and how deep a lowered placeholder sinks (mast top left); cards hang from the waterline. */
export const MAST_TOP = 9.4;
export const CARD_Y = WATER_Y;
const SINK = MAST_TOP - 0.9;
/** Gold cups on a finished course's islet. */
export const CUPS = 2;
/** The gold of a finished course's flag (the pad card's gold rim). */
export const GOLD_FLAG = 0xffc21a;
/** Seconds to lower or raise. */
const LOWER_S = 1.2;

const THEME_ORDER: readonly ThemeId[] = ['library', 'science', 'sports', 'arts', 'harbour'];
/** The flag colour of the course at site-order position i (today's pad colours, in the same order). */
export const flagColour = (i: number): number => THEMES[THEME_ORDER[i % THEME_ORDER.length]!].accent;

const STATE = { open: 0, locked: 1, done: 2 } as const;
const PART = { base: 0, flag: 1, cup: 2 } as const;

/** One placeholder facing +z (towards the harbour): a sandy islet with a grassy top and rocks, a mast, its flag, two cups. */
export function placeholderGeometry(): BufferGeometry {
  const tag = (g: BufferGeometry, part: number): BufferGeometry => {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(flat.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') flat.deleteAttribute(key);
    flat.setAttribute('part', new BufferAttribute(new Float32Array(flat.getAttribute('position').count).fill(part), 1));
    return flat;
  };
  const base = [
    prism(ISLET_R - 0.5, ISLET_R, 1.4, 9, 0xf2d79b, 0, -0.8),
    prism(ISLET_R - 1.8, ISLET_R - 0.7, 0.9, 7, 0x6cc04a, 0, 0.6),
    rock(1.1, 0x8a93a3, -2.3, 0.4, -1.2),
    rock(0.8, 0x9aa3ad, 2.4, 0.3, -1.6),
    prism(0.2, 0.26, MAST_TOP - 1.2, 6, 0x8a5a33, 0, 1.2),
    prism(0.34, 0.34, 0.3, 6, 0xf6ead3, 0, MAST_TOP - 0.1),
  ].map((g) => tag(g, PART.base));
  const flag = [box(3.2, 1.9, 0.14, 0xffffff, 1.8, MAST_TOP - 2.3, 0)].map((g) => tag(g, PART.flag));
  const cups = Array.from({ length: CUPS }, (_, k) => (k === 0 ? -1 : 1)).flatMap((side) =>
    trophyModel('gold').parts.map((g) => tag(g.clone().scale(2.6, 2.6, 2.6).translate(side * 1.6, 1.4, 1.2), PART.cup)),
  );
  const parts = [...base, ...flag, ...cups];
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

/**
 * The course stand-ins on the hub's horizon: one instanced mesh (1 draw call), unfogged and tinted towards the sky behind
 * them by distance (they stand far past the clear bubble), each flying its course's flag; `lower` sinks the lane's
 * neighbours to their mast tops while a gate is up.
 */
export class Placeholders {
  readonly mesh: InstancedMesh;
  private readonly material: MeshLambertMaterial;
  private readonly flags: InstancedBufferAttribute;
  private readonly states: InstancedBufferAttribute;
  private readonly bySlot = new Map<number, number>();
  private readonly depth: Float32Array;
  private readonly target: Float32Array;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  private readonly s = new Vector3(1, 1, 1);
  private readonly p = new Vector3();

  constructor(
    private readonly slots: readonly Slot[],
    private readonly facing: { readonly x: number; readonly z: number },
  ) {
    const n = Math.max(1, slots.length);
    const geometry = placeholderGeometry();
    this.flags = new InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.states = new InstancedBufferAttribute(new Float32Array(n), 1);
    geometry.setAttribute('flag', this.flags);
    geometry.setAttribute('state', this.states);
    this.material = new MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, SKY_UNIFORMS);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 flag;\nattribute float state;\nvarying vec3 vSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (part > 1.5 && state < 1.5) transformed = vec3(0.0);')
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
if (part > 0.5 && part < 1.5) vColor.rgb = flag;
if (state > 0.5 && state < 1.5) vColor.rgb = mix(vColor.rgb, vec3(dot(vColor.rgb, vec3(0.3, 0.59, 0.11))), 0.85);`,
        )
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${SKY_GLSL}`)
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
vec3 toSpot = vSpot - cameraPosition;
float horizon = smoothstep(40.0, 420.0, length(toSpot.xz)) * 0.72;
gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, horizon);`,
        );
    };
    this.mesh = new InstancedMesh(geometry, this.material, n);
    this.mesh.name = 'placeholders';
    this.mesh.count = slots.length;
    this.depth = new Float32Array(n);
    this.target = new Float32Array(n);
    slots.forEach((s, i) => this.bySlot.set(s.course, i));
    for (let i = 0; i < slots.length; i++) this.pose(i);
    this.mesh.computeBoundingSphere();
  }

  /** How many placeholders stand. */
  get count(): number {
    return this.mesh.count;
  }

  /** The slot of `course`, or null when it has none. */
  at(course: number): Slot | null {
    const i = this.bySlot.get(course);
    return i === undefined ? null : this.slots[i]!;
  }

  /** Paints every placeholder: `colour` its flag colour, `state` grey, coloured or gold. */
  set(states: ReadonlyMap<number, { readonly colour: number; readonly state: PlaceholderState }>): void {
    const c = new Color();
    this.slots.forEach((s, i) => {
      const v = states.get(s.course) ?? { colour: flagColour(i), state: 'open' as const };
      c.setHex(v.state === 'done' ? GOLD_FLAG : v.colour);
      this.flags.setXYZ(i, c.r, c.g, c.b);
      this.states.setX(i, STATE[v.state]);
    });
    this.flags.needsUpdate = true;
    this.states.needsUpdate = true;
  }

  /** The state each placeholder shows (checks). */
  stateOf(course: number): PlaceholderState | null {
    const i = this.bySlot.get(course);
    if (i === undefined) return null;
    return (['open', 'locked', 'done'] as const)[this.states.getX(i)]!;
  }

  /** The flag colour (hex) of `course` (checks). */
  flagOf(course: number): number | null {
    const i = this.bySlot.get(course);
    return i === undefined ? null : new Color(this.flags.getX(i), this.flags.getY(i), this.flags.getZ(i)).getHex();
  }

  /** Sinks `courses` to their mast tops and raises every other one, eased over about a second. */
  lower(courses: readonly number[]): void {
    this.target.fill(0);
    for (const c of courses) {
      const i = this.bySlot.get(c);
      if (i !== undefined) this.target[i] = 1;
    }
  }

  /** Eases the lowering one frame; returns true while anything moved. */
  update(dt: number): boolean {
    let moved = false;
    for (let i = 0; i < this.slots.length; i++) {
      const d = this.depth[i]!;
      const t = this.target[i]!;
      if (d === t) continue;
      this.depth[i] = t > d ? Math.min(t, d + dt / LOWER_S) : Math.max(t, d - dt / LOWER_S);
      this.pose(i);
      moved = true;
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
    return moved;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }

  /** Instance i on its slot, its front turned to the harbour, sunk by its lowering. */
  private pose(i: number): void {
    const s = this.slots[i]!;
    const k = this.depth[i]!;
    this.q.setFromAxisAngle(this.up, Math.atan2(this.facing.x - s.x, this.facing.z - s.z));
    this.m.compose(this.p.set(s.x, WATER_Y - SINK * k * k * (3 - 2 * k), s.z), this.q, this.s);
    this.mesh.setMatrixAt(i, this.m);
  }
}
