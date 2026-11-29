import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * The reference layouts the tests of the plan copy (`plan-reference-layouts.ts`) stand where plan.md gives no code:
 * E.5 says the five were that task's own work. Their text there and their files on disk are one thing, and change
 * together: a file changed alone leaves the tests of the plan reading a layout no site ships, and a text changed alone
 * leaves the plan saying one thing and the download another (issue #235, where two of the four changed alone first).
 *
 * The reading compares the plan's text with the file on disk. It does not read a copy of a file, so it cannot pass by
 * agreeing with itself.
 */

/** The files whose text on disk is not the text the plan holds for them. Nothing wrong gives an empty list. */
function differing(reference: Record<string, string>): string[] {
  return Object.entries(reference)
    .filter(([file, text]) => readFileSync(join(process.cwd(), file), 'utf8').replace(/\r\n/g, '\n') !== text.replace(/\r\n/g, '\n'))
    .map(([file]) => file);
}

describe('the reference layouts the tests of the plan copy', () => {
  it('hold the five layouts, three files each', () => {
    expect(Object.keys(REFERENCE_LAYOUTS)).toEqual([
      'src/site/sections/header/1/meta.ts', 'src/site/sections/header/1/index.tsx', 'src/site/sections/header/1/style.css',
      'src/site/sections/hero/1/meta.ts', 'src/site/sections/hero/1/index.tsx', 'src/site/sections/hero/1/style.css',
      'src/site/sections/faq/2/meta.ts', 'src/site/sections/faq/2/index.tsx', 'src/site/sections/faq/2/style.css',
      'src/site/sections/contact/1/meta.ts', 'src/site/sections/contact/1/index.tsx', 'src/site/sections/contact/1/style.css',
      'src/site/sections/footer/1/meta.ts', 'src/site/sections/footer/1/index.tsx', 'src/site/sections/footer/1/style.css',
    ]);
  });

  it('are on disk the same text as the plan holds them, file for file', () => {
    expect(differing(REFERENCE_LAYOUTS)).toEqual([]);
  });

  it('and the reading reports a file whose text on disk is not the one the plan holds', () => {
    const [first, ...rest] = Object.keys(REFERENCE_LAYOUTS);
    // A line more in the plan's text alone is a file changed without the plan, or the other way round.
    const drifted = { ...REFERENCE_LAYOUTS, [first!]: REFERENCE_LAYOUTS[first!]! + '\n' };
    expect(drifted[rest[0]!]).toBe(REFERENCE_LAYOUTS[rest[0]!]);
    expect(differing(drifted)).toEqual([first]);
  });
});
