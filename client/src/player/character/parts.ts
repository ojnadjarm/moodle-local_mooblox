/** Bones of the Kenney blocky rig, then ours for what swings on the back, in skin-index order. */
export const BONES = ['root', 'leg-left', 'leg-right', 'torso', 'arm-left', 'arm-right', 'head', 'cape', 'tail', 'wing-left', 'wing-right'] as const;
export type BoneName = (typeof BONES)[number];

export type Vec3 = readonly [number, number, number];

/** Our own bones: what each hangs from and where it turns, in bind space. */
export const JOINTS: Readonly<Partial<Record<BoneName, { readonly on: BoneName; readonly at: Vec3 }>>> = {
  cape: { on: 'torso', at: [0, 1.84, -0.34] },
  tail: { on: 'root', at: [0, 0.98, -0.3] },
  'wing-left': { on: 'torso', at: [0.16, 1.66, -0.42] },
  'wing-right': { on: 'torso', at: [-0.16, 1.66, -0.42] },
};

/** Under a hat: `crown` = hair a hat hides, `underhat` = hair shown only then. */
export type HatTag = 'crown' | 'underhat';

/** An axis-aligned box in bind space (metres, +z = front), flat-coloured. */
export interface BoxPart {
  readonly kind: 'box';
  readonly bone: BoneName;
  readonly min: Vec3;
  readonly max: Vec3;
  readonly colour: number;
  readonly tag?: HatTag;
  /** Chamfer of the four vertical edges (metres): an eight-sided block that catches the light on its corners. */
  readonly bevel?: number;
}

/** A four-sided pyramid: base rectangle at min.y, apex anywhere. */
export interface SpikePart {
  readonly kind: 'spike';
  readonly bone: BoneName;
  readonly min: Vec3;
  readonly max: Vec3;
  readonly apex: Vec3;
  readonly colour: number;
  readonly tag?: HatTag;
}

/** A quad showing an atlas tile, multiplied by `colour`; it faces the front, or `behind`. */
export interface QuadPart {
  readonly kind: 'quad';
  readonly bone: BoneName;
  readonly centre: Vec3;
  readonly width: number;
  readonly height: number;
  readonly tile: string;
  readonly colour: number;
  readonly mirror?: boolean;
  readonly behind?: boolean;
  /** How far its foot stands out from its top along z (m), on cloth that hangs at a slant. */
  readonly lean?: number;
}

/** A designed model (a hat from `cosmetics/hats.glb`): flat-shaded triangles with linear vertex colours, in bind space. */
export interface MeshPart {
  readonly kind: 'mesh';
  readonly bone: BoneName;
  /** xyz per vertex, three vertices per triangle. */
  readonly positions: Float32Array;
  /** Linear rgb per vertex. */
  readonly colours: Float32Array;
  readonly tag?: HatTag;
}

export type Part = BoxPart | SpikePart | QuadPart | MeshPart;

/** Bind-space bounds of the body blocks (Kenney Blocky Characters 2.0 proportions). */
export const BODY = {
  head: { min: [-0.4, 1.9, -0.4], max: [0.4, 2.7, 0.4] },
  torso: { min: [-0.4, 1.0, -0.3], max: [0.4, 1.9, 0.3] },
  armLeft: { min: [0.4, 0.8, -0.3], max: [0.8, 1.9, 0.1] },
  armRight: { min: [-0.8, 0.8, -0.3], max: [-0.4, 1.9, 0.1] },
  legLeft: { min: [0, 0, -0.2], max: [0.4, 1.0, 0.2] },
  legRight: { min: [-0.4, 0, -0.2], max: [0, 1.0, 0.2] },
} as const;

export function box(bone: BoneName, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: number, tag?: HatTag): BoxPart {
  return tag ? { kind: 'box', bone, min: [x0, y0, z0], max: [x1, y1, z1], colour, tag } : { kind: 'box', bone, min: [x0, y0, z0], max: [x1, y1, z1], colour };
}

/** A box with chamfered vertical edges. */
export function block(bone: BoneName, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: number, bevel: number, tag?: HatTag): BoxPart {
  return { kind: 'box', bone, min: [x0, y0, z0], max: [x1, y1, z1], colour, bevel, ...(tag && { tag }) };
}

/** Both sides of a part built for +x, mirrored to -x. */
export function mirrored(make: (sign: 1 | -1) => Part[]): Part[] {
  return [...make(1), ...make(-1)];
}

/** Scales an sRGB colour's channels by `k` (0..1 darker, >1 lighter, clamped). */
export function shade(hex: number, k: number): number {
  const c = (s: number) => Math.min(255, Math.round(((hex >> s) & 255) * k));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** The tone that goes with `hex` in stripes and trims: a pale one of its own, or a deeper one when it is pale itself. */
export function accent(hex: number): number {
  const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
  if (r * 0.3 + g * 0.6 + b * 0.1 > 185) return shade(hex, 0.7);
  return mix(hex, 0xf6ead3, 0.72);
}

/** `k` of the way from colour `a` to `b`. */
export function mix(a: number, b: number, k: number): number {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
