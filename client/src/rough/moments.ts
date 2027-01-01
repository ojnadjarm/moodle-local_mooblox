import { BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, Mesh, MeshLambertMaterial, PerspectiveCamera, type Material, Vector3 } from 'three';
import type { SeaRig } from '../boot/sea-rig';
import { SKY_UNIFORMS } from '../world/sky';
import { WAKE } from '../world/island-wake';
import { mirror } from './mirror';
import { reader } from './reader';
import { star } from './star';
import { still } from './still';
import { tide } from './tide';

/** Rough pictures of the rare big moments (T3346): `?moment=reader|mirror|still|tide|star` on the course page, `&cam=` and `&free` move the eye. */
export type Live = SeaRig['sea'] & { readonly view: SeaRig['view']; readonly player: SeaRig['player'] };

/** A point in an island's frame: metres towards its port, metres aside, height. */
export type At = readonly [number, number, number];
export interface Shot {
  readonly island: number;
  readonly eye: At;
  readonly look: At;
  readonly fov: number;
  /** Runs before every picture, after the game's own sky. */
  readonly each?: (t: number) => void;
}
export const MOMENTS: Readonly<Record<string, (m: Live) => Shot>> = { reader, mirror, still, tide, star };

export function play(m: Live, name: string, q: URLSearchParams): void {
  const shot = MOMENTS[name]!(m);
  const [a, b, c, d, e, f, fov] = q.get('cam')?.split(',').map(Number) ?? [...shot.eye, ...shot.look, shot.fov];
  const at = place(m, shot.island);
  const [eye, look] = [at(a!, b!, c!), at(d!, e!, f!)];
  const st = m.stage;
  const go = st.render.bind(st);
  const cam: PerspectiveCamera = st.camera;
  // `&bare`: the same view without the moment, to count what it costs.
  const bare = q.has('bare');
  if (bare) st.scene.getObjectByName('moment')!.visible = false;
  st.render = () => {
    if (!q.has('free')) {
      cam.fov = fov!;
      cam.position.copy(eye);
      cam.lookAt(look);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    }
    // Every island in its colours, as once its activities are done.
    for (let i = 2; i < WAKE.value.length; i += 4) WAKE.value[i] = -Math.abs(WAKE.value[i]!);
    if (!bare) shot.each?.(performance.now() / 1000);
    go();
  };
}

/** The frame of island `i`: +u towards its port. */
export function place(m: Live, i: number): (u: number, v: number, y?: number) => Vector3 {
  const [o, h] = [m.islands[i]!, m.ports[i]!];
  const d = Math.hypot(h.x - o.x, h.z - o.z);
  const [x, z] = [(h.x - o.x) / d, (h.z - o.z) / d];
  return (u, v, y = 0) => new Vector3(o.x + x * u + z * v, y, o.z + z * u - x * v);
}

const c = new Color();
/** Overpaints the sky (sRGB) and the two lights. */
export function sky(m: Live, look: Partial<Record<keyof typeof SKY_UNIFORMS, number>>, sun: readonly [number, number], hemi: readonly [number, number, number], from?: Vector3): () => void {
  const set = Object.entries(look).map(([k, hex]) => [SKY_UNIFORMS[k as keyof typeof SKY_UNIFORMS].value, c.set(hex!).getRGB({ r: 0, g: 0, b: 0 }, 'srgb')] as const);
  const st = m.stage;
  return () => {
    for (const [v, k] of set) Object.assign(v, { x: k.r, y: k.g, z: k.b });
    if (from) Object.assign(SKY_UNIFORMS.skySun.value, { x: from.x, y: from.y, z: from.z });
    st.sun.color.set(sun[0]);
    st.sun.intensity = sun[1];
    st.hemi.color.set(hemi[0]);
    st.hemi.groundColor.set(hemi[1]);
    st.hemi.intensity = hemi[2];
  };
}

/** How far the haze lets one see: clear to `near` m, gone at `far` m. */
export const haze = (m: Live, near: number, far: number): void => void Object.assign(m.stage.scene.fog!, { near, far });

/** Flat-shaded paint by vertex colour. */
export const paint = (o: { glow?: number } = {}): MeshLambertMaterial => new MeshLambertMaterial({ vertexColors: true, flatShading: true, ...(o.glow ? { emissive: new Color(o.glow) } : {}) });
export function put(g: BufferGeometry, mat: Material, at: Vector3, yaw = 0, size = 1): Mesh {
  const mesh = new Mesh(g, mat);
  mesh.position.copy(at);
  mesh.rotation.y = yaw;
  mesh.scale.setScalar(size);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
export const group = (m: Live, ...o: Mesh[]): Group => {
  const g = new Group();
  g.name = 'moment';
  if (o.length) g.add(...o);
  m.stage.add(g);
  return g;
};
/** A flat round patch on the ground. */
export const patch = (r: number, n = 24): BufferGeometry => new CircleGeometry(r, n).rotateX(-Math.PI / 2);
export const attr = (a: readonly number[], n: number): BufferAttribute => new BufferAttribute(new Float32Array(a), n);
/** Pixels a metre covers at 1 m. */
export const px = (m: Live): number => (m.stage.camera.projectionMatrix.elements[5]! * m.stage.renderer.domElement.height) / 2;
