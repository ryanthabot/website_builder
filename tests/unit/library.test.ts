import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { LAYOUTS, catalog } from '../../src/site/contract/catalog';
import { THEMES } from '../../src/site/themes';
import { COLOUR_PRESETS } from '../../src/site/tokens/presets';
import { STARTERS } from '../../src/site/starters';

describe('the library', () => {
  it('has ten layouts, numbered 1 to 10, for each of the 15 section types', () => {
    for (const type of SECTION_TYPES) expect(catalog.layouts.layoutsOf(type), type).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(LAYOUTS.size).toBe(150);
  });

  it('has ten themes, at least eight colour presets and at least twenty starting designs', () => {
    expect(THEMES).toHaveLength(10);
    expect(COLOUR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(STARTERS.length).toBeGreaterThanOrEqual(20);
  });
});
