/** Arrows the way can have at once, those that go out included. */
export const WAY_SLOTS = 16;
/** An arrow of stones in the ground (m): half its width, its length, how deep its tail is notched. */
export const ARROW = { half: 1.4, long: 2.2, notch: 1.05 } as const;
/** A wave at sea (m): half its width, how far each metre aside lies back, how far behind its front its light reaches. */
export const WAVE = { half: 5.4, back: 2, light: 9 } as const;

const f = (v: number): string => v.toFixed(3);

const PARS = /* glsl */ `
uniform vec4 uWayAt;                   // middle x, z of what is lit, its reach squared, seconds
uniform int uWayN;                     // arrows that lie there, the first ones below
uniform vec4 uWay[${WAY_SLOTS}];       // an arrow's tip x, z, the way it points
uniform vec4 uWayLit[${WAY_SLOTS}];    // its height at the tip, rise a metre back, how far it woke (below 0: it goes out), metres left to the goal; a wave's size
vec2 wayIn(vec4 a, vec2 p) { p -= a.xy; return vec2(p.x * a.w - p.y * a.z, -dot(p, a.zw)); }`;

const PAINT = /* glsl */ `${PARS}
const vec3 W_AMBER = vec3(1.0, 0.445, 0.018), W_HOT = vec3(1.0, 0.84, 0.42), W_CREAM = vec3(1.0, 0.92, 0.79);
vec3 wOut(vec3 c) { return linearToOutputTexel(vec4(c, 1.0)).rgb; }
float wSolid(float d, float px) { return clamp(0.5 - d / max(px, 1e-4), 0.0, 1.0); }`;

