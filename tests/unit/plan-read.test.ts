import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { block, blocks, firstBlock, section, type Plan } from './plan-read';

/**
 * Issue #51. The plan tests read plan.md through one reader, `plan-read.ts`. This is the reader's own test, on a small
 * document written here, and the guard that no test opens the plan itself, beside the exceptions it names.
 *
 * vision.md asks of every check that it is proven to fail. A reader is a check too. One that takes a heading inside
 * a fenced block for a heading ends a section there, and the test that uses it passes without looking at the blocks
 * after it. So each case says what the reader must give.
 */

/**
 * A small plan. Each line is what one case needs: a heading inside a block, one of them with the text of the heading
 * that follows the block, a fence of tildes, a block with no language.
 */
const DOC: Plan = [
  '# A plan',
  '',
  '## Task one',
  '',
  'A piece of Markdown that holds a heading of its own:',
  '',
  '```md',
  '## Not a heading',
  '## Task two',
  '```',
  '## Task two',
  '`src/one.ts`:',
  '```ts',
  'export const one = 1;',
  '```',
  '## Task three',
  '~~~ts',
  'export const two = 2;',
  '~~~',
  '',
  '`src/three.css`: the stylesheet, after a blank line',
  '',
  '```css',
  '.a { color: var(--ink); }',
  '```',
  '## Task four',
  'Names no file.',
  '```',
  'plain text, in no language',
  '```',
];

describe('the reader of plan.md, on a small document', () => {
  it('does not take a heading inside a fenced block for a heading: a section runs on to the next heading outside a block', () => {
    const one = section(DOC, /^## Task one$/);
    expect(one.at).toBe(2);
    // The block is whole at the end of the section: its closing fence is its last line.
    expect(one.lines.at(-1)).toBe('```');
    expect(one.lines).toContain('## Task two');
  });

  it('finds a heading outside a block, and not the one inside it', () => {
    expect(section(DOC, /^## Task two$/).at).toBe(10);
  });

  it('reads a fence made of tildes, with its language and the line of its first line inside', () => {
    const found = blocks(section(DOC, /^## Task three$/));
    expect(found.map((one) => [one.lang, one.body, one.line])).toEqual([
      ['ts', ['export const two = 2;'], 18],
      ['css', ['.a { color: var(--ink); }'], 24],
    ]);
  });

  it('reads a block with no language as a block with none, and not as no block', () => {
    const found = blocks(section(DOC, /^## Task four$/));
    expect(found.map((one) => [one.lang, one.body, one.before])).toEqual([['', ['plain text, in no language'], 'Names no file.']]);
  });

  it('ends a block at its closing fence when a heading follows at once', () => {
    expect(blocks(section(DOC, /^## Task one$/)).map((one) => one.body)).toEqual([['## Not a heading', '## Task two']]);
    expect(blocks(section(DOC, /^## Task two$/)).map((one) => one.body)).toEqual([['export const one = 1;']]);
  });

  it('names, above a block, the file that the line before it names, with a blank line between and without one', () => {
    expect(block(DOC, /^## Task two$/, /^`src\/one\.ts`:/).body).toEqual(['export const one = 1;']);
    expect(block(DOC, /^## Task three$/, /^`src\/three\.css`:/).body).toEqual(['.a { color: var(--ink); }']);
  });

  it('gives the first block of a language under a heading, and not one of another language', () => {
    expect(firstBlock(DOC, /^## Task three$/, 'ts').body).toEqual(['export const two = 2;']);
    expect(firstBlock(DOC, /^## Task three$/, 'css').body).toEqual(['.a { color: var(--ink); }']);
    // Task one holds a block of Markdown only.
    expect(() => firstBlock(DOC, /^## Task one$/, 'ts')).toThrow(/gives no ts block/);
  });
});

describe('one reader of plan.md, beside the known files that still open plan.md themselves', () => {
  /** The plan tests that issue #51 names. Each used to open plan.md and find its sections and blocks its own way. */
  const THROUGH_THE_READER = [
    'plan-appendix-b.test.ts',
    'plan-before-task-1-6.test.ts',
    'plan-task-4-3-server-checks.test.ts',
    'plan-tasks-1-2-to-1-5.test.ts',
    'plan-tasks-1-6-to-1-9.test.ts',
  ];
  /**
   * The known files that still open plan.md themselves, each by name. Seven are on `main`: each came after issue #51
   * was written, and the comment of 02:30 UTC on it leaves them for a later issue. Two are in open pull requests, #134
   * and #129. One came with pull request #77, which is open too. The guard fails only for a file under tests/unit that
   * is neither the reader nor on this list, and it names that file.
   */
  const KNOWN_EXCEPTIONS = [
    'card-on-dark-band.test.ts',
    'eyebrow-colour.test.ts',
    'field-hint.test.ts',
    'focus-ring-colour.test.ts',
    'intro-figure-label-colour.test.ts',
    'parts-stylesheet-is-the-plan.test.ts',
    'plan-task-1-11-typed-values.test.ts',
    'plan-tasks-1-11-to-1-12.test.ts',
    'plan-tasks-1-15-and-1-16.test.ts',
    // Pull request #77 brought this file. It opens plan.md itself.
    'issue-71-reproduction.test.ts',
  ];
  // The folder this file is in, so that a scratch copy of tests/unit is checked as that copy.
  const folder = fileURLToPath(new URL('.', import.meta.url));
  const sources = readdirSync(folder, { recursive: true })
    .filter((name): name is string => typeof name === 'string' && /\.ts$/.test(name))
    .map((name) => ({ name: name.replaceAll('\\', '/'), source: readFileSync(join(folder, name), 'utf8') }))
    .filter((one) => one.name !== 'plan-read.ts');
  /** Whether a test opens plan.md itself on a line, as the reader does. */
  const opensItself = (source: string): boolean => /readFiles?Sync\([^\n]*['"]plan\.md['"]/.test(source);
  const usesTheReader = (source: string): boolean => /from '[^']*plan-read'/.test(source);

  it('is how the five plan tests read it: each imports it, and none opens plan.md itself', () => {
    const found = sources
      .filter((one) => THROUGH_THE_READER.includes(one.name))
      .flatMap((one) => [
        ...(usesTheReader(one.source) ? [] : [`${one.name} does not import the reader.`]),
        ...(opensItself(one.source) ? [`${one.name} opens plan.md itself.`] : []),
      ]);
    expect(found).toEqual([]);
  });

  it('names a file under tests/unit that opens plan.md itself and is neither the reader nor one of the known files that still do', () => {
    // The premise: the reader opens the plan this way, so the search is for a line that exists.
    expect(opensItself(readFileSync(join(folder, 'plan-read.ts'), 'utf8'))).toBe(true);
    const found = sources.filter((one) => opensItself(one.source)).map((one) => one.name).sort();
    expect(found.filter((name) => !KNOWN_EXCEPTIONS.includes(name))).toEqual([]);
  });
});
