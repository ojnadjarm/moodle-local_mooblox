import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, InstancedMesh, MeshBasicMaterial, Object3D, type BufferGeometry } from 'three';
import { NIGHT_NOW } from '../world/climate-look';
import { CompletionTracking, isDone, type Section } from '../domain/types';
import { SITTING, type BeastKind } from '../world/beasts';
import { WATER_Y } from '../world/dressing';
import { cone } from '../world/landmarks/shapes';
import { join, painted } from '../world/loft';
import { PropColour } from '../world/props/prop-shapes';
import { mergeParts } from './creatures';
import { MOUTH, onTower, portPoint, WALL, type Harbour } from './ports';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** A port's light: the id it is remembered lit by, the beast on its towers (none without towers) and its flags, which are in colour. */
export interface Guard {
  readonly port: Harbour;
  readonly id: number;
  readonly beast: BeastKind | null;
  readonly flags: readonly boolean[];
}

/** The light from a bowl: its length, how far it swings to either side of the way in (rad) and how fast (rad/s). */
const BEAM = { length: 60, swing: 0.85, rate: 0.42 } as const;
/** Seconds the bowls take to catch and the eyes to open. */
const WAKE = 1.5;
/** How far up (rad) the light leans, over the boats. */
const LEAN = 0.05;
/** Colours that burn, as they show, and how much brighter than that they may glow. */
const BURN = { ember: 0xf0601c, iris: 0xffa42e, over: 1.25 } as const;
const SIDES = [-1, 1] as const;

/** The strings over the mouth: where they are tied (m either side, height), how they sag, how far the towers let them be seen, the room between two flags, the most on one string. */
export const STRING = { v: 9.6, y: 6.5, drop: 1.15, sag: 0.95, seen: 7.7, pitch: 2.5, row: 20, cords: 12 } as const;
/** Most flags over one mouth: of a longer row they stand for the share done. */
export const MOST_FLAGS = STRING.row * 2;
const PLAIN = new Color(0xf4e6cc);
const CORD = new Color(0xd9c38f);
const DONE = [0xf07a5f, 0xf6c445, 0x2f7fe0].map((c) => new Color(c));

/** Which flags over a port's mouth are in colour: one per activity a student can finish, in the course's order. */
export function flagsOf(section: Section | null): boolean[] {
  return shared(section?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None).map((a) => isDone(a.completion)) ?? []);
}

/** Which flags over a plaza's port are in colour: one per section a student can finish, a closed one's plain. */
export function plazaFlags(sections: readonly Section[]): boolean[] {
  return shared(sections.filter((s) => (s.available ? flagsOf(s).length : s.slots)).map((s) => s.available && flagsOf(s).every(Boolean)));
}

function shared(all: boolean[]): boolean[] {
  if (all.length <= MOST_FLAGS) return all;
  const done = all.filter(Boolean).length;
  const shown = done === all.length ? MOST_FLAGS : Math.min(MOST_FLAGS - 1, Math.ceil((done / all.length) * MOST_FLAGS));
  return Array.from({ length: MOST_FLAGS }, (_, k) => k < shown);
}

/** Height of string `row` (0 the upper) `v` m from the middle. */
export const stringY = (row: number, v: number): number => STRING.y - row * STRING.drop - STRING.sag * (1 - (v / STRING.v) ** 2);

/** Where `n` flags hang: their string, place across it and size. */
export function flagSpots(n: number): { row: number; v: number; w: number; h: number }[] {
  const rows = n > STRING.row ? 2 : 1;
  const per = Math.ceil(n / rows);
  const pitch = Math.min(STRING.pitch, (STRING.seen * 2) / Math.max(1, per));
  const w = Math.min(1.5, pitch * 0.66);
  return Array.from({ length: n }, (_, k) => {
    const row = Math.floor(k / per);
    const count = row ? n - per : per;
    return { row, v: ((k % per) - (count - 1) / 2) * pitch, w, h: rows > 1 ? 0.85 : Math.min(1.6, w * 1.15 + 0.25) };
  });
}

/**
 * The harbour mouths: two of the island's beast asleep on the towers, a string of flags between them, one in colour per activity
 * done, on a plaza per section done. With all in colour the kid lights them from the landing stage: the bowls burn, the eyes open
 * and their light swings over the sea, without fog so it shows from anywhere (the course seen from the water).
 */
export class Guardians implements SeaSystem {
  private readonly at: readonly { readonly guard: Guard; readonly beast: BeastKind; readonly island: number }[];
  private readonly eyes: Herd;
  private readonly flames: Herd;
  private readonly beams: Herd;
  private readonly flags: InstancedMesh;
  private readonly beamMaterial = new MeshBasicMaterial({ color: 0xfff1a8, vertexColors: true, transparent: true, opacity: 0.08, depthWrite: false, fog: false, blending: AdditiveBlending });
  private readonly waking = new Map<number, number>();
  /** The flags as last hung, of the islands that show. */
  private readonly hung: (readonly boolean[] | undefined)[];
  private readonly o = new Object3D();