/** Paints the ground: its own stones wake as arrows cut from stones, and as a ring at the goal, or the compass rose let into a dock lights up. */
export const wayLand = (blades: boolean): string => /* glsl */ `${PAINT}
const float W_BLADES = ${blades ? '0.12' : '0.0'}; // laid grass stands this high
uniform vec4 uWayGoal;                 // x, y, z, how far it woke
uniform vec4 uPool;                    // the mark's light: middle x, y, z, radius
uniform float uPoolOn;
uniform float uWayRing;                // the ring's radius, 0: the rose
uniform float uWayGive[${WAY_SLOTS}];  // how far off its own slope the ground under an arrow lies
float wayHash(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 437.5); }
float wBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float wArrow(vec2 p) {
  p.x = abs(p.x);
  const vec2 A = normalize(vec2(${f(ARROW.long)}, -${f(ARROW.half)})), B = normalize(vec2(-${f(ARROW.notch)}, ${f(ARROW.half)}));
  return max(dot(p, A), dot(p - vec2(${f(ARROW.half)}, ${f(ARROW.long)}), B));
}
// What stands in the mark's light is warm and bright, and the ground under it amber.
vec3 inPool(vec3 col, vec3 w) {
  vec2 o = (w.xz - uPool.xz) / uPool.w;
  float in_ = 1.0 - dot(o, o) * 0.55;
  if (in_ <= 0.0 || uPoolOn <= 0.0) return col;
  in_ = smoothstep(0.0, 0.75, in_) * uPoolOn;
  float low = 1.0 - smoothstep(0.1, 0.5, w.y - uPool.y);
  col += col * vec3(0.34, 0.20, 0.0) * in_;
  // What stands in it has deeper colours than the air behind, so a gold thing stands out from the amber.
  col = max(mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.0 + 0.45 * (1.0 - low) * in_), 0.0);
  return mix(col, wOut(W_AMBER) * (0.55 + 0.6 * dot(col, vec3(0.3, 0.59, 0.11))), low * in_ * 0.72);
}
vec3 wayPaint(vec3 col, vec3 w) {
  float px = length(fwidth(w.xz)) * 0.8;
  vec3 face = cross(dFdx(w), dFdy(w));
  col = inPool(col, w);
  vec2 o = w.xz - uWayAt.xy;
  if (dot(o, o) > uWayAt.z) return col;
  // Nobody walks up a wall; laid grass lies every way.
  if (W_BLADES == 0.0 && face.y * face.y < 0.25 * dot(face, face)) return col;
  float stone = 0.0, joint = 0.0, spill = 0.0, level = 0.0, rim = 0.0;
  for (int i = 0; i < uWayN; i++) {
    vec4 lit = uWayLit[i];
    vec2 p = wayIn(uWay[i], w.xz);
    if (abs(p.x) > ${f(ARROW.half + 0.5)} || abs(p.y - ${f(ARROW.long / 2)}) > ${f(ARROW.long / 2 + 0.5)}) continue;
    float up = w.y - lit.x - lit.y * p.y;
    // A kerb, and what lies beyond it, is no part of it.
    if (up > uWayGive[i] + W_BLADES || up < -uWayGive[i]) continue;
    float edge = wArrow(p), woke = abs(lit.z);
    const vec2 S = vec2(0.40, 0.42);
    vec2 cell = vec2(floor(p.x / S.x + 0.5), floor(p.y / S.y));
    // It wakes stone by stone from its tail, and goes out the same way.
    float turn = clamp((cell.y + 0.5) * S.y / ${f(ARROW.long)} + 0.2 * (wayHash(cell + lit.w) - 0.5), 0.0, 1.0);
    if (lit.z > 0.0) turn = 1.0 - turn;
    float on = smoothstep(turn, turn + 0.5, woke * 1.5);
    float d = max(edge + 0.02, wBox(vec2(p.x - cell.x * S.x, p.y - (cell.y + 0.5) * S.y), S * 0.5 - 0.018, 0.05));
    float s = wSolid(d, px);
    joint = max(joint, wSolid(edge - 0.045, px) * (1.0 - s) * woke);
    spill = max(spill, (1.0 - smoothstep(-0.25, 0.45, edge)) * woke);
    if (s * on <= stone) continue;
    stone = s * on;
    // A beat of light runs along the way to the goal.
    level = 0.55 + 0.22 * wayHash(cell) + 0.40 * exp(-3.0 * fract((lit.w + p.y + uWayAt.w * 4.0) / 16.0));
    rim = 1.0 - clamp(-d / 0.14, 0.0, 1.0);
  }
  vec2 g = w.xz - uWayGoal.xz;
  float r = length(g), up = w.y - uWayGoal.y;
  if (uWayGoal.w > 0.0 && r < 1.9 && abs(up) < 0.13) {
    float breath = 0.60 + 0.16 * sin(uWayAt.w * 1.7593);
    if (uWayRing > 0.0) {
      float a = (atan(g.x, g.y) / 6.28318 + 0.5) * 14.0;
      float d = wBox(vec2((fract(a) - 0.5) * 6.28318 / 14.0 * uWayRing, r - uWayRing), vec2(0.224 * uWayRing - 0.025, 0.17), 0.05);
      float s = wSolid(d, px) * smoothstep(floor(a) / 14.0, floor(a) / 14.0 + 0.4, uWayGoal.w * 1.4);
      stone = max(stone, s);
      joint = max(joint, wSolid(abs(r - uWayRing) - 0.21, px) * (1.0 - s) * uWayGoal.w);
      if (s > 0.0) { level = breath + 0.14 * wayHash(vec2(floor(a), 7.0)); rim = 1.0 - clamp(-d / 0.14, 0.0, 1.0); }
    } else {
      // The rose lies a finger proud of the planks: what is that high is the rose.
      float s = step(0.008, up) * step(r, 1.44) * uWayGoal.w;
      stone = max(stone, s);
      if (s > 0.0) { level = breath * 0.4 + 0.85 * dot(col, vec3(0.3, 0.5, 0.2)); rim = 0.0; }
    }
    spill = max(spill, (1.0 - smoothstep(0.0, 0.7, abs(r - max(uWayRing, 0.7)))) * uWayGoal.w * 0.8);
  }
  if (spill + stone + joint <= 0.0) return col;
  float lawn = smoothstep(0.0, 0.10, col.g - col.r);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col += (col * vec3(0.9, 0.42, 0.05) + vec3(0.06, 0.03, 0.0)) * spill * 0.5;
  col = mix(col, col * mix(vec3(0.42, 0.30, 0.26), vec3(0.30, 0.20, 0.16), lawn), joint * mix(0.75, 0.95, lawn));
  // The stone's own paint stays readable in its light; a lawn has none to show.
  vec3 paint = mix(wOut(W_AMBER), wOut(W_HOT), clamp(level * 0.95 - rim * 0.4, 0.0, 1.0));
  paint *= mix(0.80 + 0.32 * smoothstep(0.1, 0.9, lum), 1.04, lawn);
  return mix(col, paint, stone * mix(clamp(0.62 + level * 0.5, 0.0, 0.96), 1.0, lawn));
}`;

