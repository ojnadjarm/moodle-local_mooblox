import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SEA_STRINGS, FIND_NAMES, findName } from '../../src/sea/find-words';
import { STICKERS } from '../../src/sea/logbook';
import { FEATURES, PHENOMENA } from '../../src/sea/weather-plan';

describe('the words of the finds', () => {
  const lang = readFileSync(new URL('../../../moodle/local/mooblox/lang/en/local_mooblox.php', import.meta.url), 'utf8');

  it('everything that can be met has a lang string, the same in Moodle', () => {
    const met = [...STICKERS, ...Object.values(FEATURES), ...Object.values(PHENOMENA)].map((x) => x.name);
    expect(met.filter((n) => !Object.values(FIND_NAMES).includes(n))).toEqual([]);
    for (const [key, text] of Object.entries({ ...DEFAULT_SEA_STRINGS, ...FIND_NAMES })) expect(lang).toContain(`$string['${key}'] = '${text.replace(/\{\w+\}/, '{$a}')}';`);
  });

  it('says the find in the language of the site, else its name in the game', () => {
    expect(findName('Dolphins', { find_dolphins: 'Delfines' })).toBe('Delfines');
    expect(findName('Dolphins')).toBe('Dolphins');
    expect(findName('Kraken', { find_dolphins: 'Delfines' })).toBe('Kraken');
  });
});