  constructor(
    env: SeaEnv,
    guards: readonly Guard[],
    private readonly shows: (island: number) => boolean,
    private readonly isLit: (g: Guard) => boolean,
    private readonly isReady: (g: Guard) => boolean,
  ) {
    this.at = guards.flatMap((guard) => (guard.beast && guard.port.kind === 'walled' ? [{ guard, beast: guard.beast, island: guard.port.island }] : []));
    const n = this.at.length;
    this.hung = this.at.map(() => undefined);
    // The glow materials brighten by tier: taken out again, so an eye stays amber and a flame orange on every one.
    const burn = BURN.over / (env.kit.glowInstanced as MeshBasicMaterial).color.r;
    this.eyes = new Herd(eye(burn), env.kit.glowInstanced, n * 4);
    this.flames = new Herd(flame(burn), env.kit.glowInstanced, n * 2);
    this.beams = new Herd(beam(), this.beamMaterial, n * 2);
    this.flags = new InstancedMesh(flag(), env.kit.sceneryInstanced, Math.max(1, n * (MOST_FLAGS + STRING.cords * 2)));
    this.flags.setColorAt(0, PLAIN);
    this.flags.count = 0;
    this.flags.frustumCulled = false;
    for (const m of [this.eyes.mesh, this.flames.mesh, this.beams.mesh, this.flags]) env.add(m);
  }

  /** Starts the lighting moment of `g`. */
  light(g: Guard): void {
    this.waking.set(g.port.island, 0);
  }

  update(ctx: SeaContext, dt: number): void {
    this.at.forEach(({ guard, beast, island }, i) => {
      const h = guard.port;
      const shown = this.shows(island);
      let on = this.isLit(guard) ? 1 : 0;
      const w = this.waking.get(island);
      if (w !== undefined) {
        on = Math.min(1, w + dt / WAKE);
        if (on < 1) this.waking.set(island, on);
        else this.waking.delete(island);
      }
      // Ready to be lit: embers breathe in the bowls.
      const fire = on || (this.isReady(guard) ? 0.26 + 0.1 * Math.sin(ctx.time * 2.4) : 0);
      SIDES.forEach((side, k) => {
        const slot = i * 2 + k;
        const face = h.yaw - side * MOUTH.turn;
        const fly = Math.sin(ctx.time * 7 + slot * 2) * 0.06 + Math.sin(ctx.time * 11.3 + slot) * 0.04;
        const b = onTower(side, 0, MOUTH.bowl.z);
        const at = portPoint(h, b.u, b.v);
        if (shown && fire > 0) this.flames.set(slot, at.x, MOUTH.bowl.y + 0.1, at.z, ctx.time * 0.6 + slot, 0, 0, 0.6 + 0.4 * fire, fire * (1 + fly), 0.6 + 0.4 * fire);
        else this.flames.hide(slot);
        const { y, z, size, eye: e } = SITTING[beast];
        for (const s of SIDES) {
          const n = slot * 2 + (s > 0 ? 1 : 0);
          const p = onTower(side, s * e[0] * size, z + e[2] * size);
          const q = portPoint(h, p.u, p.v);
          if (shown && on > 0) this.eyes.set(n, q.x, MOUTH.top + y + e[1] * size, q.z, face, 0, 0, e[3] * size, e[3] * size * on, e[3] * size);
          else this.eyes.hide(n);
        }
        if (on > 0) this.beams.set(slot, at.x, MOUTH.bowl.y + 1.2, at.z, h.yaw + Math.sin(ctx.time * BEAM.rate + k * 2.1 + i) * BEAM.swing, -LEAN, 0, on, on, on);
        else this.beams.hide(slot);
      });
    });
    this.eyes.commit();
    this.flames.commit();
    this.beams.commit();
    this.beamMaterial.opacity = 0.08 + 0.07 * NIGHT_NOW.value.y;
    let stale = false;
    this.at.forEach(({ guard, island }, i) => {
      const now = this.shows(island) ? guard.flags : undefined;
      if (now !== this.hung[i]) stale = true;
      this.hung[i] = now;
    });
    if (stale) this.hang();
  }

