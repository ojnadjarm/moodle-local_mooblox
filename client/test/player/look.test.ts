import { describe, expect, it } from 'vitest';
import { CLOTH, colourOf, EARNED, FIELDS, OPTIONS } from '../../src/player/character/catalog';
import { DEFAULT_LOOK, LEGACY_BODIES, migrateLegacy, parseLook, putOn, randomLook, withField, type CharacterLook } from '../../src/player/character/look';
import { decodeLook, encodeLook } from '../../src/player/look';

/** Every field holds an id of its list. */
const isValidLook = (look: CharacterLook): boolean => FIELDS.every((f) => OPTIONS[f].includes(look[f]));

describe('character look schema', () => {
  it('meets the brief: 10+ hairstyles, blonde and 4 fun hair colours, 8+ skin tones, 3+ face shapes', () => {
    expect(OPTIONS.hair.length).toBeGreaterThanOrEqual(10);
    for (const s of ['short', 'long', 'curly', 'afro', 'braids', 'ponytail', 'buns', 'buzz', 'bob', 'spiky']) expect(OPTIONS.hair).toContain(s);
    for (const c of ['blonde', 'platinum', 'brown', 'black', 'auburn', 'red', 'pink', 'blue', 'purple', 'green']) expect(OPTIONS.hairc).toContain(c);
    for (const c of ['brown', 'hazel', 'green', 'blue', 'grey']) expect(OPTIONS.eyec).toContain(c);
    expect(OPTIONS.skin.length).toBeGreaterThanOrEqual(8);
    for (const f of ['eyes', 'brows', 'mouth', 'top', 'bottom', 'shoes'] as const) expect(OPTIONS[f].length).toBeGreaterThanOrEqual(3);
  });

  it('has a display colour for every colour id', () => {
    for (const f of FIELDS.filter((x) => x === 'skin' || x.endsWith('c'))) {
      for (const id of OPTIONS[f]) expect(colourOf(f, id), `${f}.${id}`).not.toBeNull();
    }
  });

  it('round-trips through the preference value and stays small', () => {
    const look = { ...DEFAULT_LOOK, hair: 'afro', hairc: 'blonde', glasses: 'stars' };
    const value = encodeLook(look);
    expect(value.length).toBeLessThan(600);
    expect(decodeLook(value)).toEqual(look);
  });

  it('an old look without the newer fields gets their defaults, and keeps the rest', () => {
    const { shoes: _, ...old } = { ...DEFAULT_LOOK, hair: 'afro', shoes: 'boots' };
    expect(parseLook(JSON.stringify(old))).toEqual({ ...DEFAULT_LOOK, hair: 'afro' });
  });

  it('an unknown item falls back for its own field, and an unknown field or version changes nothing', () => {
    const look = { ...DEFAULT_LOOK, hair: 'afro', topc: 'teal' };
    expect(parseLook(JSON.stringify({ ...look, hair: 'mullet' }))).toMatchObject({ ...look, hair: DEFAULT_LOOK.hair });
    expect(parseLook(JSON.stringify({ ...look, sash: 'silk' }))).toMatchObject(look);
    expect(parseLook(JSON.stringify({ ...look, v: 3 }))).toEqual(look);
    expect(parseLook(JSON.stringify({ ...look, skin: 7, eyes: null }))).toEqual({ ...look, skin: DEFAULT_LOOK.skin });
  });

  it('a look from a newer version is saved again with what this one does not know', () => {
    const newer = { ...DEFAULT_LOOK, hair: 'mullet', top: 'cape-top', sash: 'silk' };
    expect(JSON.parse(encodeLook(decodeLook(JSON.stringify(newer))))).toEqual(newer);
    const changed = withField(withField(parseLook(JSON.stringify(newer)), 'hair', DEFAULT_LOOK.hair), 'mouth', 'grin');
    expect(JSON.parse(encodeLook(changed))).toEqual({ ...newer, hair: DEFAULT_LOOK.hair, mouth: 'grin' });
    const surprise = randomLook(() => 0, changed);
    expect(JSON.parse(encodeLook(surprise))).toEqual({ ...randomLook(() => 0), sash: 'silk' });
  });

  it('broken values give the default kid', () => {
    for (const value of ['{"v":2', '{}', '[]', 'null', 'zz_top', '']) expect(parseLook(value)).toEqual(DEFAULT_LOOK);
  });

  it('the kid of a missing field never changes: these defaults are in use', () => {
    expect(DEFAULT_LOOK).toMatchObject({ skin: 's3', hair: 'short', hairc: 'brown', eyes: 'round', eyec: 'brown', brows: 'soft', mouth: 'smile',
      glasses: 'none', glassesc: 'black', top: 'tee', topc: 'red', bottom: 'trousers', bottomc: 'denim', shoes: 'sneakers', shoesc: 'white',
      tips: 'none', eyecb: 'same', cheeks: 'rosy', paint: 'none', hearing: 'none', blade: 'none',
      print: 'none', printc: 'white', socks: 'none', socksc: 'yellow', shoescb: 'same', head: 'none', headc: 'red', back: 'none', backc: 'orange' });
  });

  it('migrates every T1302 value: body letters, with and without a shirt colour', () => {
    for (const body of LEGACY_BODIES) {
      expect(isValidLook(parseLook(body))).toBe(true);
      expect(parseLook(`${body}_green`).topc).toBe('green');
    }
    expect(parseLook('f_purple')).toEqual(migrateLegacy({ skin: 'f', tint: CLOTH['purple']! }));
    expect(migrateLegacy({ skin: 'n', tint: 0xffd43b }).topc).toBe('yellow');
    expect(isValidLook(migrateLegacy({ skin: 'zz', tint: null }))).toBe(true);
  });

  it('random looks are always valid', () => {
    let seed = 3;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 2000; i++) expect(isValidLook(randomLook(random))).toBe(true);
    expect(isValidLook(randomLook(() => 0.999999))).toBe(true);
    expect(isValidLook(randomLook(() => 0))).toBe(true);
  });

  it('a random look has nothing on that is still to be earned', () => {
    let seed = 3;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const looks = Array.from({ length: 1000 }, () => randomLook(random, undefined, ['dragon']));
    for (const f of FIELDS) expect([...new Set(looks.map((l) => l[f]))].filter((id) => EARNED[f]?.includes(id)), f).toEqual(f === 'suit' ? ['dragon'] : []);
  });

  it('a suit comes in its colour with the hood up, and goes when what it covers is picked', () => {
    const plain: CharacterLook = { ...DEFAULT_LOOK, head: 'bandana', back: 'wings' };
    const fox = putOn(plain, 'suit', 'fox');
    expect(fox).toEqual({ ...plain, suit: 'fox', suitc: 'orange', head: 'none' });
    expect(putOn(withField(fox, 'suitc', 'pink'), 'suit', 'fox').suitc).toBe('pink');
    for (const [field, id] of [['top', 'hoodie'], ['shoesc', 'red'], ['hair', 'afro']] as const) expect(putOn(fox, field, id), field).toEqual({ ...fox, suit: 'none', [field]: id });
    for (const [field, id] of [['head', 'goggles'], ['paint', 'bars'], ['back', 'cape']] as const) expect(putOn(fox, field, id), field).toEqual({ ...fox, [field]: id });
    expect(putOn(putOn(fox, 'head', 'goggles'), 'hair', 'afro').suit).toBe('fox');
  });
});
