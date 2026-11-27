import { describe, expect, it } from 'vitest';
import { THEMES, fontFaces, getTheme } from '../../src/site/themes';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { generateProject } from '../../src/site/generator/project';
import { checkStructure } from '../../src/site/check/structure';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { projectInput } from '../fixtures/input';

describe('the engine', () => {
  it('has a light theme and a dark one', () => {
    expect([...new Set(THEMES.map((t) => t.base))].sort()).toEqual(['dark', 'light']);
  });

  it('turns a design into a complete site on every theme', async () => {
    for (const theme of THEMES) {
      const input = projectInput();
      const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
      expect(checkStructure(await generateProject({ ...input, design })).errors, theme.id).toEqual([]);
    }
  });

  it('the dark theme ships its own font and a colour set that passes on its base', () => {
    const bold = getTheme('bold')!;
    expect(fontFaces(bold, 'fonts')).toContain('fonts/archivo/');
    expect(resolveColourSet({ preset: bold.colours.preset }, 'dark').pairs.every((p) => p.pass)).toBe(true);
  });

  it('has the six reference layouts', () => {
    expect([...LAYOUTS.keys()].sort()).toEqual(['contact-1', 'faq-1', 'faq-2', 'footer-1', 'header-1', 'hero-1']);
  });
});