  /** Hangs the strings of every island that shows. */
  private hang(): void {
    let n = 0;
    const put = (h: Harbour, v: number, y: number, roll: number, w: number, high: number, colour: Color): void => {
      const p = portPoint(h, WALL.u, v);
      this.o.position.set(p.x, y, p.z);
      this.o.rotation.set(0, h.yaw, roll, 'YXZ');
      this.o.scale.set(w, high, 1);
      this.o.updateMatrix();
      this.flags.setMatrixAt(n, this.o.matrix);
      this.flags.setColorAt(n++, colour);
    };
    this.at.forEach(({ guard }, i) => {
      const flags = this.hung[i];
      if (!flags) return;
      const spots = flagSpots(flags.length);
      for (let row = 0; row <= (spots.at(-1)?.row ?? -1); row++) {
        for (let k = 0; k < STRING.cords; k++) {
          const [a, b] = [k, k + 1].map((j) => ((j / STRING.cords) * 2 - 1) * STRING.v) as [number, number];
          const [ya, yb] = [stringY(row, a), stringY(row, b)];
          put(guard.port, (a + b) / 2, (ya + yb) / 2 + 0.05, Math.atan2(yb - ya, b - a), Math.hypot(b - a, yb - ya), 0.12, CORD);
        }
      }
      spots.forEach((s, k) => put(guard.port, s.v, stringY(s.row, s.v), Math.atan((2 * STRING.sag * s.v) / STRING.v ** 2), s.w, s.h, flags[k] ? DONE[k % DONE.length]! : PLAIN));
    });
    this.flags.count = n;
    this.flags.instanceMatrix.needsUpdate = true;
    this.flags.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    for (const h of [this.eyes, this.flames, this.beams]) h.dispose();
    this.flags.removeFromParent();
    this.flags.dispose();
    this.beamMaterial.dispose();
  }
}

/** Light along +z from its source, spent at its far end; three cones in each other, so its edge is soft. */
function beam(): BufferGeometry {
  const g = join([0.45, 0.75, 1].map((r) => new CylinderGeometry(2 * r, 0.45 * r, BEAM.length, 10, 3, true).rotateX(Math.PI / 2).translate(0, 0, BEAM.length / 2)));
  const pos = g.getAttribute('position');
  g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: pos.count }, (_, i) => Array<number>(3).fill(1 - pos.getZ(i) / BEAM.length)).flat()), 3));
  return g;
}

/** An open eye of radius 1 looking along +z: a dark rim, an amber iris, a round pupil with the lamp's glint. */
function eye(burn: number): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const round = (x: number, y: number, r: number, z: number, colour: number, n: number): void => {
    const c = new Color(colour).multiplyScalar(burn);
    for (let k = 0; k < n; k++) {
      const [a, b] = [(k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2];
      pos.push(x, y, z, x + Math.cos(a) * r, y + Math.sin(a) * r, z, x + Math.cos(b) * r, y + Math.sin(b) * r, z);
      for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
    }
  };
  round(0, 0, 1, 0, 0x140f1e, 12);
  round(0, 0, 0.86, 0.02, BURN.iris, 12);
  round(0, 0, 0.5, 0.04, 0x140f1e, 10);
  round(0.2, 0.24, 0.17, 0.06, PropColour.lamp, 6);
  return mergeParts([painted(pos, col)]);
}

/** A bowl's fire: a tall tongue with lower ones round it, embers at its foot (y 0), the lamp's light at its tips. */
function flame(burn: number): BufferGeometry {
  const g = join([[0, 0, 0.68, 2.0], [0.5, 0.1, 0.42, 1.15], [-0.32, 0.46, 0.42, 0.95], [-0.24, -0.46, 0.42, 1.3]].flatMap(([x, z, r, high]) => [cone(r!, high!, 6, 0, x, 0.25, z), cone(r!, 0.3, 6, 0).rotateX(Math.PI).translate(x!, 0.25, z!)]));
  const [low, high, c] = [new Color(BURN.ember).multiplyScalar(burn), new Color(PropColour.lamp).multiplyScalar(burn), new Color()];
  const [pos, col] = [g.getAttribute('position'), g.getAttribute('color')];
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(low, high, Math.min(1, pos.getY(i) / 1.6));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  return mergeParts([g]);
}

/** A flag 1 m wide hanging 1 m down from y 0, notched at its foot, seen from both sides; its cloth loose below the string. */
function flag(): BufferGeometry {
  const pos: number[] = [];
  const row = (y: number, mid: number): [number, number][] => [[-0.5, y], [0, mid], [0.5, y]];
  const rows = [row(0, 0), row(-0.5, -0.45), row(-1, -0.72)];
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 2; k++) {
      const [a, b, c, d] = [rows[i]![k]!, rows[i]![k + 1]!, rows[i + 1]![k + 1]!, rows[i + 1]![k]!];
      for (const p of [a, d, b, b, d, c]) pos.push(...p, 0.01);
      for (const p of [a, b, d, b, c, d]) pos.push(...p, -0.01);
    }
  }
  const g = mergeParts([painted(pos, pos.map(() => 1.3))]);
  const sway = g.getAttribute('sway');
  for (let i = 0; i < sway.count; i++) sway.setX(i, 0.4 * Math.min(0, g.getAttribute('position').getY(i)));
  return g;
}

/** The lowest the strings hang over the water (m): the boat's mast passes under them. */
export const mouthClear = (n: number): number => Math.min(...flagSpots(n).map((s) => stringY(s.row, s.v) - s.h)) - WATER_Y;
