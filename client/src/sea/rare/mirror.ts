import { CircleGeometry, HalfFloatType, Matrix4, Mesh, PerspectiveCamera, Plane, ShaderMaterial, SRGBColorSpace, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Camera, type Object3D } from 'three';
import { smooth } from '../../world/climate';
import { WATER_Y } from '../../world/dressing';
import type { Stage } from '../../world/stage';

/** What the mirror shows is on this layer too. */
const LAYER = 2;
/** Its picture's share of the screen's pixels a side, and the radius of the still water (m). */
const SHARE = 0.6;
const WIDE = 780;

/** Puts all of `o` into the mirror, or takes it out. */
export function inMirror(o: Object3D, on = true): void {
  o.traverse((c) => (on ? c.layers.enable(LAYER) : c.layers.disable(LAYER)));
}

/** The sea as a mirror of what `inMirror` put in it, over the water. One number shows it. Its picture uses the programs the screen uses, so nothing compiles for it. */
export class Mirror {
  readonly mesh: Mesh<CircleGeometry, ShaderMaterial>;
  readonly k = { value: 0 };
  /** The boat: x, z, yaw, m/s; the ring where something broke the water: x, z, how wide, how clear; how much the water still moves. */
  readonly boat = { value: new Vector4() };
  readonly ring = { value: new Vector4() };
  readonly stir = { value: 1 };
  private readonly time = { value: 0 };
  private readonly matrix = { value: new Matrix4() };
  private readonly target: WebGLRenderTarget;
  private readonly eye = new PerspectiveCamera();
  private readonly size = new Vector2();

  constructor(private readonly stage: Stage, post: boolean, samples: number) {
    // With a post chain the world is drawn in linear light; without, as the canvas shows it.
    this.target = new WebGLRenderTarget(8, 8, post ? { type: HalfFloatType, samples } : { type: UnsignedByteType, samples, colorSpace: SRGBColorSpace, internalFormat: 'RGBA8' });
    if (!post) (this.target as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    this.eye.layers.set(LAYER);
    for (const l of [stage.sun, stage.hemi, stage.sky.mesh]) l.layers.enable(LAYER);
    this.mesh = new Mesh(new CircleGeometry(WIDE, 48).rotateX(-Math.PI / 2), new ShaderMaterial({
      name: 'mirror-sea', transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      defines: post ? {} : { SHOWN: '' },
      uniforms: { uSeen: { value: this.target.texture }, uMatrix: this.matrix, uK: this.k, uTime: this.time, uBoat: this.boat, uRing: this.ring, uStir: this.stir },
      vertexShader: 'uniform mat4 uMatrix; varying vec4 vAt; varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = uMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uSeen; uniform float uK, uTime, uStir; uniform vec4 uBoat, uRing;
        varying vec4 vAt; varying vec3 vW;
        void main() {
          vec2 p = vW.xz;
          vec2 g = 0.0018 * uStir * vec2(sin(p.x * 0.11 + p.y * 0.05 + uTime * 0.35), cos(p.y * 0.09 - p.x * 0.03 + uTime * 0.27));
          vec2 d = p - uBoat.xy, dir = vec2(sin(uBoat.z), cos(uBoat.z));
          float go = clamp(uBoat.w / 7.0, 0.0, 1.0);
          float a = -dot(d, dir) + 2.4, s = dot(d, vec2(dir.y, -dir.x));
          float arm = abs(s) - a * 0.36 - 0.5;
          float wake = a > 0.0 ? go * (exp(-arm * arm * 9.0) * exp(-a / 15.0) + 0.5 * exp(-(arm + 1.3) * (arm + 1.3) * 12.0) * exp(-a / 12.0)) : 0.0;
          g += vec2(dir.y, -dir.x) * sign(s) * wake * 0.02;
          if (uRing.w > 0.0) {
            vec2 from = p - uRing.xy;
            float r = length(from);
            for (int i = 0; i < 3; i++) { float q = r - uRing.z + float(i) * 2.1; float k = exp(-q * q * 2.0) * (1.0 - 0.28 * float(i)) * uRing.w * step(0.5, r); wake += k * 0.6; g += from / max(r, 0.5) * k * 0.014; }
          }
          vec4 at = vAt;
          at.xy += g * at.w;
          vec3 seen = texture2DProj(uSeen, at).rgb;
          #ifdef SHOWN
            seen = sRGBTransferEOTF(vec4(seen, 1.0)).rgb;
          #endif
          float up = normalize(cameraPosition - vW).y;
          vec3 c = mix(seen, vec3(0.008, 0.022, 0.075), 0.42 * smoothstep(0.1, 0.75, up));
          c += vec3(0.16, 0.34, 0.60) * wake * 0.3;
          gl_FragColor = vec4(c, uK);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'mirror-sea';
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
  }

  /** Lays it round (x, z), `k` of it there. */
  lay(x: number, z: number, k: number, time: number): void {
    this.mesh.position.set(x, WATER_Y, z);
    this.mesh.visible = k > 0;
    this.k.value = smooth(k);
    this.time.value = time;
  }

  /** Draws what it shows for the stage's camera; `dot`: the pixel ratio its points are drawn at. */
  draw(dot: (ratio: number) => void): void {
    const { renderer, scene, camera, sky } = this.stage;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(SHARE).round();
    if (this.size.x !== this.target.width || this.size.y !== this.target.height) this.target.setSize(this.size.x, this.size.y);
    camera.updateMatrixWorld();
    look(this.eye, camera);
    this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.eye.projectionMatrix).multiply(this.eye.matrixWorldInverse);
    clip(this.eye);
    sky.update(this.eye);
    const ratio = renderer.getPixelRatio();
    const shadows = renderer.shadowMap.autoUpdate;
    const before = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    dot(ratio * SHARE * 1.35);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.eye);
    renderer.setRenderTarget(before);
    dot(ratio);
    renderer.shadowMap.autoUpdate = shadows;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}

const [at, to, up, plane, normal, cut, q] = [new Vector3(), new Vector3(), new Vector3(), new Plane(), new Vector3(), new Vector4(), new Vector4()];
const turn = new Matrix4();

/** Puts `eye` where `camera` is under the water. */
function look(eye: PerspectiveCamera, camera: PerspectiveCamera & Camera): void {
  at.setFromMatrixPosition(camera.matrixWorld);
  turn.extractRotation(camera.matrixWorld);
  to.set(0, 0, -1).applyMatrix4(turn).add(at);
  up.set(0, 1, 0).applyMatrix4(turn);
  eye.position.set(at.x, 2 * WATER_Y - at.y, at.z);
  eye.up.set(up.x, -up.y, up.z).negate();
  eye.lookAt(to.x, 2 * WATER_Y - to.y, to.z);
  eye.far = camera.far;
  eye.updateMatrixWorld();
  eye.projectionMatrix.copy(camera.projectionMatrix);
}

/** Has `eye` see only what is over the water (Lengyel's oblique near plane, as three's Reflector). */
function clip(eye: PerspectiveCamera): void {
  plane.setFromNormalAndCoplanarPoint(normal.set(0, 1, 0), to.set(0, WATER_Y, 0)).applyMatrix4(eye.matrixWorldInverse);
  cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = eye.projectionMatrix.elements;
  q.set((Math.sign(cut.x) + e[8]!) / e[0]!, (Math.sign(cut.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
  cut.multiplyScalar(2 / cut.dot(q));
  e[2] = cut.x;
  e[6] = cut.y;
  e[10] = cut.z + 1;
  e[14] = cut.w;
}
