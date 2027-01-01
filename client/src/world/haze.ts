import { ShaderChunk, ShaderLib, UniformsLib, type Fog } from 'three';
import { SKY_GLSL, SKY_UNIFORMS } from './sky';

/**
 * The haze centre (world x, z) every fogged program reads. A plain object, not a Vector3: three clones its own math types
 * when it copies uniforms, but shares anything else by reference, so one write here reaches every material.
 */
const CENTRE = { x: 0, y: 0, z: 0 };
/** What the haze never touches: centre (x, y = world x, z), radius z (0: none) with a soft edge, and only above height w. */
const KEEP = { x: 0, y: 0, z: 0, w: 0 };
/** Up to three islands in or just past the haze (x, z, reach, how pale): what stands on them hazes to a shadow of the sky, not to the sky. */
const ISLES = new Float32Array(12);
/** The shadow an island is in the haze: a cool blue as bright as the sky behind it (linear), its own colours' share near and far, how pale it is far off and while its section is closed, where it is gone (m). */
const SHADE = { tint: [0.045, 0.12, 0.38], own: [0.16, 0.06], far: 0.4, shut: 0.45, deep: 400, gone: [310, 390] } as const;
const f = (n: number): string => n.toFixed(3);
const ISLE_GLSL = `
\tif ( vIsle.x > 0.0 && fogFactor > 0.0 ) {
\t\tfloat hazeD = length( vHazeWorld.xz - hazeCentre.xz );
\t\tfloat deep = smoothstep( fogFar, ${f(SHADE.deep)}, hazeD );
\t\tfloat lit = dot( gl_FragColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
\t\tvec3 shade = dot( hazeSky, vec3( 0.3, 0.59, 0.11 ) ) * vec3( ${SHADE.tint.map(f).join(', ')} ) * ( 0.62 + 0.95 * lit ) + vec3( 0.008, 0.015, 0.04 );
\t\tshade = mix( shade, hazeSky, max( ${f(SHADE.far)} * deep, ${f(SHADE.shut)} * vIsle.y ) );
\t\tvec3 isle = mix( linearToOutputTexel( vec4( shade, 1.0 ) ).rgb, gl_FragColor.rgb, mix( ${f(SHADE.own[0])}, ${f(SHADE.own[1])}, deep ) );
\t\tisle = mix( isle, linearToOutputTexel( vec4( hazeSky, 1.0 ) ).rgb, smoothstep( ${f(SHADE.gone[0])}, ${f(SHADE.gone[1])}, hazeD ) );
\t\tgl_FragColor.rgb = mix( gl_FragColor.rgb, isle, fogFactor * vIsle.x );
\t\tfogFactor *= 1.0 - vIsle.x;
\t}
`;
let installed = false;

/**
 * Turns three's camera-depth fog into a world-space haze bubble: fog grows with the horizontal distance from one moving
 * centre (per pixel, so huge triangles like the water stay right), `fog.near` and `fog.far` are distances from it. The haze
 * colour is the sky's background along the view ray (`skyColour`), so far things melt into the sky or the far sea behind
 * them instead of a flat wall. Call before the first material compiles; idempotent.
 */
