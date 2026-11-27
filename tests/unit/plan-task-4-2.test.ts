import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blocks, prose, readPlan, section, testsOf, type Part, type Plan } from './plan-read';

/**
 * Issue #183, Task 4.2. The test files the plan gives, and `.dev.vars.example`, are the blocks of the plan, line for
 * line. And the number of tests Step 3 expects is the number the four test blocks hold: the plan said ten, where its
 * own blocks held eleven. Each reading is proven to fail on a copy that differs.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.2: /;
const SKELETON = /^### Task 1\.1: /;
const OWN = 'tests/unit/plan-task-4-2.test.ts';
const TESTS = ['tests/unit/ratelimit.test.ts', 'tests/unit/turnstile.test.ts', 'tests/unit/mailer.test.ts', 'tests/unit/cleanup.test.ts', OWN];
const EXAMPLE = '.dev.vars.example';

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;

/** What is wrong with the files Task 4.2 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  let held = 0;
  for (const path of TESTS) {
    const given = blocks(task).filter((one) => one.before.startsWith(`\`${path}\``));
    if (given.length !== 1) wrong.push(`Task 4.2 gives ${given.length} blocks whose line above names ${path}, and this reads one.`);
    else if ((files[path] ?? file(path)) !== text(given[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (given.length === 1) held += testsOf(given[0]!).length;
  }
  const example = blocks(section(plan, SKELETON)).find((one) => one.before.startsWith(`\`${EXAMPLE}\`.`));
  if (!example) wrong.push(`Task 1.1 gives no block whose line above names ${EXAMPLE}.`);
  else if ((files[EXAMPLE] ?? file(EXAMPLE)) !== text(example.body)) wrong.push(`${EXAMPLE} is not the block of Task 1.1 that gives it, line for line.`);
  const said = prose(task).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  const expected = said ? /\d+/.exec(said.text)![0] : '';
  if (!said) wrong.push('Step 3 of Task 4.2 does not say how many tests it expects.');
  else if (Number(expected) !== held) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.2 expects ${expected} tests, and the test blocks of Task 4.2 hold ${held}.`);
  return wrong;
}

const stepCount = (plan: Plan): { part: Part; line: number } => {
  const part = section(plan, TASK);
  const found = prose(part).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  if (!found) throw new Error('Task 4.2 no longer says how many tests Step 3 expects.');
  return { part, line: found.line };
};

describe('the files of Task 4.2 are the plan\'s text', () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongIn(PLAN)).toEqual([]);
  });

  it('report a test file or an example of settings that differs from the plan', () => {
    for (const path of TESTS) {
      const asFound = `${file(path)}\n// one line more\n`;
      expect(asFound, path).not.toBe(file(path));
      expect(wrongIn(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
    const example = file(EXAMPLE).replace('MAIL_FROM=onboarding@resend.dev\n', '');
    expect(example).not.toBe(file(EXAMPLE));
    expect(wrongIn(PLAN, { [EXAMPLE]: example })).toEqual([expect.stringContaining(EXAMPLE)]);
  });

  it('report the plan as it was, which said ten tests', () => {
    const { line } = stepCount(PLAN);
    const asFound = [...PLAN];
    asFound[line - 1] = 'Expected: PASS, 10 tests.';
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    const held = Number(/\d+/.exec(PLAN[line - 1]!)![0]);
    expect(held).toBeGreaterThan(10);
    expect(wrongIn(asFound)).toEqual([`plan.md line ${line}: Step 3 of Task 4.2 expects 10 tests, and the test blocks of Task 4.2 hold ${held}.`]);
  });
});
