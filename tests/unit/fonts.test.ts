import { describe, expect, it } from 'vitest';
import { FONTS } from '../../src/site/fonts';
import { fontFaces, getTheme } from '../../src/site/themes';

// Issue #56. Appendix D.2 of the plan gave two faults, and Task 1.6 copied them as it was told to: the address of a
// font left out the folder of its font, and FONTS held the module of each JSON file instead of the font. The plan and
// the code were corrected together. These are the tests that failed before.

describe('the font files of a theme', () => {
  it('are named by fontFaces inside the folder of their font, where the generator puts them', () => {
    // The sentence Task 1.11 writes for the stylesheet of a download. The generator writes each file to
    // public/fonts/<id>/<file>, so an address without the folder asks for a font where there is none.
    const css = fontFaces(getTheme('sunlit')!, 'fonts');
    expect(css).toContain('fonts/fraunces/fraunces-latin-wght-normal.woff2');
    expect(css).toContain('fonts/inter/inter-latin-wght-normal.woff2');
  });
});

describe('FONTS', () => {
  it('holds each font itself, under its id, so the package of a font is a string', () => {
    // "package" is a reserved word in JavaScript, so a JSON file gives it no named export. The module of the file,
    // put into FONTS as it is, has no package, where the Font type says string.
    const ids = Object.keys(FONTS);
    expect(ids).toContain('fraunces');
    for (const id of ids) {
      expect(FONTS[id]?.id, id).toBe(id);
      expect(typeof FONTS[id]?.package, id).toBe('string');
    }
  });
});
