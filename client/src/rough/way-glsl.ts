/** Rough (T3317): the way painted by the ground's and the sea's own shaders, from one small map of the route. `a` waking stones, `b` the inlaid line. */
export type WayKind = 'a' | 'b';

/** Uniforms: the map (metres aside of the route, metres left to the goal, the way's height, 1 where it was there before), its place, its run, its goal. */
export const WAY_PARS = /* glsl */ `
uniform highp sampler2D uWayMap;
uniform vec4 uWayAt;    // centre x, z, 1 / size, strength
uniform vec4 uWayRun;   // metres left at the map's zero, at the kid, reach, seconds
uniform vec4 uWayGoal;  // x, y, z, ring 0..1
uniform vec2 uWayIn;    // fresh parts 0..1, how far it has woken (m)
const vec3 W_AMBER = vec3(1.0, 0.445, 0.018), W_HOT = vec3(1.0, 0.84, 0.42), W_CREAM = vec3(1.0, 0.92, 0.79), W_INK = vec3(0.030, 0.034, 0.075);
vec3 wOut(vec3 c) { return linearToOutputTexel(vec4(c, 1.0)).rgb; }
float wayHash(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 437.5); }
float wSolid(float d, float px) { return clamp(0.5 - d / max(px, 1e-4), 0.0, 1.0); }
float wBox(vec2 f, vec2 h, float r) { vec2 q = abs(f) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/** A beat of light that runs to the goal every 'every' m: sharp in front, a tail behind. */
float wBeat(float left, float every, float pace) { return exp(-4.5 * fract((left + uWayRun.w * pace) / every)); }
/** How much of the way shows at 'left' m to go: from just before the kid's feet, as far as it has woken, out at its reach. */
float wShow(float left, float gap, float soft) {
  float ahead = uWayRun.y - left;
  return smoothstep(gap, gap + soft, ahead) * (1.0 - smoothstep(uWayIn.y - soft, uWayIn.y, ahead)) * (1.0 - smoothstep(uWayRun.z * 0.7, uWayRun.z, ahead));
}
/** An arrowhead with a notched tail, tip at y = 0, its wings at y = len. */
float wArrow(vec2 p, float half_, float len, float notch) {
  p.x = abs(p.x);
  vec2 n1 = normalize(vec2(len, -half_));
  float d = dot(p, n1);
  vec2 n2 = normalize(vec2(notch, half_));
  return max(d, dot(p - vec2(half_, len), vec2(-n2.x, n2.y)));
}
`;

const LAND_A = /* glsl */ `
vec3 wayPaint(vec3 col, vec3 w) {
  if (uWayAt.w <= 0.0) return col;
  vec4 m = texture2D(uWayMap, (w.xz - uWayAt.xy) * uWayAt.z + 0.5);
  vec2 px = min(fwidth(m.xy) * 1.2, vec2(0.6));
  float pw = length(fwidth(w.xz)) * 0.8;
  float left = m.y + uWayRun.x;
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  float near = uWayAt.w * mix(uWayIn.x, 1.0, m.w);
  float stone = 0.0, joint = 0.0, glow = 0.0, level = 0.0;
  // Stones laid along the way; the ones that wake are cut to a long arrow, so it reads from behind the kid too.
  const float EVERY = 3.6, LONG = 2.2, HALF_ = 1.4, NOTCH = 1.1;
  const vec2 S = vec2(0.42, 0.40);
  float y = mod(left, EVERY) - 0.9;
  float tip = left - y;
  float ix = floor(m.x / S.x + 0.5), ir = floor(y / S.y);
  float at = tip + (ir + 0.5) * S.y;
  float level_ = step(abs(w.y - m.z), 0.24) * wShow(at, -2.3, 1.2) * step(1.9, tip);
  float edge = wArrow(vec2(m.x, y), HALF_, LONG, NOTCH);
  float pa = max(px.x, px.y);
  if (abs(m.x) < 1.6 && level_ > 0.0) {
    float d = max(edge + 0.02, wBox(vec2(m.x - ix * S.x, y - (ir + 0.5) * S.y), S * 0.5 - 0.018, 0.05));
    stone = wSolid(d, pa) * level_;
    joint = wSolid(edge - 0.035, pa) * (1.0 - wSolid(d, pa)) * level_;
    level = 0.72 + 0.20 * wayHash(vec2(ix, ir)) + 0.62 * wBeat(at, 11.4, 5.0);
    glow = 1.0 - clamp(-d / 0.14, 0.0, 1.0);
  }
  // Light the woken stones throw on what is round them.
  float spill = (1.0 - smoothstep(-0.25, 0.5, edge)) * wShow(tip + 1.0, -2.3, 1.2) * step(1.9, tip) * step(abs(w.y - m.z), 0.5) * step(abs(m.x), 2.2);
  // The goal: a ring of the same stones.
  if (uWayGoal.w > 0.0) {
    vec2 g = w.xz - uWayGoal.xz;
    float rr = length(g), a = atan(g.x, g.y) / 6.28318 * 16.0;
    float ia = floor(a);
    float d = wBox(vec2((a - ia - 0.5) * 6.28318 / 16.0 * 1.12, rr - 1.12), vec2(0.196, 0.18), 0.06);
    float in_ = step(abs(w.y - uWayGoal.y), 0.8) * uWayGoal.w * step(rr, 1.5);
    float s2 = wSolid(d, pw) * in_;
    stone = max(stone, s2);
    joint = max(joint, (1.0 - wSolid(d, pw)) * in_ * step(abs(rr - 1.12), 0.21));
    if (s2 > 0.0) { level = 0.6 + 0.3 * sin(uWayRun.w * 2.0) * 0.5 + 0.12 * wayHash(vec2(ia, 7.0)); glow = 1.0 - clamp(-d / 0.16, 0.0, 1.0); }
    spill = max(spill, in_ * 0.0 + step(abs(w.y - uWayGoal.y), 0.8) * uWayGoal.w * (1.0 - smoothstep(0.9, 2.0, rr)) * 0.8);
  }
  col += (col * vec3(0.9, 0.42, 0.05) + vec3(0.06, 0.03, 0.0)) * spill * near * 0.55;
  col = mix(col, col * vec3(0.42, 0.30, 0.26), joint * near * 0.75);
  // The stone's own paint stays readable in its light.
  vec3 lit = mix(wOut(W_AMBER), wOut(W_HOT), clamp(level * 0.95 - glow * 0.4, 0.0, 1.0));
  lit *= 0.80 + 0.32 * smoothstep(0.1, 0.9, lum);
  return mix(col, lit, stone * near * clamp(0.62 + level * 0.5, 0.0, 0.96));
}`;

