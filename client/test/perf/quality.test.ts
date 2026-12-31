import { describe, expect, it } from 'vitest';
import { pickTier, pixelRatio } from '../../src/perf/quality';

describe('quality tiers', () => {
  const laptop = { query: null, memoryGb: 8, cores: 8, coarse: false, gpu: 'ANGLE (Intel, Vulkan 1.4 (Intel(R) Iris(R) Xe Graphics (ADL GT2)))' };

  it('starts laptops medium, phones, tablets, Chromebooks and small devices low', () => {
    expect(pickTier(laptop)).toBe('medium');
    expect(pickTier({ ...laptop, gpu: '' })).toBe('medium');
    expect(pickTier({ ...laptop, coarse: true })).toBe('low');
    expect(pickTier({ ...laptop, memoryGb: 4 })).toBe('low');
    expect(pickTier({ ...laptop, cores: 4 })).toBe('low');
    expect(pickTier({ ...laptop, ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/120' })).toBe('low');
    for (const gpu of ['Mali-G78', 'Adreno (TM) 740', 'PowerVR Rogue GE8320', 'Apple GPU', 'llvmpipe (LLVM 17.0.6, 256 bits)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)']) {
      expect(pickTier({ ...laptop, gpu }), gpu).toBe('low');
    }
  });

  it('starts strong desktop GPUs high, never xhigh unless asked', () => {
    const desk = { query: null, memoryGb: 16, cores: 12, coarse: false };
    for (const gpu of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)', 'AMD Radeon RX 7800 XT', 'Apple M3 Max', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)']) {
      expect(pickTier({ ...desk, gpu }), gpu).toBe('high');
    }
    expect(pickTier({ ...desk, gpu: 'NVIDIA GeForce RTX 3080', cores: 6 })).toBe('medium');
    expect(pickTier({ ...desk, gpu: 'Apple M2' })).toBe('medium');
    expect(pickTier({ ...laptop, query: 'xhigh' })).toBe('xhigh');
  });

  it('lets ?quality= win over a stored step-down, and the stored tier over the probe', () => {
    expect(pickTier({ ...laptop, stored: 'low' })).toBe('low');
    expect(pickTier({ ...laptop, query: 'high', stored: 'low' })).toBe('high');
    expect(pickTier({ ...laptop, query: 'ultra', stored: 'bogus' })).toBe('medium');
  });

  it('clamps the pixel ratio per tier', () => {
    expect(pixelRatio('low', 2)).toBe(1);
    expect(pixelRatio('medium', 2)).toBe(1.5);
    expect(pixelRatio('high', 3)).toBe(2);
    expect(pixelRatio('high', 1)).toBe(1);
  });
});
