// The groups of the layout sweep, for CI: which there are, which a pull request runs, and how one is run (issue #184).
// Usage: node scripts/sweep-groups.mjs list                       the groups, one per line
//        node scripts/sweep-groups.mjs which <the title of a test>  the groups that hold a test of this title
//        node scripts/sweep-groups.mjs plan [--event <event>] [--base <branch>] [--changed <file>] [--output <file>]
//                                                                    the groups CI runs, and why
//        node scripts/sweep-groups.mjs run <group>                 one group, through Playwright
//
// A group is one section type: every test of the sweep whose title names a layout of that type, "<type>-<n>". One more
// group, `rest`, holds every other test of the sweep, from any spec file. So nothing is run twice and nothing is left
// out, and a spec file added later needs no change here. A last group, `tools`, runs the gallery and the sheets.
//
// The pattern of a type is not tied to the start of the title. Playwright reads a pattern against the path of the spec
// file followed by the title, so "^hero-1 " matches no test at all.
//
// A pull request that changes only files under src/site/sections/<type>/ runs that type's group alone. One that changes
// nothing the sweep reads runs no group at all (issue #220). Anything else, and every push, runs the whole sweep.
// The unit tests always run whole: they are not decided here.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SECTIONS = 'src/site/sections';
/** The command-line interface of Playwright, as `npx playwright` runs it, with no shell in the way. */
const PLAYWRIGHT = join('node_modules', '@playwright', 'test', 'cli.js');
/** A file under the folder of one section type: the type, and something under it. */
const UNDER_A_TYPE = /^src\/site\/sections\/([a-z-]+)\/./;
/**
 * What the sweep reads (issue #220). A pull request that changes none of it runs no group of the sweep: a page of the
 * owner, a test of the builder or the plan cannot change what the sweep measures. This list has to be complete, because
 * this decision is the one way a run can succeed with the sweep job skipped (a cancelled run never succeeds). It holds
 * the paths the issue names and what else the sweep and its `tools` group read: every helper and fixture its spec files
 * import (`vite.ts`, and `page.ts`, which reads `tests/fixtures/pages/`); the specs of `tools` themselves, which no other
 * job of CI runs; and the whole of `public/`, because `serve.ts` answers any path under it from the folder and the
 * generator reads `public/placeholders/` and `public/fonts/`. A name without a folder (`package.json`, `vite.config.*`,
 * `tsconfig*.json`) is read at any depth, so that nothing is left out. `path` is what a report says, and `test` decides.
 */