const LAND_B = /* glsl */ `
vec3 wayPaint(vec3 col, vec3 w) {
  if (uWayAt.w <= 0.0) return col;
  vec4 m = texture2D(uWayMap, (w.xz - uWayAt.xy) * uWayAt.z + 0.5);
  float pw = length(fwidth(w.xz)) * 0.7;
  float left = m.y + uWayRun.x;
  float near = uWayAt.w * mix(uWayIn.x, 1.0, m.w);
  float d = 9.0, show = 0.0, beat = 0.0;
  const float EVERY = 3.4;
  if (abs(m.x) < 1.5 && abs(w.y - m.z) < 0.24) {
    // Two lines that open from the kid's feet and keep to either side, an arrowhead set between them every few steps.
    float ahead = uWayRun.y - left;
    d = abs(abs(m.x) - mix(0.40, 0.92, smoothstep(0.3, 2.0, ahead))) - 0.075;
    d = min(d, wArrow(vec2(m.x, mod(left, EVERY) - 1.0), 0.48, 1.15, 0.38));
    d = max(d, 0.95 - left);
    show = wShow(left, 0.5, 0.5);
    beat = wBeat(left, 13.6, 6.5);
  }
  if (uWayGoal.w > 0.0 && abs(w.y - uWayGoal.y) < 0.8) {
    // The goal: a toothed ring that turns like a clock's wheel, and a star in its middle.
    vec2 g = w.xz - uWayGoal.xz;
    float rr = length(g);
    if (rr < 1.9) {
      float a = atan(g.x, g.y) + uWayRun.w * 0.25;
      float tooth = smoothstep(-0.25, 0.25, cos(a * 12.0));
      float ring = max(rr - 1.22 - 0.17 * tooth, 0.86 - rr);
      float b = atan(g.x, g.y) - uWayRun.w * 0.12;
      float star = rr - 0.30 - 0.32 * pow(abs(cos(b * 2.0)), 6.0);
      float r2 = min(ring, star);
      if (r2 < d) { d = r2; show = uWayGoal.w; beat = 0.35 + 0.25 * sin(uWayRun.w * 2.0); }
    }
  }
  show *= near;
  // Enamel in a cream rim with a dark seat, as the pin is drawn; the enamel is rounded, so it takes the light on one side.
  float seat = (1.0 - smoothstep(0.0, 0.13, d)) * show;
  float rim = wSolid(d, pw) * show;
  float core = wSolid(d + 0.032, pw) * show;
  col = mix(col, col * vec3(0.30, 0.27, 0.34), seat * 0.75);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, wOut(W_CREAM) * 0.97, rim);
  float side = clamp(d * -14.0 - 1.0, -1.0, 1.0) * -0.8;
  vec3 lit = wOut(mix(W_AMBER * (1.0 - 0.16 * side), W_HOT, clamp(beat * 0.95, 0.0, 1.0)));
  return mix(col, lit, core);
}`;

