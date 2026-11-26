import { describe, expect, it } from 'vitest';
import { FONTS } from '../../src/site/fonts';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { THEMES, getTheme, validateTheme } from '../../src/site/themes';

describe('themes', () => {
  it('finds a theme by id and returns undefined for an unknown one', () => {
    expect(getTheme('sunlit')?.name).toBeTruthy();
    expect(getTheme('nope')).toBeUndefined();
  });

  it('every theme is valid', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(1);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const theme of THEMES) expect(validateTheme(theme), theme.id).toEqual([]);
  });

  it('every theme has a default colour set that passes on its own base', () => {
    for (const theme of THEMES) {
      const set = resolveColourSet({ preset: theme.colours.preset }, theme.base);
      expect(set.pairs.filter((p) => !p.pass), theme.id).toEqual([]);
    }
  });

  it('every theme uses registered fonts', () => {
    for (const theme of THEMES) {
      expect(FONTS[theme.fonts.display], theme.id).toBeTruthy();
      expect(FONTS[theme.fonts.body], theme.id).toBeTruthy();
    }
  });
});