export function installHaze(): void {
  if (installed) return;
  installed = true;
  const shared = { hazeCentre: { value: CENTRE }, hazeKeep: { value: KEEP }, hazeIsles: { value: ISLES }, ...SKY_UNIFORMS };
  Object.assign(UniformsLib.fog, shared);
  for (const shader of Object.values(ShaderLib)) {
    if ('fogNear' in shader.uniforms) Object.assign(shader.uniforms, shared);
  }
  // Haze colour per vertex (small triangles, cheap on weak GPUs); `HAZE_PER_PIXEL` (the water: huge triangles) per pixel.
  ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
\tvarying float vFogDepth;
\tvarying vec3 vHazeWorld;
\t#ifndef HAZE_PER_PIXEL
\tvarying vec3 vHazeSky;
\tvarying vec2 vIsle;
\tuniform vec3 hazeCentre;
\t#ifdef ISLE_SHAPE
\tuniform float uShut;
\t#endif
\tuniform vec4 hazeIsles[ 3 ];
\tuniform float fogNear;
${SKY_GLSL}
\t#endif
#endif
`;
  // World position from view space: the view matrix is rigid, so its inverse rotation is the transpose.
  ShaderChunk.fog_vertex = `#ifdef USE_FOG
\tvFogDepth = - mvPosition.z;
\tvHazeWorld = cameraPosition + mvPosition.xyz * mat3( viewMatrix );
\t#ifndef HAZE_PER_PIXEL
\tvHazeSky = length( vHazeWorld.xz - hazeCentre.xz ) > fogNear - 30.0 ? pow( skyColour( normalize( vHazeWorld - cameraPosition ) ), vec3( 2.2 ) ) : vec3( 0.0 );
\t#ifdef ISLE_SHAPE
\tvIsle = vec2( 1.0, uShut );
\t#else
\tvIsle = vec2( 0.0 );
\tfor ( int i = 0; i < 3; i ++ ) {
\t\tfloat on = 1.0 - smoothstep( hazeIsles[ i ].z, hazeIsles[ i ].z + 10.0, length( vHazeWorld.xz - hazeIsles[ i ].xy ) );
\t\tif ( hazeIsles[ i ].z > 0.0 && on > vIsle.x ) vIsle = vec2( on, hazeIsles[ i ].w );
\t}
\t#endif
\t#endif
#endif
`;
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
\tuniform vec3 fogColor;
\tuniform vec3 hazeCentre;
\tuniform vec4 hazeKeep;
\tvarying float vFogDepth;
\tvarying vec3 vHazeWorld;
\t#define vHazeXZ vHazeWorld.xz
\tuniform float fogNear;
\tuniform float fogFar;
\tuniform float fogDensity;
\t#ifdef HAZE_PER_PIXEL
${SKY_GLSL}
\t#else
\tvarying vec3 vHazeSky;
\tvarying vec2 vIsle;
\t#endif
#endif
`;
  // The sky colour is sRGB: to linear, then into whatever space the fragment already wrote (screen sRGB or a linear target).
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
\tfloat fogFactor = smoothstep( fogNear, fogFar, length( vHazeWorld.xz - hazeCentre.xz ) );
\tif ( hazeKeep.z > 0.0 && vHazeWorld.y > hazeKeep.w ) fogFactor *= smoothstep( hazeKeep.z, hazeKeep.z + 8.0, length( vHazeWorld.xz - hazeKeep.xy ) );
\tif ( fogFactor > 0.0 ) {
\t\t#ifdef HAZE_PER_PIXEL
\t\tvec3 hazeSky = pow( skyColour( normalize( vHazeWorld - cameraPosition ) ), vec3( 2.2 ) );
\t\t#else
\t\tvec3 hazeSky = vHazeSky;
${ISLE_GLSL}\t\t#endif
\t\tgl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( vec4( hazeSky, 1.0 ) ).rgb, fogFactor );
\t}
#endif
`;
}

/** Keeps the circle at (x, z) of radius r clear of the haze above height y (the hub island from anywhere at sea); r 0 lets it go. */
export function keepClear(x: number, z: number, r: number, y: number): void {
  Object.assign(KEEP, { x, y: z, z: r, w: y });
}

/** An island that stands in the haze as a shadow: its middle, its reach and how pale it is (1: its section is closed). */
export interface ShadedIsle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly pale: number;
}

/** The islands (at most three) that stand in the haze as shadows; the rest of the sea hazes to the sky. */
export function shadeIsles(isles: readonly ShadedIsle[]): void {
  ISLES.fill(0);
  isles.slice(0, 3).forEach(({ x, z, r, pale }, i) => ISLES.set([x, z, r, pale], i * 4));
}

/** Clear and fully hazed distances past the bubble's edge, metres. */
export interface HazeBand {
  readonly near: number;
  readonly far: number;
}

/** Seconds for the bubble to cover most of the way to a new target (time constant). */
const GLIDE = 0.45;

/** The bubble: centre and radius ease towards their target, so islands come out of the mist instead of popping. */
export class Haze {
  x = 0;
  z = 0;
  radius = 0;
  private tx = 0;
  private tz = 0;
  private tr = 0;

  constructor(
    private readonly fog: Fog,
    public band: HazeBand,
  ) {}

  /** Where the bubble heads; `snap` jumps there (first frame, teleports). */
  target(x: number, z: number, radius: number, snap = false): void {
    this.tx = x;
    this.tz = z;
    this.tr = radius;
    if (snap) {
      this.x = x;
      this.z = z;
      this.radius = radius;
    }
  }

  /** Eases one frame and writes the shared centre and the fog distances; returns true while still moving. */
  update(dt: number): boolean {
    const k = 1 - Math.exp(-dt / GLIDE);
    const dx = this.tx - this.x;
    const dz = this.tz - this.z;
    const dr = this.tr - this.radius;
    const moving = dx * dx + dz * dz + dr * dr > 0.0004;
    if (moving) {
      this.x += dx * k;
      this.z += dz * k;
      this.radius += dr * k;
    }
    CENTRE.x = this.x;
    CENTRE.z = this.z;
    this.fog.near = this.radius + this.band.near;
    this.fog.far = this.radius + this.band.far;
    return moving;
  }

  /** Fog factor (0 clear, 1 hazed) at the nearest rim point of the circle at (x, z) of radius r, as the shader computes it. */
  fogAt(x: number, z: number, r: number): number {
    const near = this.radius + this.band.near;
    const far = this.radius + this.band.far;
    const d = Math.hypot(x - this.x, z - this.z) - r;
    const k = Math.min(1, Math.max(0, (d - near) / (far - near)));
    return k * k * (3 - 2 * k);
  }

  /** Edge distance of a circle from the bubble's centre past which it is fully hazed. */
  get hidden(): number {
    return this.radius + this.band.far;
  }
}