const SWEEP_READS = [
  { path: 'src/site/**', test: /^src\/site\// },
  { path: 'src/shared/preview/**', test: /^src\/shared\/preview\// },
  { path: 'tests/sweep/**', test: /^tests\/sweep\// },
  { path: 'tests/helpers/**', test: /^tests\/helpers\// },
  { path: 'tests/fixtures/**', test: /^tests\/fixtures\// },
  { path: 'tests/tools/**', test: /^tests\/tools\// },
  { path: 'scripts/sweep-groups.mjs', test: /^scripts\/sweep-groups\.mjs$/ },
  { path: 'public/**', test: /^public\// },
  { path: 'package.json', test: /^(?:.*\/)?package\.json$/ },
  { path: 'package-lock.json', test: /^(?:.*\/)?package-lock\.json$/ },
  { path: 'vite.config.*', test: /^(?:.*\/)?vite\.config\.[^/]+$/ },
  { path: 'playwright.config.*', test: /^(?:.*\/)?playwright\.config\.[^/]+$/ },
  { path: 'tsconfig*.json', test: /^(?:.*\/)?tsconfig[^/]*\.json$/ },
  { path: '.github/workflows/ci.yml', test: /^\.github\/workflows\/ci\.yml$/ },
];
const sweepReads = (file) => SWEEP_READS.some((one) => one.test.test(file));
/** A list as a sentence gives it: "a, b and c". */
const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** The section types that have a layout, in the order their folders are listed. A folder that is no type's name stops the run. */
function typesOf() {
  if (!existsSync(SECTIONS)) return [];
  const types = [];
  for (const entry of readdirSync(SECTIONS, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    if (!/^[a-z-]+$/.test(entry.name)) throw new Error(`The folder ${SECTIONS}/${entry.name} is not the name of a section type: a type is spelled in small letters and dashes.`);
    const layouts = readdirSync(join(SECTIONS, entry.name), { withFileTypes: true });
    if (layouts.some((one) => one.isDirectory() && /^\d+$/.test(one.name) && existsSync(join(SECTIONS, entry.name, one.name, 'index.tsx')))) types.push(entry.name);
  }
  return types;
}

/**
 * Every group of the sweep, in the order CI lists them: one per section type, `rest`, and `tools`. `pattern` is the
 * regular expression Playwright reads against each test, and `invert` says whether the group holds the tests it
 * matches or all the others.
 */
function groups() {
  const types = typesOf();
  if (types.length === 0) throw new Error(`No folder under ${SECTIONS} holds a layout (<n>/index.tsx), so the sweep has no group.`);
  const out = types.map((type) => ({ name: type, project: 'sweep', pattern: `\\b${type}-\\d+\\b`, invert: false }));
  out.push({ name: 'rest', project: 'sweep', pattern: `\\b(?:${types.join('|')})-\\d+\\b`, invert: true });
  out.push({ name: 'tools', project: 'tools' });
  return out;
}

/** Whether a test of this title is in the group. */
function holds(group, title) {
  if (!group.pattern) return false;
  const found = new RegExp(group.pattern, 'gi').test(title);
  return group.invert ? !found : found;
}

/** What Playwright is given to run one group. */
function argsOf(group) {
  if (!group.pattern) return ['test', `--project=${group.project}`];
  return ['test', `--project=${group.project}`, group.invert ? '--grep-invert' : '--grep', group.pattern];
}

/**
 * The groups CI runs, and why. `changed` are the paths a pull request differs by, from the root of the repository.
 * A pull request whose every changed file is under the folder of one section type runs that type's group alone. One
 * that changes nothing the sweep reads runs no group. Any other pull request, and a push, runs the whole sweep.
 */
function decide(event, changed, all) {
  const names = all.map((one) => one.name);
  const whole = (why) => ({ groups: names, why: `${why} CI runs the whole sweep, ${names.length} groups: ${names.join(', ')}.` });
  if (event !== 'pull_request') return whole(`The event is ${event}.`);
  if (changed.length === 0) return whole('No file differs from the branch of the base.');
  if (!changed.some(sweepReads)) {
    return {
      groups: [],
      why:
        `None of the ${changed.length} changed files is one the sweep reads (${listed(SWEEP_READS.map((one) => one.path))}). `
        + 'CI runs no group of the sweep. A push to main runs them all.',
    };
  }
  const touched = [...new Set(changed.map((file) => UNDER_A_TYPE.exec(file)?.[1] ?? null))];
  const type = touched.length === 1 ? touched[0] : null;
  if (type === null || !all.some((one) => one.name === type && !one.invert)) {
    return whole(`${changed.length} files changed, and they are not all under one folder src/site/sections/<type>/.`);
  }
  const rest = names.filter((one) => one !== type);
  return {
    groups: [type],
    why:
      `Every one of the ${changed.length} changed files is under src/site/sections/${type}/. CI runs the group ${type} alone, ` +
      `and does not run ${rest.length} groups: ${rest.join(', ')}. A push to main runs them all.`,
  };
}

/** The paths a pull request differs by, read from git: from where its history meets origin/<branch> to the checked-out head. */
function changedSince(branch) {
  const ran = spawnSync('git', ['diff', '--name-only', `origin/${branch}...HEAD`], { encoding: 'utf8' });
  if (ran.status !== 0) throw new Error(`git could not list what changed since origin/${branch}:\n${ran.stderr.trim()}`);
  return ran.stdout.split(/\r?\n/).filter((line) => line !== '');
}

/** A setting of the command line: the value after `name`, or undefined. */
const option = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 || process.argv[at + 1] === undefined ? undefined : process.argv[at + 1];
};

/** What is said of a decision: on the console, as a notice in the list of annotations of GitHub, and in the summary of the step. */
function say(text, summary = false) {
  console.log(text);
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::notice title=Layout sweep::${text}`);
  if (summary && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

const [command, ...rest] = process.argv.slice(2);

if (command === 'list') {
  for (const one of groups()) console.log(one.name);
} else if (command === 'groups') {
  // Every group with what Playwright is given for it, as one line of JSON, for a report or a test.
  console.log(JSON.stringify(groups().map((one) => ({ ...one, args: argsOf(one) }))));
} else if (command === 'which') {
  const title = rest.join(' ');
  const found = groups().filter((one) => holds(one, title));
  if (title === '' || found.length === 0) throw new Error('Give the title of a test of the sweep.');
  console.log(found.map((one) => one.name).join('\n'));
} else if (command === 'plan') {
  const all = groups();
  const event = option('--event') ?? 'push';
  const base = option('--base');
  const changedFile = option('--changed');
  // What a pull request changed is read from git, or, by hand, from a file of paths. With neither, nothing is known to have changed.
  const known = event !== 'pull_request' || Boolean(base || changedFile);
  let changed = [];
  if (event === 'pull_request') {
    if (changedFile) changed = readFileSync(changedFile, 'utf8').split(/\r?\n/).filter((line) => line !== '');
    else if (base) changed = changedSince(base);
  }
  const plan = known ? decide(event, changed, all) : { groups: all.map((one) => one.name), why: `The changed files were not given (--base or --changed). CI runs the whole sweep, ${all.length} groups.` };
  say(plan.why, true);
  console.log(JSON.stringify(plan));
  const output = option('--output');
  if (output) appendFileSync(output, `groups=${JSON.stringify(plan.groups)}\n`);
} else if (command === 'run') {
  const name = rest[0];
  const group = groups().find((one) => one.name === name);
  if (!group) throw new Error(`"${name ?? ''}" is no group of the sweep. The groups are: ${groups().map((one) => one.name).join(', ')}.`);
  if (!existsSync(PLAYWRIGHT)) throw new Error(`${PLAYWRIGHT} is not there: run npm ci first.`);
  // The list reporter prints each test; the JSON reporter writes what it counted, for the line at the end.
  const report = join('test-results', `sweep-group-${name}.json`);
  const started = Date.now();
  const ran = spawnSync(process.execPath, [PLAYWRIGHT, ...argsOf(group), '--reporter=list,json'], {
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: report },
  });
  if (ran.error) throw ran.error;
  let counted = 'its count was not written';
  if (existsSync(report)) {
    const stats = JSON.parse(readFileSync(report, 'utf8')).stats;
    counted = `${stats.expected} passed, ${stats.unexpected} failed, ${stats.skipped} skipped`;
  }
  say(`Layout sweep, group ${name}: ${counted}, in ${((Date.now() - started) / 1000).toFixed(1)}s.`, true);
  process.exit(ran.status ?? 1);
} else {
  console.log(
    [
      'The groups of the layout sweep, for CI.',
      'Usage: node scripts/sweep-groups.mjs list',
      '       node scripts/sweep-groups.mjs which <the title of a test>',
      '       node scripts/sweep-groups.mjs plan [--event <event>] [--base <branch>] [--changed <file>] [--output <file>]',
      '       node scripts/sweep-groups.mjs run <group>',
    ].join('\n'),
  );
  process.exit(command === undefined || command === '--help' || command === 'help' ? 0 : 1);
}
