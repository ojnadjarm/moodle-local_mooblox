import { expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { toWorld } from '../../src/domain/mapper';
import { structureKey } from '../../src/world/rebuild';

const demo = toWorld(fixture);

it('the structure key changes only when sections or activities come or go', () => {
  const closed = { ...demo, sections: demo.sections.map((s) => (s.id === 35 ? { ...s, available: false, activities: [] } : s)) };
  expect(structureKey(closed)).not.toBe(structureKey(demo));
  expect(structureKey({ ...demo, nextChange: 99 })).toBe(structureKey(demo));
});