const SEA_PARS = /* glsl */ `
float wLace(vec2 p) { return texture2D(uWaves, p * 0.11 - vec2(0.05, 0.035) * uWayRun.w).a; }
float wBob(vec2 p) { return texture2D(uWaves, p * 0.03 + vec2(0.012, -0.009) * uWayRun.w).r - 0.5; }`;

const SEA_A = /* glsl */ `${SEA_PARS}
vec3 wayPaint(vec3 col, vec3 w) {
  if (uWayAt.w <= 0.0) return col;
  vec4 m = texture2D(uWayMap, (w.xz - uWayAt.xy) * uWayAt.z + 0.5);
  float px = min(length(fwidth(m.xy)), 3.0);
  float left = m.y + uWayRun.x;
  if (m.z > -50.0 || abs(m.x) > 7.0) return col;
  float near = uWayAt.w * mix(uWayIn.x, 1.0, m.w) * wShow(left, 5.5, 5.0) * step(0.0, left);
  if (near <= 0.0) return col;
  float lace = wLace(w.xz);
  // Bow waves with no boat: arrows of water that run to the port, foam on their front and light behind it.
  const float EVERY = 17.0, HALF_ = 5.4;
  float bob = wBob(w.xz) * 1.5;
  float x = abs(m.x + bob * 0.5);
  float back = mod(left - x * 2.4 + bob + uWayRun.w * 4.5, EVERY);
  float wing = 1.0 - smoothstep(HALF_ * 0.55, HALF_, x);
  float light = (1.0 - smoothstep(1.5, 9.0, back)) * wing;
  float foam = wSolid(back - (1.5 + 0.9 * lace) * wing, px) * step(0.02, wing) * min(1.0, back / max(px, 0.05));
  foam = max(foam, wing * smoothstep(0.52, 0.66, lace - back * 0.04) * step(back, 6.0) * 0.6);
  vec3 lit = mix(wOut(vec3(0.16, 0.66, 0.60)), wOut(W_AMBER), smoothstep(0.35, 0.8, light));
  col = mix(col, lit, smoothstep(0.0, 0.7, light) * near * 0.92);
  return mix(col, wOut(W_CREAM), foam * near);
}`;

const SEA_B = /* glsl */ `${SEA_PARS}
vec3 wayPaint(vec3 col, vec3 w) {
  if (uWayAt.w <= 0.0) return col;
  vec4 m = texture2D(uWayMap, (w.xz - uWayAt.xy) * uWayAt.z + 0.5);
  float px = min(length(fwidth(w.xz)) * 0.7, 3.0);
  float left = m.y + uWayRun.x;
  if (m.z > -50.0 || abs(m.x) > 5.5) return col;
  float near = uWayAt.w * mix(uWayIn.x, 1.0, m.w) * wShow(left, 4.5, 2.0) * step(0.0, left);
  if (near <= 0.0) return col;
  // The same line afloat, three times as wide: it sways with the water, and foam gathers along it.
  float x = m.x + wBob(w.xz) * 0.5;
  const float EVERY = 19.5;
  float ahead = uWayRun.y - left;
  float d = abs(abs(x) - mix(1.7, 3.3, smoothstep(4.0, 14.0, ahead))) - 0.25;
  d = min(d, wArrow(vec2(x, mod(left, EVERY) - 4.0), 1.9, 7.0, 2.4));
  float beat = wBeat(left, 39.0, 17.0);
  float wash = (1.0 - smoothstep(0.0, 0.8, d)) * smoothstep(0.46, 0.60, wLace(w.xz) + 0.1 * (1.0 - smoothstep(0.0, 1.0, d)));
  col = mix(col, col * vec3(0.55, 0.62, 0.72), (1.0 - smoothstep(0.0, 0.8, d)) * near * 0.7);
  col = mix(col, wOut(W_CREAM), max(wash * 0.5, wSolid(d, px)) * near);
  return mix(col, wOut(mix(W_AMBER, W_HOT, clamp(beat, 0.0, 1.0))), wSolid(d + 0.15, px) * near);
}`;

export const wayGlsl = (kind: WayKind, sea: boolean): string => WAY_PARS + (sea ? (kind === 'a' ? SEA_A : SEA_B) : kind === 'a' ? LAND_A : LAND_B);
