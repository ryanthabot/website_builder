import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORDS } from '../../src/builder/marks';
import type { Design } from '../../src/site/spec/design';
import { layoutDocument } from '../sweep/sweep';
import { blocks, readPlan, section, type Block, type Plan } from './plan-read';

/**
 * The tool that makes the sheets the owner signs is the plan's (issue #265): its three files are blocks of K.3, and the
 * plan and the files change together. This holds each block equal to its file, so that a change to one without the other
 * is red; and it proves that a block that stayed behind, or ran ahead, is reported.
 */
const file = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8').replaceAll('\r\n', '\n');
const textOf = (one: { body: string[] }): string => `${one.body.join('\n')}\n`;

/** The three files, and the line of the plan above each block: a name where the plan writes one, and the end of the sentence that introduces the spec. */
const TOOL = [
  { path: 'tests/helpers/serve.ts', above: (line: string) => line === '`tests/helpers/serve.ts`:' },
  { path: 'tests/sweep/sweep.ts', above: (line: string) => line === '`tests/sweep/sweep.ts`:' },
  { path: 'tests/tools/sheets.spec.ts', above: (line: string) => /instead of waiting for an `iframe` that is not there:$/.test(line) },
] as const;

/** The one block of K.3 whose line above is the one that names the file. Two are an error, as one is missing. */
function blockOf(plan: Plan, path: (typeof TOOL)[number]['path'], above: (line: string) => boolean): Block {
  const found = blocks(section(plan, /^### K\.3 /)).filter((one) => above(one.before));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} blocks under K.3 for ${path}. This reads one.`);
  return found[0]!;
}

/** What is wrong with the three blocks of K.3: empty when each is its file, line for line. */
function wrongIn(plan: Plan): string[] {
  return TOOL.flatMap(({ path, above }) => {
    const one = blockOf(plan, path, above);
    return textOf(one) === file(path) ? [] : [`plan.md line ${one.line}: the block of K.3 that gives ${path} is not the file as it is.`];
  });
}

/** A copy of the plan with the body of one block of K.3 changed to one line. */
function withBlockChanged(plan: Plan, path: (typeof TOOL)[number]['path'], above: (line: string) => boolean): Plan {
  const one = blockOf(plan, path, above);
  return [...plan.slice(0, one.line - 1), '// a line that is in no file', ...plan.slice(one.line - 1 + one.body.length)];
}

describe("the tool that makes the sheets is the plan's (K.3)", () => {
  it.each(TOOL)('$path is a block of K.3, line for line', ({ path }) => {
    expect(wrongIn(readPlan()).filter((line) => line.includes(path))).toEqual([]);
  });

  it('reports a block that stayed behind when its file changed, and no other', () => {
    for (const { path, above } of TOOL) {
      const wrong = wrongIn(withBlockChanged(readPlan(), path, above));
      expect(wrong, path).toEqual([expect.stringMatching(new RegExp(`^plan\\.md line \\d+: the block of K\\.3 that gives ${path.replaceAll('.', '\\.').replaceAll('/', '\\/')} is not the file as it is\\.$`))]);
    }
  });

  it('gives the sweep harness a context with an href, which the sweep reads', () => {
    expect(file('tests/sweep/sweep.ts')).toContain("ctx: { mode: 'preview', href: (target: string) => target,");
  });
});

/**
 * Issue #303. Two layouts, contact-7 and footer-9, waited for a photo the content format could not carry, and the sheet
 * gave each section one by hand: a look no client could get. The format carries the photo now, so the sheet draws each
 * from its wording as it draws every other layout: a photograph where the wording holds one, and the quiet placeholder
 * of the builder where it holds none. Read from `layoutDocument` itself, which needs no browser and no photograph.
 */
describe('the sheet draws the photograph of contact-7 and of footer-9 from the wording (issue #303)', () => {
  /** The tag of the image of a layout's photo slot on a sheet, or nothing where it draws none. */
  const imageOf = (key: string, size: 'default' | 'min'): string | undefined => new RegExp(`<img\\b[^>]*class="ui-photo s-${key}-photo"[^>]*>`).exec(layoutDocument(key, 'sunlit', size, 'sheet'))?.[0];
  /** The value of an attribute of a tag: "" for one a renderer writes bare, as the empty `alt` of a placeholder. */
  const attribute = (tag: string, name: string): string | undefined => {
    const found = new RegExp(`\\s${name}(?![\\w-])(?:="([^"]*)")?(?=[\\s/>]|$)`).exec(tag);
    return found ? (found[1] ?? '') : undefined;
  };

  it('writes no photograph into the wording by hand', () => {
    expect(file('tests/sweep/sweep.ts')).not.toMatch(/\bphoto\s*=/);
    expect(file('tests/sweep/sweep.ts')).not.toContain('carries for no section');
  });

  it('with the default wording draws the photograph the fixture gives each section, as every other layout does', () => {
    for (const key of ['contact-7', 'footer-9']) {
      const image = imageOf(key, 'default');
      expect(image, key).toBeDefined();
      // A photograph of the folder of example photographs where there is one, and elsewhere the page's own grey photo.
      expect(attribute(image!, 'src'), key).toMatch(/^(\.\.\/)*__photo\/\d+\.jpg$|^\/placeholders\/placeholder-wide-1920\.webp$/);
      // The description is the fixture's, for the rule of the section, and not one written for the sheet.
      expect(attribute(image!, 'alt'), key).toBe('A test photo for photo');
    }
  });

  it('with the smallest wording shows the quiet placeholder in each slot, as a visitor sees it in the builder', () => {
    for (const key of ['contact-7', 'footer-9']) {
      const image = imageOf(key, 'min');
      expect(image, key).toBeDefined();
      expect(attribute(image!, 'alt'), key).toBe('');
      expect(attribute(image!, 'src'), key).toBe('/placeholders/placeholder-wide-1920.webp');
      expect(layoutDocument(key, 'sunlit', 'min', 'sheet')).toContain(`<span class="ui-photo s-${key}-photo ui-photo-placeholder" data-ph-word="${WORDS.photo}" role="img" aria-label="${WORDS.photo}"><img class="ui-photo s-${key}-photo"`);
    }
    // The reading tells the placeholder from a photograph: with the default wording the slot holds the fixture's photograph.
    expect(attribute(imageOf('footer-9', 'default')!, 'alt')).toBe('A test photo for photo');
  });
});
