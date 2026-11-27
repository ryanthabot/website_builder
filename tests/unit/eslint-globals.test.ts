import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint, type Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * Issue #113, #104 and #184. `npm run lint` is `eslint .`, and it reads every file that is plain JavaScript as code.
 * A flat config assumes no global, so each script fails with `no-undef` until the config names the globals of its
 * runtime that it uses, and only those.
 *
 * Until #184 this was held by readings of the blocks the plan gives (plan-lint-globals.test.ts and
 * plan-template-names.test.ts). Here it is asked of the real `eslint.config.js` and the real scripts:
 *
 * - Each plain script of the tree is read as code: it is not ignored, and it reports nothing.
 * - Each name it is given is a name it uses, and nothing is given that no script uses. A name it uses and is not
 *   given is reported by the lint itself, so that is not read here.
 * - The reading can fail. Into a copy of each script, in memory: a `debugger` statement, a name no config gives, and a
 *   write to each name it is given are each reported, and nothing else is.
 * - The three templates that are no script (`.template`) give the lint nothing to read at their paths.
 */

const ROOT = process.cwd();

/** Every plain script of the tree, by its path from the root, that the lint reads as code and TypeScript does not check. */
const scripts = [
  ...readdirSync(join(ROOT, 'scripts')).filter((name) => name.endsWith('.mjs')).map((name) => `scripts/${name}`),
  'src/site/generator/check-site.mjs',
  ...readdirSync(join(ROOT, 'src', 'site', 'generator', 'worker')).filter((name) => name.endsWith('.js')).map((name) => `src/site/generator/worker/${name}`),
  ...readdirSync(join(ROOT, 'src', 'site', 'behaviours')).filter((name) => name.endsWith('.js')).map((name) => `src/site/behaviours/${name}`),
].sort();

/** The templates of the generator, at the paths the plan names them: each holds a blank where a value goes, so each is no script. */
const templates = ['src/site/generator/config/site.config.js.template', 'src/site/generator/worker/index.js.template', 'src/site/emails/emails.js.template'];

type Message = { ruleId: string | null; severity: number; message: string; fatal?: boolean };

/** The lint of the repository, as `eslint .` runs it, and of the same with more config on top of it. */
const lint = (overrideConfig?: Linter.Config[]): ESLint => new ESLint({ cwd: ROOT, ...(overrideConfig ? { overrideConfig } : {}) });

/** What the lint says of a text at a path. */
async function said(eslint: ESLint, code: string, filePath: string): Promise<Message[]> {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, filePath) });
  return (result?.messages ?? []) as Message[];
}

/** The problems: every message but the notice that a file is ignored. */
const problems = (messages: Message[]): Message[] => messages.filter((one) => one.ruleId !== null || one.fatal);

describe('the lint reads the plain scripts as code, with the globals each needs', () => {
  const eslint = lint();
  /** The names each script is given by the config, as it gives them. */
  const given = new Map<string, Record<string, string>>();

  it('finds scripts to read', () => {
    // So that nothing below passes by reading nothing.
    expect(scripts.length).toBeGreaterThan(5);
    expect(scripts).toContain('src/site/generator/worker/inquiry.js');
    expect(scripts).toContain('src/site/generator/check-site.mjs');
  });

  it.each(scripts)('%s: is not ignored, reports nothing, and each name it is given is readonly', async (path) => {
    expect(await eslint.isPathIgnored(join(ROOT, path)), `${path} is ignored by the lint`).toBe(false);
    const config = await eslint.calculateConfigForFile(join(ROOT, path));
    const names = (config.languageOptions?.globals ?? {}) as Record<string, string>;
    given.set(path, names);
    const found = await said(eslint, readFileSync(join(ROOT, path), 'utf8'), path);
    expect(problems(found), `${path} reports something`).toEqual([]);
    for (const [name, how] of Object.entries(names)) expect(how, `${path} is given "${name}" as "${how}"`).toBe('readonly');
  });

  it('gives no name that no script uses, and each name a script is given is one it uses', async () => {
    const used = new Set<string>();
    for (const [path, names] of given) {
      const code = readFileSync(join(ROOT, path), 'utf8');
      // The same script with every name it is given taken away: the lint then reports each one it uses.
      const without = lint([{ files: [path], languageOptions: { globals: Object.fromEntries(Object.keys(names).map((name) => [name, 'off'])) } }]);
      const found = await said(without, code, path);
      const reported = found.filter((one) => one.ruleId === 'no-undef').map((one) => one.message);
      for (const name of Object.keys(names)) {
        const uses = reported.some((message) => message.includes(`'${name}' is not defined`));
        if (uses) used.add(name);
      }
      expect(problems(found), `${path} without its globals reports something else than a name it uses`).toHaveLength(reported.length);
    }
    // Known-bad: a name given to a script that uses it is in `used`. A name no script uses is reported.
    const unused = [...given.values()].flatMap((names) => Object.keys(names)).filter((name) => !used.has(name));
    expect(unused, 'names the config gives that no script uses').toEqual([]);
    expect(used.size).toBeGreaterThan(0);
  });

  it.each(scripts)('%s: reports a debugger statement, a name no config gives, and a write to each name it is given, and nothing else', async (path) => {
    const names = Object.keys(given.get(path) ?? {});
    const faults = ['debugger;', 'void aNameNoConfigGives;', ...names.map((name) => `${name} = 1;`)].join('\n');
    const found = problems(await said(eslint, `${readFileSync(join(ROOT, path), 'utf8')}\n${faults}\n`, path));
    // A write to a name a config gives: reported where the name is read-only, and as no name at all where it is none.
    const expected = ['no-debugger', 'no-undef', ...names.map(() => 'no-global-assign')].sort();
    expect(found.map((one) => one.ruleId).sort(), `${path} with the faults planted`).toEqual(expected);
    // Known-bad: the same lines in a script that has them reported.
    expect(found.map((one) => one.message)).toContainEqual("'aNameNoConfigGives' is not defined.");
  });
});

describe('the templates that are no script', () => {
  const eslint = lint();

  it.each(templates)('%s: gives the lint nothing to read as code at its path', async (path) => {
    const found = await said(eslint, readFileSync(join(ROOT, path), 'utf8'), path);
    expect(problems(found), path).toEqual([]);
  });
});
