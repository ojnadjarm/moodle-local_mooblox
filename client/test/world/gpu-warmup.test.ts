import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene, type WebGLRenderer } from 'three';
import { GpuWarmup } from '../../src/world/gpu-warmup';
import type { FrameBudget } from '../../src/perf/frame-budget';

const budget = { run: (f: () => boolean) => void (() => { while (!f()); })() } as unknown as FrameBudget;

function warmup() {
  const render = vi.fn();
  const renderer = { render, getRenderTarget: () => null, setRenderTarget: () => undefined } as unknown as WebGLRenderer;
  return { w: new GpuWarmup(renderer), render };
}

describe('GpuWarmup', () => {
  it('uploads a queued mesh that is in the scene', () => {
    const { w, render } = warmup();
    const scene = new Scene();
    const district = new Group();
    const detail = new Group();
    detail.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    district.add(detail);
    scene.add(district);
    w.add(district);
    w.step(budget);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('skips a queued mesh whose district was unloaded meanwhile (its group still has a parent, off the scene)', () => {
    const { w, render } = warmup();
    const scene = new Scene();
    const district = new Group();
    const detail = new Group();
    detail.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    district.add(detail);
    scene.add(district);
    w.add(district);
    detail.removeFromParent();
    w.step(budget);
    expect(render).not.toHaveBeenCalled();
  });
});
