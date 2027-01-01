import { Vector2, Vector4, type DataTexture } from 'three';

/** Where the sea has drawn back: full within `side[0]` rad of the way out and `far[0]` m past the island's rim, none beyond the second. Twin: `tideMask` in the shader. */
export const TIDE_ROOM = { side: [0.75, 1.9], far: [48, 66] } as const;
/** The bed as the sea reads it: metres from `BED_MAP.from` before the rim, over `side[1]` rad to both sides. */
export const BED_MAP = { from: -4, to: 92 } as const;

/** What the sea is lowered by: the island's middle and radius and how far it is down there (m), the way out, and its bed. */
export const TIDE = {
  uTide: { value: new Vector4(0, 0, 1, 0) },
  uTideWay: { value: new Vector2(1, 0) },
  uBed: { value: null as DataTexture | null },
};

const smoothstep = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** How much (0-1) of the ebb a place has, `a` rad off the way out and `past` m from the rim. */
export const tideMask = (a: number, past: number): number => (1 - smoothstep(TIDE_ROOM.side[0], TIDE_ROOM.side[1], Math.abs(a))) * (1 - smoothstep(TIDE_ROOM.far[0], TIDE_ROOM.far[1], past));

/** How far (m) the sea is down at (x, z) now. */
export function tideDrop(x: number, z: number): number {
  const { x: cx, y: cz, z: r, w: drop } = TIDE.uTide.value;
  if (drop <= 0) return 0;
  const [dx, dz, way] = [x - cx, z - cz, TIDE.uTideWay.value];
  return drop * tideMask(Math.atan2(way.x * dz - way.y * dx, way.x * dx + way.y * dz), Math.hypot(dx, dz) - r);
}

const n = (v: number): string => v.toFixed(3);
/** GLSL: how far the sea is down at p, and the metres to its edge there, read off how deep it stands over its bed. */
export const TIDE_GLSL = /* glsl */ `
      uniform vec4 uTide;
      uniform vec2 uTideWay;
      uniform sampler2D uBed;
      vec2 tideAt(vec2 p) {
        vec2 q = p - uTide.xy;
        return vec2(atan(uTideWay.x * q.y - uTideWay.y * q.x, dot(uTideWay, q)), length(q) - uTide.z);
      }
      float tideMask(vec2 t) { return (1.0 - smoothstep(${n(TIDE_ROOM.side[0])}, ${n(TIDE_ROOM.side[1])}, abs(t.x))) * (1.0 - smoothstep(${n(TIDE_ROOM.far[0])}, ${n(TIDE_ROOM.far[1])}, t.y)); }
      float tideShore(vec2 t, float y, float shore) {
        float deep = y - texture2D(uBed, vec2(t.x / ${n(TIDE_ROOM.side[1] * 2)} + 0.5, (t.y - ${n(BED_MAP.from)}) / ${n(BED_MAP.to - BED_MAP.from)})).r;
        return mix(shore, min(shore, max(0.0, deep) * 12.0), smoothstep(0.0, 0.3, uTide.w * tideMask(t)));
      }`;
