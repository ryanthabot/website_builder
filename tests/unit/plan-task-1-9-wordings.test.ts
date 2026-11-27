import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { block, readPlan, section, testsOf } from './plan-read';

/**
 * Issue #51. What plan.md says about Task 1.9, where running its code shows nothing.
 *
 * - Its contract test says of one of its tests that it renders "every layout with every wording it can have". The
 *   wording comes from B.5, which gives five sizes. A test that renders some of them does not see a link written by
 *   hand in a branch that only another size brings out, such as the fourth link of a footer: B.5 gives a footer three
 *   links by default and twelve at most.
 * - The "Expected" line of the task breaks its total down. It says how many tests "the set" has.
 * - `plan-tasks-1-6-to-1-9.test.ts` quotes that line, and the one of Task 1.6, in a comment.
 *
 * A section is found by its heading and a block by the line that names it, never by line number.
 */

const PLAN = readPlan();

/** The contract test of Task 1.9, as the plan gives it. */
const CONTRACT = block(PLAN, /^### Task 1\.9: /, /^`tests\/unit\/contract\.test\.ts`/);

/** The test of the contract test that looks for a link to a section written by hand. */
const BY_HAND = testsOf(CONTRACT).find((one) => one.name.includes("'writes no link to a section by hand")) ?? { name: '', lines: [] };

/** The sizes a piece of the test renders with: the quoted sizes in every list it gives as it is, such as "['default', 'min']". */
const sizesIn = (lines: string[]): string[] =>
  lines.flatMap((line) =>
    [...line.matchAll(/\[((?:'\w+',?\s*)+)] as const/g)]
      .map((m) => [...m[1]!.matchAll(/'(\w+)'/g)].map((n) => n[1]!))
      .filter((sizes) => sizes.includes('default'))
      .flat(),
  );

/** The sizes B.5 gives: the union of its `FixtureSize`. */
const SIZES = [
  ...(/export type FixtureSize = ([^;]+);/.exec(block(PLAN, /^### B\.5 /, /^`src\/site\/spec\/fixtures\.ts`/).body.join('\n'))?.[1] ?? '')
    .matchAll(/'(\w+)'/g),
].map((m) => m[1]!);

describe('the contract test of Task 1.9, as the plan gives it', () => {
  it('looks for a link written by hand in every layout with every wording B.5 can give, as its comment says it does', () => {
    // The premise: the test was found, and its comment makes the claim.
    expect(BY_HAND.lines.join('\n')).toMatch(/Every layout with every wording it can have/);
    expect(SIZES.length).toBeGreaterThan(2);
    expect([...new Set(sizesIn(BY_HAND.lines))].sort()).toEqual([...SIZES].sort());
  });
});

/** A number written in a word, as an "Expected" line writes the small ones. */
const IN_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The last "Expected" line of a task: what the task says of its last run. */
const expectedOf = (task: string): string =>
  section(PLAN, new RegExp(`^### Task ${task.replaceAll('.', String.raw`\.`)}: `)).lines.filter((line) => line.includes('Expected: PASS')).at(-1) ?? '';

/** How many tests the last "Expected" line of a task promises: its last number. */
const promisedIn = (task: string): number => Number(/\D(\d+)\D*$/.exec(expectedOf(task).trim())?.[1]);

/** How many tests a `describe` of a test file the plan gives holds: its own `it(` lines, up to the line that closes it. */
const testsIn = (body: string[], name: string): number => {
  const at = body.findIndex((line) => line.startsWith(`describe('${name}'`));
  if (at === -1) throw new Error(`The test has no describe("${name}").`);
  const end = body.findIndex((line, i) => i > at && line === '});');
  return body.slice(at, end).filter((line) => /^\s+it\(/.test(line)).length;
};

describe('the "Expected" line of Task 1.9', () => {
  it('says how many tests the set has, and its parts add up to the number it promises', () => {
    const line = expectedOf('1.9');
    const parts = /^Expected: PASS, (\d+) tests: (\w+) for each of the (\w+) layouts, and (\w+) for the set:/.exec(line);
    // The premise: the line breaks its total down in these words.
    expect(parts, line).not.toBeNull();
    const [total = 0, each = 0, layouts = 0, theSet = 0] = parts!.slice(1).map((part) => Number(part) || (IN_WORDS[part!] ?? NaN));
    expect({ theSet, addsUpTo: each * layouts + theSet, promises: total }, line).toEqual({
      theSet: testsIn(CONTRACT.body, 'the reference set'),
      addsUpTo: total,
      promises: total,
    });
  });

  it('is quoted truly, with the line of Task 1.6, by the test that holds Tasks 1.6 to 1.9 to it', () => {
    const harness = readFileSync(join(process.cwd(), 'tests', 'unit', 'plan-tasks-1-6-to-1-9.test.ts'), 'utf8');
    const quoted = [...harness.matchAll(/Task (\d\.\d+): "Expected: PASS, (\d+) tests/g)].map((m) => ({ task: m[1]!, said: Number(m[2]) }));
    // The premise: the test quotes the lines.
    expect(quoted.length).toBeGreaterThan(1);
    expect(
      quoted
        .filter((one) => one.said !== promisedIn(one.task))
        .map((one) => `Its comment says Task ${one.task}: "Expected: PASS, ${one.said} tests". The plan says ${promisedIn(one.task)}.`),
    ).toEqual([]);
  });
});
