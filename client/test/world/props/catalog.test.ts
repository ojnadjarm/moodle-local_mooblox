import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/get_world_demo.json';
import { toWorld } from '../../../src/domain/mapper';
import type { Activity } from '../../../src/domain/types';
import { MaterialKit } from '../../../src/world/material-kit';
import { createProp } from '../../../src/world/props/catalog';
import type { PropContext } from '../../../src/world/props/prop';

const activities = toWorld(fixture).sections.flatMap((s) => s.activities);
const coins: string[] = [];
const signs = { paint: () => new Texture(), coin: (a: Activity) => (coins.push(a.modname), new Texture()), want: () => undefined, release: () => undefined, forget: () => undefined };
const ctx: PropContext = { kit: new MaterialKit('low'), signs };
const key = (a: Activity): string => createProp(a, { x: 0, z: 0, radius: 2.5, facing: 0, activityId: a.id, sectionId: a.sectionId }, ctx).key;
/** The modules Moodle ships that a course page can hold (qbank and chat, survey are not activities of 5.x). */
const CORE = ['assign', 'bigbluebuttonbn', 'book', 'choice', 'data', 'feedback', 'folder', 'forum', 'glossary', 'h5pactivity', 'imscp', 'label', 'lesson', 'lti', 'page', 'quiz', 'resource', 'scorm', 'subsection', 'url', 'wiki', 'workshop'];

describe('createProp', () => {
  it('gives every core activity a prop of its own', () => {
    const page = activities.find((a) => a.modname === 'page')!;
    expect(CORE.map((modname) => key({ ...page, modname }))).toEqual(CORE);
    expect(coins).toEqual([]);
  });

  it('shows what plays as a video, whatever brings it, and other files as a file', () => {
    expect(activities.filter((a) => a.media).map(key)).toEqual(['video', 'video']);
    expect(key({ ...activities[2]!, media: { type: 'file', mimetype: 'application/pdf', src: 'x.pdf' } })).toBe('resource');
  });

  it('stands any other plugin on the coin with its icon, whatever its name or purpose', () => {
    const page = activities.find((a) => a.modname === 'page')!;
    for (const purpose of ['content', 'assessment', 'communication', 'collaboration', 'interactivecontent', 'administration', 'interface', 'other', 'made-up']) expect(key({ ...page, modname: 'mysterymod', purpose })).toBe('medal');
    for (const modname of ['constructor', 'toString']) expect(key({ ...page, modname })).toBe('medal');
    expect(coins).toHaveLength(11);
  });
});