/** Lays the grass down where an arrow lies in it (in a plant's vertex stage; `plant.xy` its root). */
export const WAY_GRASS = {
  pars: PARS,
  lie: /* glsl */ `vec2 wayO = plant.xy - uWayAt.xy;
if (dot(wayO, wayO) < uWayAt.z) {
  for (int i = 0; i < uWayN; i++) {
    vec2 p = wayIn(uWay[i], plant.xy);
    float in_ = (1.0 - smoothstep(${f(ARROW.half)}, ${f(ARROW.half + 0.4)}, abs(p.x))) * (1.0 - smoothstep(${f(ARROW.long / 2)}, ${f(ARROW.long / 2 + 0.4)}, abs(p.y - ${f(ARROW.long / 2)})));
    transformed.y *= 1.0 - 0.88 * in_ * abs(uWayLit[i].z);
  }
}`,
} as const;

/** Paints the sea: bow waves with no boat, foam on their front and amber light behind it, that run to the port. */
export const WAY_SEA = /* glsl */ `${PAINT}
vec3 wayPaint(vec3 col, vec2 w) {
  vec2 gx = dFdx(w), gy = dFdy(w);
  vec2 o = w - uWayAt.xy;
  if (dot(o, o) > uWayAt.z) return col;
  float t = uWayAt.w;
  float bob = (textureGrad(uWaves, w * 0.03 + fract(vec2(0.012, -0.009) * t), gx * 0.03, gy * 0.03).r - 0.5) * 1.5;
  float back = ${f(WAVE.light)}, x = 0.0, woke = 0.0, wide = 1.0;
  for (int i = 0; i < uWayN; i++) {
    // An arrow on land has metres there, always more than 1: none of it is a wave.
    if (uWayLit[i].w > 1.0) continue;
    float size = max(uWayLit[i].w, 0.01);
    vec2 p = wayIn(uWay[i], w) / size;
    p.x = abs(p.x + bob * 0.5);
    float b = p.y - p.x * ${f(WAVE.back)} + bob;
    if (b >= 0.0 && b < back && p.x < ${f(WAVE.half)}) { back = b; x = p.x; woke = abs(uWayLit[i].z); wide = size; }
  }
  if (woke <= 0.0) return col;
  float px = min((length(gx) + length(gy)) * 1.6 / wide, 3.0);
  float lace = textureGrad(uWaves, w * 0.11 - fract(vec2(0.05, 0.035) * t), gx * 0.11, gy * 0.11).a;
  float wing = 1.0 - smoothstep(${f(WAVE.half * 0.55)}, ${f(WAVE.half)}, x);
  float light = (1.0 - smoothstep(1.5, ${f(WAVE.light)}, back)) * wing;
  float foam = wSolid(back - (1.5 + 0.9 * lace) * wing, px) * step(0.02, wing) * min(1.0, back / max(px, 0.05));
  foam = max(foam, wing * smoothstep(0.52, 0.66, lace - back * 0.04) * step(back, 6.0) * 0.6);
  vec3 lit = mix(wOut(vec3(0.16, 0.66, 0.60)), wOut(W_AMBER), smoothstep(0.35, 0.8, light));
  col = mix(col, lit, smoothstep(0.0, 0.7, light) * woke * 0.92);
  return mix(col, wOut(W_CREAM), foam * woke);
}`;
