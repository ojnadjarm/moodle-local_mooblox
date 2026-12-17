import type { Material, Object3D, Texture, WebGLRenderer } from 'three';

type Disposable = { dispose(): void };

/**
 * Disposes every geometry, material (shadow depth materials included) and texture under `root`. Besides freeing the GPU this
 * drops the dispose listeners a renderer leaves on them, which would otherwise keep a left renderer alive through resources
 * that outlive the place (shared materials, the page's models, three's own lookup textures in `renderer`'s material uniforms).
 * A disposed resource is uploaded again if used again.
 */
export function releaseGpu(root: Object3D, renderer: WebGLRenderer): number {
  const seen = new Set<Disposable>();
  const fromUniforms = (uniforms: Record<string, { value: unknown } | undefined> | undefined): void => {
    if (uniforms) for (const u of Object.values(uniforms)) if ((u?.value as Texture | null)?.isTexture) seen.add(u!.value as Texture);
  };
  const texturesOf = (m: Material): void => {
    for (const v of Object.values(m)) if ((v as Texture | null)?.isTexture) seen.add(v as Texture);
    fromUniforms((m as { uniforms?: Record<string, { value: unknown }> }).uniforms);
    fromUniforms((renderer.properties.get(m) as { uniforms?: Record<string, { value: unknown }> }).uniforms);
  };
  root.traverse((o) => {
    const mesh = o as Object3D & { geometry?: Disposable; material?: Material | Material[]; skeleton?: Disposable };
    if (mesh.geometry) seen.add(mesh.geometry);
    for (const m of [mesh.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) {
      if (!m) continue;
      seen.add(m);
      texturesOf(m);
    }
    if (mesh.skeleton) seen.add(mesh.skeleton);
  });
  const background = (root as { background?: Texture | null }).background;
  if (background?.isTexture) seen.add(background);
  for (const d of seen) d.dispose();
  return seen.size;
}
