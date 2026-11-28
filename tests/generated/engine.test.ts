import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES, fontFaces, getTheme } from '../../src/site/themes';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { generateProject } from '../../src/site/generator/project';
import { checkStructure } from '../../src/site/check/structure';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { projectInput } from '../fixtures/input';

/** The six layouts of Task 1.9, which every later test is built on. */
const REFERENCE_LAYOUTS = ['contact-1', 'faq-1', 'faq-2', 'footer-1', 'header-1', 'hero-1'];

/**
 * Every layout folder on the disk, as the catalog keys it: `src/site/sections/<type>/<n>/index.tsx` is "<type>-<n>". It is
 * read from the disk again, not from the catalog, so that the catalog can be held to it.
 */
const layoutsOnDisk = (): string[] =>
  SECTION_TYPES.flatMap((type) => {
    const folder = `src/site/sections/${type}`;
    return existsSync(folder) ? readdirSync(folder).filter((n) => /^\d+$/.test(n) && existsSync(`${folder}/${n}/index.tsx`)).map((n) => `${type}-${n}`) : [];
  });

/**
 * What is wrong with the keys of the catalog against the layout folders on the disk. The catalog is held to what exists,
 * in both directions, and to the six reference layouts: nothing else is typed by hand, so Task 2.2 adds its 144 layouts
 * without touching this. Nothing wrong gives an empty list.
 */
function catalogFaults(keys: readonly string[], folders: readonly string[]): string[] {
  const wrong: string[] = [];
  const noKey = folders.filter((key) => !keys.includes(key));
  if (noKey.length > 0) wrong.push(`layout folders on the disk that the catalog does not list: ${noKey.join(', ')}`);
  const noFolder = keys.filter((key) => !folders.includes(key));
  if (noFolder.length > 0) wrong.push(`layouts the catalog lists with no folder on the disk: ${noFolder.join(', ')}`);
  const missing = REFERENCE_LAYOUTS.filter((key) => !keys.includes(key));
  if (missing.length > 0) wrong.push(`reference layouts that the catalog does not list: ${missing.join(', ')}`);
  return wrong;
}

describe('the engine', () => {
  it('has a light theme and a dark one', () => {
    expect(new Set(THEMES.map((t) => t.base))).toEqual(new Set(['dark', 'light']));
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

  it('lists the layouts that are on the disk, and the six reference layouts among them', () => {
    expect(catalogFaults([...LAYOUTS.keys()], layoutsOnDisk())).toEqual([]);
  });

  it('and the reading says each fault it is given', () => {
    // A layout put into the catalog by hand, with no folder. A folder the catalog leaves out. A reference layout gone.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], REFERENCE_LAYOUTS)).toEqual(['layouts the catalog lists with no folder on the disk: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS, [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual(['layout folders on the disk that the catalog does not list: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS.slice(0, -1), REFERENCE_LAYOUTS.slice(0, -1))).toEqual(['reference layouts that the catalog does not list: hero-1']);
    // With one layout more on both sides, nothing is wrong: six layouts or 150.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual([]);
  });
});
