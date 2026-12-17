import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector2, Vector3, type Camera } from 'three';
import type { Slot } from './horizon-plan';
import { signCell, SignAtlas, type SignEntry } from './hub-signs';

/** Up to this many courses every placeholder shows its card; past it at most 3 do (looked-at, picked, Next). */
export const ALL_CARDS = 10;
/** Card width on screen (px) and its share of the view's width between those bounds; cards are 2:1. */
export const CARD_PX = { min: 150, max: 240, share: 0.12 } as const;
/** Pixels between a placeholder's waterline and the top of its card (the card hangs under the islet). */
export const CARD_GAP = 6;
/** Pixels nearer the centre a new looked-at card must be before it takes over from the one shown (no flicker on a sweep). */
const HOLD_PX = 24;

/** A card's screen rectangle (px, y down): its centre; the card hangs `CARD_GAP` under its anchor. */
export interface CardRect {
  readonly course: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The view as the card rule reads it: a slot's anchor on screen (null when behind or off screen), the card size, the centre. */
export interface CardView {
  project(slot: Slot): { readonly x: number; readonly y: number } | null;
  readonly card: { readonly w: number; readonly h: number };
  readonly centre: { readonly x: number; readonly y: number };
}

/** Card size (px) for a view `width` px wide. */
export function cardSize(width: number): { w: number; h: number } {
  const w = Math.round(Math.min(CARD_PX.max, Math.max(CARD_PX.min, width * CARD_PX.share)));
  return { w, h: Math.round(w / 2) };
}

/** Whether two card rectangles overlap. */
export function overlaps(a: CardRect, b: CardRect): boolean {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
}

/**
 * The courses whose card shows: every one up to 10; over 10 the picked one, the Next course and the one nearest the centre
 * of view that overlaps neither (`held`, the one shown last, stays until another is clearly nearer).
 */
export function shown(slots: readonly Slot[], view: CardView, picked: number | null, next: number | null, held: number | null = null): number[] {
  if (slots.length <= ALL_CARDS) return slots.map((s) => s.course);
  const out: number[] = [];
  for (const c of [picked, next]) if (c !== null && !out.includes(c) && slots.some((s) => s.course === c)) out.push(c);
  const fixed = out.map((c) => rectOf(slots.find((s) => s.course === c)!, view)).filter((r): r is CardRect => r !== null);
  let best: { course: number; d: number } | null = null;
  let keep: { course: number; d: number } | null = null;
  for (const s of slots) {
    if (out.includes(s.course)) continue;
    const r = rectOf(s, view);
    if (!r || fixed.some((f) => overlaps(f, r))) continue;
    const d = Math.hypot(r.x - view.centre.x, r.y - r.h / 2 - view.centre.y);
    if (!best || d < best.d) best = { course: s.course, d };
    if (s.course === held) keep = { course: s.course, d };
  }
  const look = keep && best && keep.d <= best.d + HOLD_PX ? keep : best;
  if (look) out.push(look.course);
  return out;
}

/** A HUD element's box on screen (px). */
export interface ScreenBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Pixels kept between a HUD element and a card it pushed down. */
const HUD_MARGIN = 6;

/** Each card moved straight down below every HUD box it would sit under (its x stays, so cards still line up). */
export function dodge(rects: readonly CardRect[], hud: readonly ScreenBox[]): CardRect[] {
  return rects.map((r) => {
    let y = r.y;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of hud) {
        const under = r.x + r.w / 2 > b.left && r.x - r.w / 2 < b.right && y + r.h / 2 > b.top && y - r.h / 2 < b.bottom;
        if (under) y = b.bottom + HUD_MARGIN + r.h / 2;
      }
    }
    return y === r.y ? r : { ...r, y };
  });
}

/** The card's rectangle (centre x, centre y), or null off screen. */
export function rectOf(slot: Slot, view: CardView): CardRect | null {
  const p = view.project(slot);
  if (!p) return null;
  return { course: slot.course, x: p.x, y: p.y + CARD_GAP + view.card.h / 2, w: view.card.w, h: view.card.h };
}

/** A card quad, then its stem (a thin line from the islet down to the card), per card. */
const CARD_VERTS = 6;
const PER_CARD = 12;
/** Stem width (px). */
const STEM_PX = 3;

