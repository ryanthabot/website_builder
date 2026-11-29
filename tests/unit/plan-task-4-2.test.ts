import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blocks, edited, prose, readPlan, section, testsOf, type Part, type Plan } from './plan-read';

/**
 * Issue #183, Task 4.2. The test files the plan gives, `.dev.vars.example` and the workflow of CI are the blocks of
 * the plan, line for line. And the number of tests Step 3 expects is the number the test blocks hold: the plan said
 * ten, where its own blocks held eleven. Each reading is proven to fail on a copy that differs.
 *
 * CI writes the dev server's `.dev.vars` from the committed example, so that example is held to test values only: a
 * key of the sending service in it would be a key CI holds, and a Turnstile key that is not one of Cloudflare's
 * published test keys would be one of the owner's.
 *
 * Issue #313, item 13. The Email bullet says in one sentence what `sendMail` does with a mail that did not go, as
 * `src/server/mailer.ts` does it since PR #255: the block of the mailer's tests and the code already agreed, and the
 * bullet did not say it.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.2: /;
const SKELETON = /^### Task 1\.1: /;
const OWN = 'tests/unit/plan-task-4-2.test.ts';
const TESTS = ['tests/unit/ratelimit.test.ts', 'tests/unit/turnstile.test.ts', 'tests/unit/mailer.test.ts', 'tests/unit/cleanup.test.ts', OWN];
const EXAMPLE = '.dev.vars.example';
const WORKFLOW = '.github/workflows/ci.yml';
const SPEC = 'tests/e2e/api/server.spec.ts';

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
  // The workflow of CI is a block of Task 1.1 too: it writes the settings of the dev server from the example.
  const workflow = blocks(section(plan, SKELETON)).find((one) => one.before.startsWith(`\`${WORKFLOW}\`.`));
  if (!workflow) wrong.push(`Task 1.1 gives no block whose line above names ${WORKFLOW}.`);
  else if ((files[WORKFLOW] ?? file(WORKFLOW)) !== text(workflow.body)) wrong.push(`${WORKFLOW} is not the block of Task 1.1 that gives it, line for line.`);
  for (const said of realKeysIn(files[EXAMPLE] ?? file(EXAMPLE))) wrong.push(`${EXAMPLE}: ${said}`);
  const said = prose(task).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  const expected = said ? /\d+/.exec(said.text)![0] : '';
  if (!said) wrong.push('Step 3 of Task 4.2 does not say how many tests it expects.');
  else if (Number(expected) !== held) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.2 expects ${expected} tests, and the test blocks of Task 4.2 hold ${held}.`);
  return wrong;
}

/**
 * What a `.dev.vars.example` holds that is not a test value. Nothing wrong gives an empty list. A name that is not
 * there at all is wrong too: the tests need each of these three.
 */
function realKeysIn(example: string): string[] {
  const value = (name: string): string | undefined => example.split(/\r?\n/).find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1);
  const wrong: string[] = [];
  if (value('RESEND_API_KEY') !== '') wrong.push('RESEND_API_KEY holds a key, where the tests need none.');
  if (value('TURNSTILE_SITE_KEY') !== '1x00000000000000000000AA') wrong.push('TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.');
  if (value('TURNSTILE_SECRET_KEY') !== '1x0000000000000000000000000000000AA') wrong.push('TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.');
  return wrong;
}

const stepCount = (plan: Plan): { part: Part; line: number } => {
  const part = section(plan, TASK);
  const found = prose(part).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  if (!found) throw new Error('Task 4.2 no longer says how many tests Step 3 expects.');
  return { part, line: found.line };
};

/** The sentence of the Email bullet on a mail that did not go (issue #313, item 13). */
const SENTENCE = "After the mail it takes a route's name and a mail's name (`route`, `which`), and a mail that did not go is one line in the log: the route, the mail and why, and never an address, a key or a token.";

const emailBullet = (plan: Plan): { line: number; text: string } | undefined => prose(section(plan, TASK)).find(({ text }) => text.startsWith('- **Email.**'));

/** What the Email bullet of Task 4.2 does not say of `sendMail`, as a report says it. Nothing wrong gives an empty list. */
function unsaidOfTheMail(plan: Plan): string[] {
  const bullet = emailBullet(plan);
  if (!bullet) return ['Task 4.2 has no line that starts with "- **Email.**".'];
  return bullet.text.includes(SENTENCE) ? [] : [`plan.md line ${bullet.line}: the Email bullet of Task 4.2 does not say: "${SENTENCE}".`];
}

