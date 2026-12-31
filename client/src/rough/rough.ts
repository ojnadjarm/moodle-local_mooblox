import { scene } from './scene';
import { sheet } from './sheet';

async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root')!;
  const assets = new URL('assets/', location.href).href;
  const q = new URLSearchParams(location.search);
  if (q.has('sheet')) return sheet(root, assets);
  return scene(root, assets, q.get('pic') ?? 'kids');
}
boot().catch((e: unknown) => console.error('rough failed', e));