const VERTEX = /* glsl */ `
attribute vec2 corner;
attribute float on;
attribute float drop;
attribute float stem;
uniform vec2 size;
uniform vec2 resolution;
uniform float gap;
uniform float stemWidth;
varying vec2 vUv;
varying float vStem;
void main() {
  vUv = uv;
  vStem = stem;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec2 off = stem > 0.5 ? vec2(corner.x * stemWidth, corner.y * (gap + drop)) : corner * size - vec2(0.0, gap + drop);
  c.xy += off / resolution * 2.0 * c.w;
  gl_Position = on > 0.5 ? c : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 stemColour;
varying vec2 vUv;
varying float vStem;
void main() {
  vec4 t = vStem > 0.5 ? vec4(stemColour, 1.0) : texture2D(map, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(t.rgb, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * The horizon's course cards: up to 10 camera-facing quads in one mesh (1 draw call), a fixed size on screen at any distance,
 * painted from the hub's pad cells (`hub-signs.ts`). `update` picks the shown courses each frame and repaints only on a change.
 */
export class HorizonCards {
  readonly mesh: Mesh;
  private readonly atlas = new SignAtlas(0.5);
  private readonly material: ShaderMaterial;
  private readonly anchors: Float32Array;
  private readonly on: Float32Array;
  private readonly drop: Float32Array;
  private readonly uvs: Float32Array;
  private readonly bySlot = new Map<number, Slot>();
  private showing: number[] = [];
  private rectsNow: CardRect[] = [];
  private readonly v = new Vector3();

  /**
   * `slots` on the horizon, `entry` the pad card of a course, `top` the anchors' height (the islets' waterline).
   */
  constructor(
    private readonly slots: readonly Slot[],
    private readonly entry: (course: number) => SignEntry,
    private readonly top: number,
  ) {
    for (const s of slots) this.bySlot.set(s.course, s);
    const n = ALL_CARDS * PER_CARD;
    this.anchors = new Float32Array(n * 3);
    this.on = new Float32Array(n);
    this.drop = new Float32Array(n);
    this.uvs = new Float32Array(n * 2);
    const corners = new Float32Array(n * 2);
    const stems = new Float32Array(n);
    const quad = [-0.5, -1, 0.5, -1, 0.5, 0, -0.5, -1, 0.5, 0, -0.5, 0];
    for (let i = 0; i < ALL_CARDS; i++) {
      corners.set(quad, i * PER_CARD * 2);
      // The stem: x ±0.5 of its width, y -1 at the card's top to 0 at the islet.
      corners.set(quad, (i * PER_CARD + CARD_VERTS) * 2);
      stems.fill(1, i * PER_CARD + CARD_VERTS, (i + 1) * PER_CARD);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.anchors, 3));
    g.setAttribute('corner', new BufferAttribute(corners, 2));
    g.setAttribute('on', new BufferAttribute(this.on, 1));
    g.setAttribute('drop', new BufferAttribute(this.drop, 1));
    g.setAttribute('stem', new BufferAttribute(stems, 1));
    g.setAttribute('uv', new BufferAttribute(this.uvs, 2));
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { map: { value: this.atlas.texture }, size: { value: new Vector2(CARD_PX.min, CARD_PX.min / 2) }, resolution: { value: new Vector2(1, 1) }, gap: { value: CARD_GAP }, stemWidth: { value: STEM_PX }, stemColour: { value: new Color(0xf6ead3) } },
      depthWrite: false,
      // Labels: they hang over the nearer water below their islet, so they draw over the scene.
      depthTest: false,
    });
    this.mesh = new Mesh(g, this.material);
    this.mesh.name = 'horizon-cards';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  /** The courses whose card shows now, and their rectangles on screen. */
  get courses(): readonly number[] {
    return this.showing;
  }

  get rects(): readonly CardRect[] {
    return this.rectsNow;
  }

  /** Picks and places the cards for `camera` on a `width` x `height` px view, below the `hud` boxes; returns true when the picture changed. */
  update(camera: Camera, width: number, height: number, picked: number | null, next: number | null, hud: readonly ScreenBox[] = [], slotsShown: (course: number) => boolean = () => true): boolean {
    const card = cardSize(width);
    const u = this.material.uniforms;
    let changed = u['size']!.value.x !== card.w || u['resolution']!.value.x !== width || u['resolution']!.value.y !== height;
    (u['size']!.value as Vector2).set(card.w, card.h);
    (u['resolution']!.value as Vector2).set(width, height);
    const view: CardView = {
      card,
      centre: { x: width / 2, y: height / 2 },
      project: (s) => {
        if (!slotsShown(s.course)) return null;
        this.v.set(s.x, this.top, s.z).project(camera);
        if (this.v.z > 1 || this.v.z < -1 || Math.abs(this.v.x) > 1.2 || Math.abs(this.v.y) > 1.2) return null;
        return { x: ((this.v.x + 1) / 2) * width, y: ((1 - this.v.y) / 2) * height };
      },
    };
    const held = this.slots.length > ALL_CARDS ? (this.showing.find((c) => c !== picked && c !== next) ?? null) : null;
    const next2 = shown(this.slots, view, picked, next, held);
    const placed = next2.map((c) => rectOf(this.bySlot.get(c)!, view)).filter((r): r is CardRect => r !== null);
    this.rectsNow = dodge(placed, hud);
    const same = next2.length === this.showing.length && next2.every((c, i) => c === this.showing[i]);
    if (!same) {
      this.showing = next2;
      this.place();
      changed = true;
    }
    return this.lower(placed) || changed;
  }

  /** Writes each shown card's push below the HUD; returns true when one changed. */
  private lower(placed: readonly CardRect[]): boolean {
    let changed = false;
    this.showing.forEach((course, i) => {
      const k = placed.findIndex((r) => r.course === course);
      const d = k < 0 ? 0 : Math.round(this.rectsNow[k]!.y - placed[k]!.y);
      if (this.drop[i * PER_CARD] === d) return;
      this.drop.fill(d, i * PER_CARD, (i + 1) * PER_CARD);
      changed = true;
    });
    if (changed) this.mesh.geometry.getAttribute('drop').needsUpdate = true;
    return changed;
  }

  /** Repaints the shown cards (a course's values changed). */
  repaint(): void {
    this.place();
  }

  private place(): void {
    const entries: SignEntry[] = [];
    this.on.fill(0);
    this.showing.forEach((course, i) => {
      const s = this.bySlot.get(course)!;
      entries.push(this.entry(course));
      const [u0, v0, u1, v1] = signCell(i);
      this.uvs.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * PER_CARD * 2);
      for (let k = 0; k < PER_CARD; k++) this.anchors.set([s.x, this.top, s.z], (i * PER_CARD + k) * 3);
      this.on.fill(1, i * PER_CARD, (i + 1) * PER_CARD);
    });
    this.atlas.paint(entries);
    const g = this.mesh.geometry;
    for (const name of ['position', 'on', 'uv']) g.getAttribute(name).needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.atlas.dispose();
  }
}
