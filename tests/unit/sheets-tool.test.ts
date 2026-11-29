import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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