describe('the files of Task 4.2 are the plan\'s text', () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongIn(PLAN)).toEqual([]);
  });

  it('report a test file, an example of settings or a workflow that differs from the plan', () => {
    for (const path of [...TESTS, WORKFLOW]) {
      const asFound = `${file(path)}\n// one line more\n`;
      expect(asFound, path).not.toBe(file(path));
      expect(wrongIn(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
    const example = file(EXAMPLE).replace('MAIL_FROM=onboarding@resend.dev\n', '');
    expect(example).not.toBe(file(EXAMPLE));
    expect(wrongIn(PLAN, { [EXAMPLE]: example })).toEqual([expect.stringContaining(EXAMPLE)]);
  });

  it('and the example of the settings holds test values only, which CI gives to the dev server and the end-to-end test reads', () => {
    // Cloudflare's two published test keys, development, and no sending key at all.
    expect(realKeysIn(file(EXAMPLE))).toEqual([]);
    expect(file(EXAMPLE).split('\n')).toEqual(expect.arrayContaining(['ENV=development', 'TURNSTILE_SITE_KEY=1x00000000000000000000AA', 'TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA']));
    // A key of the sending service, a site key that is not Cloudflare's, or a name that is not there: each is reported.
    expect(realKeysIn(file(EXAMPLE).replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop'))).toEqual(['RESEND_API_KEY holds a key, where the tests need none.']);
    expect(realKeysIn(file(EXAMPLE).replace('TURNSTILE_SITE_KEY=1x00000000000000000000AA', 'TURNSTILE_SITE_KEY=0x4AAAAAAAnotatest0000'))).toEqual(['TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.']);
    expect(realKeysIn(file(EXAMPLE).replace('TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA', 'TURNSTILE_SECRET_KEY=0x4AAAAAAAnotatest0000'))).toEqual(['TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.']);
    expect(realKeysIn('')).toEqual(['RESEND_API_KEY holds a key, where the tests need none.', 'TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.', 'TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.']);
    // Planted into the example, the key makes two readings speak: the file is no longer its block, and it holds a key.
    expect(wrongIn(PLAN, { [EXAMPLE]: file(EXAMPLE).replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop') })).toEqual([
      `${EXAMPLE} is not the block of Task 1.1 that gives it, line for line.`,
      `${EXAMPLE}: RESEND_API_KEY holds a key, where the tests need none.`,
    ]);
    // The workflow writes the settings from the example before the end-to-end tests, and the spec reads the example's site key.
    const written = file(WORKFLOW).indexOf('cp .dev.vars.example .dev.vars');
    expect(written).toBeGreaterThan(-1);
    expect(written).toBeLessThan(file(WORKFLOW).indexOf('npm run test:e2e'));
    expect(file(SPEC)).toContain(`turnstileSiteKey: '1x00000000000000000000AA'`);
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

describe('the Email bullet of Task 4.2 says what sendMail does with a mail that did not go', () => {
  it('in one sentence, which is what the mailer does', () => {
    expect(unsaidOfTheMail(PLAN)).toEqual([]);
    // The sentence is in the bullet once.
    const bullet = emailBullet(PLAN)!;
    expect(bullet.text.split(SENTENCE)).toHaveLength(2);
    // And it is what the code does: `sendMail` takes a route and a mail after the mail itself. The log line is read by the block of `tests/unit/mailer.test.ts`, which is the file.
    const mailer = file('src/server/mailer.ts');
    const signature = /export async function sendMail\([^{]*\{/.exec(mailer)?.[0] ?? '';
    expect(signature).toContain('route?: string');
    expect(signature).toContain("which = 'an email'");
  });

  it('and reports a copy of the plan where the sentence is left out', () => {
    const asFound = edited(PLAN, [{ from: /^- \*\*Email\.\*\* /, to: (one) => one.replace(` ${SENTENCE}`, '') }]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(unsaidOfTheMail(asFound)).toEqual([`plan.md line ${emailBullet(PLAN)!.line}: the Email bullet of Task 4.2 does not say: "${SENTENCE}".`]);
  });
});
