import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Design } from '../../src/site/spec/design';
import { validateContent } from '../../src/site/spec/validate';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';
import {
  block,
  blocks,
  edited,
  inBlock,
  inPart,
  readPlan,
  section,
  table,
  testsOf,
  type Block,
  type Edit,
  type Part,
  type Plan,
} from './plan-read';

/**
 * Issue #76, in plan.md. `site.email` is the address every enquiry of a client site is sent to. It is one of the three
 * things a client site needs to go live, and the only one of them a visitor types (vision.md, line 69). The plan gave
 * the builder no rule for it: B.2 made it a text field and B.3 trimmed it and measured it. So a typo passed the
 * builder. The owner then types the address into `site.config.js` by hand, as the file asks, and `check-site.mjs` of
 * K.2 listed the `SAMPLE` markers of that file and nothing else about it. It printed `OK`, the README's step 3 says
 * that must happen before anything else is done, and the form of the finished site fails every enquiry.
 *
 * The builder, the generator and `check-site.mjs` are not in the repository yet, so the plan is checked where it is
 * written. Each finding of the issue is one reading of the plan, and each reading must report nothing. The two that
 * can be run are run: B.5's wording is built by the plan's own code, and the plan's `check-site.mjs` is run on a
 * `site.config.js` that holds a typo. Appendix B is also held to the repository, file for file, by
 * plan-appendix-b.test.ts. What the repository's own rule says is in content-email-address.test.ts.
 *
 * What follows the readings proves that each can fail, as vision.md asks of every check. Each fault is the plan as
 * issue #76 found it, put back into a scratch copy of the plan's lines one finding at a time, and the reading that
 * owns it must report it. The plan's own text and files are never touched.
 *
 * Issue #93 found three faults left around that change. They are read here in the same way.
 *
 * The template of G.3 carried the word `SAMPLE` in its own header, on the line that tells the owner what to change,
 * and the check lists every line with that word as a business detail that is not set. So it never printed `OK` on a
 * file written from the template with every value set: it exited 1 and listed `site.config.js:3`. Every download holds
 * that line. So `siteConfig` below is the template itself, read from the block of G.3 and written nowhere in this
 * file. Until #93 it left that line out, on purpose, and so could not see this.
 *
 * The rule of the address let through a `mailto:` in front of it and a character a reader cannot see, here as in
 * validateContent (content-email-address.test.ts). K.2 writes the same pattern once more, because its script runs with
 * Node and nothing else, so it let them through too. Only a sentence said that the two change together. A reading
 * holds them equal now.
 *
 * And the reader of K.2 wanted `email: "…"` in double quotes, then a comma or the end of the line. So it printed `OK`
 * for a line typed by hand in single quotes, for a line with a comment after the value, for an empty address whose
 * marker was gone, and for a file with no line for `email` at all.
 *
 * Issue #117 found three faults left in the script of K.2 and one in the rule, and they are read here in the same way.
 *
 * K.2 listed every line of `site.config.js` and of `src/emails.js` with the word `SAMPLE` in it. The marker is a comment,
 * as G.3 writes it, and nothing held a business back from typing the word as well: a name `SAMPLE Studio`, a tagline
 * that offers a free sample, a closing line that says so. Each is written into its file as it was typed, so the check
 * listed a real site for ever and could not print `OK`. The same word-rule decided whether an empty address had a
 * marker above it. A line is listed when the word stands in a comment of it, and is not listed when it stands inside a
 * value.
 *
 * The file was split on `\n`, so every line of a file with CR LF, as a checkout by Git for Windows writes it, ended in
 * `\r`. After a `//` comment the reader of the address then stopped before the CR, and a real address was listed as
 * one that is not an address. The file is read by its lines whether a line ends in LF or in CR LF.
 *
 * The rule said "no character a reader cannot see" and passed twelve more: four C0 controls, two C1 controls, the
 * combining grapheme joiner, three Hangul fillers and the blank Braille pattern. It refuses them, in B.3 and in the
 * `ADDRESS` of K.2, which is the same text.
 *
 * And a reading that asked whether the check printed `OK` was content with `OK.` at the start of its output. It holds
 * the whole sentence now.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
// The scratch folders go inside the repository, in a folder git ignores, so that they find the installed packages.
// Each is a new folder, and each is removed after the tests.
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx vitest" runs when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const FOLDERS: string[] = [];

// What the plan gives, by heading.

type Pieces = {
  b2: Block;
  b3: Block;
  b5: Block;
  /** The table of controls of Task 3.4. */
  controls: string[][];
  g5: Part;
  k1: Part;
  checkSite: Block;
  /** The test file Task 1.12 gives. */
  checksTest: Block;
};

/** The first TypeScript block under a heading: a file the plan gives in full, as plan-appendix-b.test.ts finds them. */
function fileOf(plan: Plan, heading: RegExp): Block {
  const found = blocks(section(plan, heading)).find((one) => one.lang === 'ts');
  if (!found) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  return found;
}

function pieces(plan: Plan): Pieces {
  return {
    b2: fileOf(plan, /^### B\.2 /),
    b3: fileOf(plan, /^### B\.3 /),
    b5: fileOf(plan, /^### B\.5 /),
    controls: table(section(plan, /^### Task 3\.4: /), /^\| Rule type \| Control \|/),
    g5: section(plan, /^### G\.5 /),
    k1: section(plan, /^### K\.1 /),
    checkSite: block(plan, /^### K\.2 /, /^`src\/site\/generator\/check-site\.mjs`/),
    checksTest: fileOf(plan, /^### Task 1\.12: /),
  };
}

/**
 * The values that are not an address: the six issue #76 ran through validateContent, and the five of issue #93 that
 * the rule let through (a `mailto:` in front, and a character a reader cannot see). What is wrong with each.
 */
const TYPOS: [what: string, address: string][] = [
  ['no dot after the @', 'jo@example'],
  ['a dot typed twice', 'hello@northside..com'],
  ['a space where the @ is', 'hello at northside.com'],
  ['two addresses', 'a@b.com, c@d.com'],
  ['no @ at all', 'northside.example'],
  ['the crafted value of #70', '" + (globalThis.x = 1, "") + "'],
  ['a `mailto:` before the address', 'mailto:hello@northside.example'],
  ['a zero-width space inside the domain', 'hello@northside\u200b.example'],
  ['a soft hyphen inside the domain', 'hello@northside\u00adexample.com'],
  ['a zero-width space after the address', 'hello@northside.example\u200b'],
  ['a right-to-left mark before the address', '\u200fhello@northside.example'],
];

/**
 * The twelve characters of issue #117, which the rule let through after #93: four C0 controls, two C1 controls, the
 * combining grapheme joiner, three Hangul fillers and the blank Braille pattern. The same twelve are in the list of
 * content-email-address.test.ts. They are typed by hand into the line of `site.config.js` as they are: the generator
 * escapes a control character when it writes a value, and the backslash of that escape is refused for its own reason,
 * so the rule itself is asked only by the character as it is.
 */
const UNSEEN: [what: string, address: string][] = [
  ['a C0 control before the address, U+0000', '\u0000hello@northside.example'],
  ['a C0 control inside the local part, U+0001', 'hello\u0001@northside.example'],
  ['a C0 control inside the domain, U+001B', 'hello@northside\u001b.example'],
  ['a C0 control after the address, U+007F', 'hello@northside.example\u007f'],
  ['a C1 control before the address, U+0085', '\u0085hello@northside.example'],
  ['a C1 control inside the domain, U+009F', 'hello@northside\u009f.example'],
  ['the combining grapheme joiner, U+034F, after the address', 'hello@northside.example\u034f'],
  ['a Hangul choseong filler, U+115F, before the address', '\u115fhello@northside.example'],
  ['a Hangul jungseong filler, U+1160, inside the domain', 'hello@northside\u1160.example'],
  ['a Hangul filler, U+3164, after the address', 'hello@northside.example\u3164'],
  ['a halfwidth Hangul filler, U+FFA0, inside the local part', 'hello\uffa0@northside.example'],
  ['the blank Braille pattern, U+2800, after the address', 'hello@northside.example\u2800'],
];

/** A text as a report shows it: as JSON, with each character a reader cannot see written as its code. */
const shown = (text: string): string =>
  JSON.stringify(text).replace(/[\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu, (unseen) => `\\u{${unseen.codePointAt(0)!.toString(16).toUpperCase()}}`);

/** The words the plan uses for such an address, wherever it says it: the check, its tests, the README and K.1. */
const NOT_AN_ADDRESS = /address that is not an address/;

// The readings. Each returns what is wrong, as a report says it. Nothing wrong gives an empty list.

/** B.2 and B.3: the address is an email field, and the validation has a rule for it. */
function theRuleOfTheBuilder(plan: Plan): string[] {
  const { b2, b3 } = pieces(plan);
  const wrong: string[] = [];
  const types = b2.body.findIndex((line) => /^export type FieldType = /.test(line));
  if (types === -1) wrong.push('B.2 of the plan has no line that gives the types of a field.');
  else if (!/'email'/.test(b2.body[types]!)) wrong.push(`B.2: the types of a field have no "email". ${inBlock(b2, types)}`);
  const rule = b2.body.findIndex((line) => /^ {2}f\('email', /.test(line));
  if (rule === -1) {
    wrong.push('B.2 of the plan has no rule for `email`.');
  } else if (!/^ {2}f\('email', 'fact', 'email', 'Email', \{/.test(b2.body[rule]!) || /required/.test(b2.body[rule]!)) {
    wrong.push(`B.2: the address is not an email field that stays optional. ${inBlock(b2, rule)}`);
  }
  if (!b3.body.some((line) => /BAD_FORMAT.*is one email address\./.test(line))) {
    wrong.push('B.3 of the plan has no rule that reports an address that is not an address.');
  }
  return wrong;
}

// B.5: the wording the plan builds.

const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The limit of the address, as the rule of B.2 gives it. */
const LIMIT = 120;

const DESIGN: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [{ id: 'header', type: 'header', layout: 1 }],
};

// The test that runs in a scratch folder. It has no template literal of its own, so it can sit inside one. It prints
// what B.5 gives for the address at each size, as "EMAIL <size> <value as JSON>".
const B5_TEST = 'tests/unit/the-address.test.ts';
const B5_TEST_SOURCE = `
import { it } from 'vitest';
import type { Design } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { FixtureSize } from '../../src/site/spec/fixtures';

const SIZES: FixtureSize[] = ['default', 'long', 'min', 'many'];
const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'header', type: 'header', layout: 1 }] };

it('prints what B.5 gives for the address at each size', () => {
  for (const size of SIZES) console.log('EMAIL ' + size + ' ' + JSON.stringify(buildFixtureContent(design, size).site.email));
});
`;

type Ran = { status: number | null; stdout: string; stderr: string };

/** Runs Node in a folder, with LF line endings on every system and no colour, because the output is read. */
function run(args: string[], cwd: string): Ran {
  // What this runner tells its own workers is not for the runner that runs inside it.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  const child = spawnSync(process.execPath, args, { cwd, env: { ...env, NO_COLOR: '1' }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

/** A new scratch folder, removed after the tests. */
function newScratch(): string {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-email-'));
  FOLDERS.push(folder);
  return folder;
}

const write = (folder: string, path: string, data: string): void => {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), data);
};

/** What a run printed, cut to its last 1500 characters: a report on a failure, not a flood. */
const tail = (ran: Ran): string => (ran.stdout + ran.stderr).slice(-1500).trim();

/** What B.5 gives for the address at each size, as the plan's own code builds it, and how that run went. */
function whatB5Gives(plan: Plan): { given: Map<Size, string | undefined>; ran: Ran } {
  const { b2, b5 } = pieces(plan);
  const folder = newScratch();
  // B.5 reads one file when it runs: the rules of B.2.
  write(folder, 'src/site/spec/schema.ts', `${b2.body.join('\n')}\n`);
  write(folder, 'src/site/spec/fixtures.ts', `${b5.body.join('\n')}\n`);
  write(folder, 'vitest.config.ts', readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'));
  write(folder, B5_TEST, B5_TEST_SOURCE);
  const ran = run([VITEST, 'run', B5_TEST, '--reporter=verbose'], folder);
  const given = new Map<Size, string | undefined>();
  // JSON.stringify prints "undefined" for a field that is left out.
  for (const [, size, value] of ran.stdout.matchAll(/^EMAIL (\w+) (.+)$/gm)) {
    given.set(size as Size, value === 'undefined' ? undefined : JSON.parse(value!));
  }
  return { given, ran };
}

/** B.5: `valueFor` has a case for `email`, so the wording holds an address that passes at every size. */
function theWordingOfB5(plan: Plan): string[] {
  const { b5 } = pieces(plan);
  const wrong: string[] = [];
  const start = b5.body.findIndex((line) => /^function valueFor\(/.test(line));
  if (start === -1) {
    wrong.push('B.5 of the plan has no `valueFor`.');
  } else {
    const end = b5.body.findIndex((line, at) => at > start && line === '}');
    const inside = b5.body.slice(start, end + 1);
    if (!inside.some((line) => /^\s+case 'email':$/.test(line))) {
      const on = b5.body.findIndex((line, at) => at >= start && /^\s+switch \(rule\.type\) \{$/.test(line));
      wrong.push(`B.5: valueFor has no case for \`email\`. ${on === -1 ? `plan.md line ${b5.line + start}: ${b5.body[start]!.trim()}` : inBlock(b5, on)}`);
    }
  }

  const { given, ran } = whatB5Gives(plan);
  if (SIZES.some((size) => !given.has(size))) {
    wrong.push(`B.5 did not run in a scratch folder, so what it gives for the address is not known:\n${tail(ran)}`);
    return wrong;
  }

  for (const size of SIZES) {
    const value = given.get(size);
    if (value === undefined) {
      // The address is optional, so the size that keeps only what is required leaves it out.
      if (size !== 'min') wrong.push(`B.5 gives no address at size ${size}, where every field is filled.`);
      continue;
    }
    if (size === 'min') wrong.push(`B.5 gives ${JSON.stringify(value)} at size ${size}, where an optional field is left out.`);
    // The validation of the repository is the rule of B.3: Appendix B gives the files the repository has.
    const reported = validateContent({ site: { businessName: 'Northside', email: value }, sections: {} }, DESIGN)
      .filter((issue) => issue.path === 'email')
      .map((issue) => `${issue.code}: ${issue.message}`);
    if (reported.length > 0) wrong.push(`B.5 gives ${JSON.stringify(value)} for site.email at size ${size}, and B.3 reports it: ${reported.join(' ')}`);
  }
  // B.5 says of itself: a size fills a rule up to its limit and never past it.
  const long = given.get('long');
  if (long !== undefined && long.length !== LIMIT) {
    wrong.push(`B.5 gives an address of ${long.length} characters at size long. A size fills a rule up to its limit, which is ${LIMIT} for the address.`);
  }
  return wrong;
}

// Task 3.4: the control.

/** Task 3.4: the table of controls has a row for `email`. */
function theControl(plan: Plan): string[] {
  const { controls } = pieces(plan);
  const row = controls.find((cells) => cells[0] === '`email`');
  if (!row) return [`Task 3.4's table of controls has no row for \`email\`. Its rows: ${controls.map((cells) => cells[0]).join(', ')}.`];
  const wrong: string[] = [];
  if (!/one-line input/.test(row[1] ?? '')) wrong.push(`The row of Task 3.4 for \`email\` does not say it is a one-line input: ${row.join(' | ')}`);
  if (!/type="email"/.test(row[1] ?? '')) wrong.push(`The row of Task 3.4 for \`email\` does not give type="email": ${row.join(' | ')}`);
  return wrong;
}

// K.2: `check-site.mjs`.

/** The template of `site.config.js`, as G.3 gives it, line by line: the block whose line above names the template's file. */
const templateOfSiteConfig = (plan: Plan): string[] => block(plan, /^### G\.3 /, /`src\/site\/generator\/config\/site\.config\.js\.template`/).body;

/**
 * Every blank of the template of G.3 but the two of the address, filled as `fillSiteConfig` of G.2 fills a value the
 * client gave: a string of JavaScript, quotes and all. The marker of a value that is set is the empty string.
 */
const FILLED: Record<string, string> = {
  businessName: '"Northside Home Services"',
  tagline: '"A hand around the home."',
  phone: '"416 555 0134"',
  websiteMarker: '',
  website: '"https://northside.example/"',
  timeZoneMarker: '',
  timeZone: '"America/Toronto"',
};

/**
 * `site.config.js` as a download holds it when the client gave every value: the template of G.3, read from the plan
 * and written nowhere here, with its blanks filled. The two blanks of the address are set from what is given: the line
 * the address is written on, and the line above it, which holds the `SAMPLE` marker when the address is not set.
 * `undefined` for the line leaves the file with no line for the address at all.
 *
 * Until #93 the header of the template was left out here, on purpose: its third line carried the word `SAMPLE`, and
 * the check lists every line with that word. So the check could not print `OK` on a file written from the template
 * with every value set, and leaving the line out kept this file from seeing it.
 *
 * Since #117 `typed` gives other values as the client typed them, each a string of JavaScript: a name that holds the
 * word `SAMPLE` is one.
 */
function siteConfig(
  plan: Plan,
  emailLine: string | undefined,
  lineAbove = '    ',
  typed: Partial<Record<keyof typeof FILLED, string>> = {},
): string {
  const template = templateOfSiteConfig(plan);
  const marker = template.findIndex((line) => /^\s*\{\{emailMarker\}\}$/.test(line));
  const email = template.findIndex((line) => /^\s*email: \{\{email\}\},?$/.test(line));
  if (marker === -1 || email !== marker + 1) throw new Error('The template of G.3 has no marker line above its line for the address.');
  const values = { ...FILLED, ...typed };
  return template
    .flatMap((line, at) => (at === marker ? (emailLine === undefined ? [] : [lineAbove, emailLine]) : at === email ? [] : [line]))
    .map((line) => line.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => (key in values ? values[key]! : whole)))
    .concat('')
    .join('\n');
}

/** The line a text is on in a file, counted from 1. */
const lineOf = (text: string, part: string): number => text.slice(0, text.indexOf(part)).split('\n').length;

/** A file as a checkout by Git for Windows writes it (`core.autocrlf=true`): every line ends in CR LF. */
const withCrLf = (text: string): string => text.replaceAll('\n', '\r\n');

/** The faults a run of `check-site.mjs` lists, as its "- …" lines. */
const listed = (ran: Ran): string[] => ran.stdout.split('\n').filter((line) => line.startsWith('- '));

/** A row `check-site.mjs` lists: what is wrong, where it is, and the line or the file it names. */
type Row = { what: string; where: string; detail: string };

/** The rows a run lists. The check prints each on three lines: "- what", then where, then the detail, indented. */
const rowsOf = (ran: Ran): Row[] =>
  [...ran.stdout.matchAll(/^- (.+)\n {4}(.+)\n {4}(.*)$/gm)].map(([, what, where, detail]) => ({ what: what!, where: where!, detail: detail! }));

/** The words a `SAMPLE` marker in `site.config.js` is listed under. */
const NOT_SET = 'a business detail that is not set';
/** The words a `SAMPLE` comment in `src/emails.js` is listed under. */
const EXAMPLE_WORDING = 'email wording that is still an example';

/** What the check prints when nothing is left to fix: the whole sentence, as the block of K.2 writes it. */
const OK = 'OK. Nothing is left to fix before launch.';

/** The marker of G.3 for the address, as `fillSiteConfig` writes it. */
const MARKER = '    // SAMPLE: not set. Type the email address enquiries should go to.';

/** `src/emails.js` of a download, as the reference endpoint keeps it, with the closing line of the visitor's email written in as the generator writes it (G.6): a string of JavaScript. `more` are lines put after it. */
function emailsWith(closing: string, more: string[] = []): string {
  const reference = REFERENCE_WORKER['src/emails.js'];
  if (reference === undefined || !reference.includes('{{successText}}')) throw new Error('The reference endpoint keeps no src/emails.js with a blank for the closing line.');
  return `${reference.replace('{{successText}}', () => JSON.stringify(closing))}\n${more.join('\n')}\n`;
}

/**
 * Lines of `src/emails.js` with the word inside a typed value, each after something that could be taken for the start
 * of a comment: a web address inside the value, a `//` inside the value, an escaped quote, and a template literal.
 */
const WORD_INSIDE_A_VALUE = [
  'const WHERE = "Book at https://northside.example/ and ask for a SAMPLE";',
  'const ASKED = "Type \\"hi\\" and ask for // SAMPLE";',
  'const LINK = `<a href="https://northside.example/">a SAMPLE</a>`;',
];

/** What a run of the check is given besides the line of the address. */
type Given = {
  /** The `src/emails.js` of the same site. */
  emails?: string;
  /** How `site.config.js` is written. */
  written?: (config: string) => string;
};

/** Runs the plan's `check-site.mjs` on a folder that holds the given `site.config.js`, and its `src/emails.js` when there is one. */
function checkSiteOn(plan: Plan, config: string, emails?: string): Ran {
  const { checkSite } = pieces(plan);
  const folder = newScratch();
  write(folder, 'check-site.mjs', `${checkSite.body.join('\n')}\n`);
  write(folder, 'site.config.js', config);
  if (emails !== undefined) write(folder, 'src/emails.js', emails);
  return run(['check-site.mjs'], folder);
}

/** K.2: the check lists the address on this line of `site.config.js` as an address that is not an address, names the line it is on, and exits 1 while it remains. */
function mustList(plan: Plan, wrong: string[], emailLine: string, what: string, given: Given = {}): void {
  const config = (given.written ?? ((text: string): string => text))(siteConfig(plan, emailLine));
  const where = `site.config.js:${lineOf(config, emailLine)}`;
  const ran = checkSiteOn(plan, config, given.emails);
  // It is listed under the words every list of faults uses, and on the line it is on: a row somewhere else is not it.
  const isListed = ran.status === 1 && rowsOf(ran).some((row) => row.where === where && NOT_AN_ADDRESS.test(row.what));
  if (!isListed) {
    wrong.push(`${where}, ${shown(emailLine.trim())} (${what}): check-site.mjs of K.2 exits ${ran.status} and prints ${JSON.stringify(ran.stdout.trim())}.`);
  }
}

/** K.2: the check passes on this `site.config.js`: it prints the whole sentence of `OK`, and nothing else, and exits 0. */
function mustPass(plan: Plan, wrong: string[], config: string, what: string, given: Given = {}): void {
  const ran = checkSiteOn(plan, (given.written ?? ((text: string): string => text))(config), given.emails);
  // The whole sentence: "OK." at the start of an output that goes on to list faults is no pass.
  if (ran.status !== 0 || ran.stdout.trim() !== OK) {
    wrong.push(`On ${what}, check-site.mjs of K.2 exits ${ran.status} and prints ${JSON.stringify(ran.stdout.trim())}. It must print OK and exit 0.`);
  }
}

/**
 * K.2: the check lists the address once as "a business detail that is not set", and exits 1. `onTheRow` says which row
 * is the address's, so that another row with the same words is not taken for it.
 */
function mustListNotSet(plan: Plan, wrong: string[], config: string, what: string, onTheRow: (row: Row) => boolean): void {
  const ran = checkSiteOn(plan, config);
  const rows = rowsOf(ran).filter((row) => row.what === NOT_SET);
  const isListed = ran.status === 1 && rows.length === 1 && onTheRow(rows[0]!);
  if (!isListed) {
    wrong.push(
      `On ${what}, check-site.mjs of K.2 exits ${ran.status} and lists ${JSON.stringify(rowsOf(ran))}. `
        + `It must list it once, as "${NOT_SET}", on the row that names the address, and exit 1.`,
    );
  }
}

/** K.2: `check-site.mjs` lists an address that is not an address, with the line it is on, and exits 1 while it remains. */
function theCheckOfTheDownload(plan: Plan): string[] {
  const wrong: string[] = [];
  for (const [what, address] of TYPOS) mustList(plan, wrong, `    email: ${JSON.stringify(address)},`, what);
  // The twelve characters of #117, each typed by hand into the line as it is.
  for (const [what, address] of UNSEEN) mustList(plan, wrong, `    email: '${address}',`, what);
  // The crafted value of #70 in the file, as the template writes a value today, and as #70 asks for it to be written.
  mustList(plan, wrong, '    email: "" + (globalThis.x = 1, "") + "",', 'the crafted value of #70, written as it was typed');
  mustList(plan, wrong, `    email: ${JSON.stringify('" + (globalThis.x = 1, "") + "')},`, 'the crafted value of #70, written with JSON.stringify');
  return wrong;
}

/**
 * K.2: the line of `email:` is read whatever quote its value is in. A reader that wants double quotes prints `OK` for
 * a line typed by hand in single quotes, whatever stands in it.
 */
function theLineInSingleQuotes(plan: Plan): string[] {
  const wrong: string[] = [];
  mustList(plan, wrong, "    email: 'jo@example',", 'in single quotes');
  mustPass(plan, wrong, siteConfig(plan, "    email: 'hello@northside.example',"), 'a real address in single quotes');
  return wrong;
}

/**
 * K.2: the line of `email:` is read with a comma or not, and with a `//` comment after the value or not. A reader that
 * wants a double quote and then a comma or the end of the line prints `OK` for a comment after a value that is wrong.
 */
function theCommaAndTheComment(plan: Plan): string[] {
  const wrong: string[] = [];
  mustList(plan, wrong, '    email: "jo@example",', 'with a comma');
  mustList(plan, wrong, '    email: "jo@example"', 'with no comma');
  mustList(plan, wrong, '    email: "jo@example", // the owner', 'with a comment after the value');
  mustPass(plan, wrong, siteConfig(plan, '    email: "hello@northside.example"'), 'a real address with no comma');
  mustPass(plan, wrong, siteConfig(plan, '    email: "hello@northside.example", // the owner'), 'a real address with a comment after it');
  return wrong;
}

/**
 * K.2: the line is read where a hand may have left it, with a tab before the key and with a tab after the comma. The
 * reader was written again for #93: this is what it must not lose. A line that ends in CR is `theFileWithCrLf`.
 */
function theLineEndings(plan: Plan): string[] {
  const wrong: string[] = [];
  mustList(plan, wrong, '\temail: "jo@example",', 'a tab before the key');
  mustList(plan, wrong, '    email: "jo@example",\t', 'a tab after the comma');
  mustPass(plan, wrong, siteConfig(plan, '\temail: "hello@northside.example",'), 'a real address with a tab before the key');
  mustPass(plan, wrong, siteConfig(plan, '    email: "hello@northside.example",\t'), 'a real address with a tab after the comma');
  return wrong;
}

/**
 * Issue #117. K.2: the word `SAMPLE` inside a value a visitor typed is no marker. A marker is a `//` comment that
 * holds the word, as G.3 writes it. Nothing holds a business back from a name "SAMPLE Studio", from a tagline that
 * offers a free sample, or from a closing line that says so, and each is written into its file as it was typed. A
 * check that lists every line with the word lists a real site for ever, and the README's step 3 says the check must
 * print `OK` before anything else is done.
 */
function theWordInsideAValue(plan: Plan): string[] {
  const wrong: string[] = [];
  const email = '    email: "hello@northside.example",';
  const name = '"SAMPLE Studio"';
  const tagline = '"CALL TODAY FOR A FREE SAMPLE"';
  mustPass(plan, wrong, siteConfig(plan, email, '    ', { businessName: name }), 'a name that holds SAMPLE');
  mustPass(plan, wrong, siteConfig(plan, email, '    ', { tagline }), 'a tagline that holds SAMPLE');
  mustPass(plan, wrong, siteConfig(plan, email), 'a closing line that holds SAMPLE', { emails: emailsWith('Thanks! Your free SAMPLE is on its way.') });
  mustPass(plan, wrong, siteConfig(plan, email), 'values of src/emails.js that hold SAMPLE after a quote, a // or a web address', {
    emails: emailsWith('Thanks. We have your request.', WORD_INSIDE_A_VALUE),
  });
  // All three, as one business may type them.
  mustPass(plan, wrong, siteConfig(plan, email, '    ', { businessName: name, tagline }), 'a name and a tagline that hold SAMPLE', {
    emails: emailsWith('Thanks! Your free SAMPLE is on its way.', WORD_INSIDE_A_VALUE),
  });
  return wrong;
}

/**
 * Issue #117. K.2: the marker alone is listed, once. With the word typed into other values of the same files, the
 * marker of G.3 above an empty address is the one thing `site.config.js` lists, and a `SAMPLE` comment is the one thing
 * `src/emails.js` lists. An empty address whose line above holds the word inside a value, and no marker, is listed as
 * not set like any other: the line above is asked for a marker, and not for the word.
 */
function theMarkerAlone(plan: Plan): string[] {
  const wrong: string[] = [];
  const notSet = siteConfig(plan, '    email: "",', MARKER, { businessName: '"SAMPLE Studio"', tagline: '"CALL TODAY FOR A FREE SAMPLE"' });
  mustListNotSet(plan, wrong, notSet, 'an address that is not set, in a file whose name and tagline hold SAMPLE', (row) => row.detail === MARKER.trim());
  const emails = emailsWith('Thanks! Your free SAMPLE is on its way.', ['// SAMPLE: the closing line still shows its example']);
  const ran = checkSiteOn(plan, siteConfig(plan, '    email: "hello@northside.example",'), emails);
  const rows = rowsOf(ran).filter((row) => row.what === EXAMPLE_WORDING);
  if (ran.status !== 1 || rows.length !== 1 || rows[0]!.where !== `src/emails.js:${lineOf(emails, '// SAMPLE')}`) {
    wrong.push(
      `On a SAMPLE comment in src/emails.js, with the word typed into the closing line, check-site.mjs of K.2 exits ${ran.status} and lists ${JSON.stringify(rowsOf(ran))}. `
        + `It must list the comment once, as "${EXAMPLE_WORDING}", and exit 1.`,
    );
  }
  const handTyped = siteConfig(plan, '    email: "",', '    name: "SAMPLE Studio",');
  mustListNotSet(plan, wrong, handTyped, 'an empty address whose line above holds SAMPLE inside a value', (row) => row.where === `site.config.js:${lineOf(handTyped, '    email: "",')}`);
  return wrong;
}

/**
 * Issue #117. K.2: a file with CR LF is read as one with LF, as a checkout by Git for Windows writes it
 * (`core.autocrlf=true`), and both ways to go live go through a Git repository. With nothing after the value the
 * reader's `\s*` took the CR. After a `//` comment `.` stopped before it, and a real address was listed as an address
 * that is not an address.
 */
function theFileWithCrLf(plan: Plan): string[] {
  const wrong: string[] = [];
  const real = '    email: "hello@northside.example",';
  mustPass(plan, wrong, withCrLf(siteConfig(plan, real)), 'a real address in a file with CR LF');
  mustPass(plan, wrong, withCrLf(siteConfig(plan, `${real} // the owner`)), 'a real address with a comment after it, in a file with CR LF');
  mustPass(plan, wrong, withCrLf(siteConfig(plan, real, '    ', { businessName: '"SAMPLE Studio"' })), 'a name that holds SAMPLE, in a file with CR LF');
  mustPass(plan, wrong, withCrLf(siteConfig(plan, real)), 'a closing line that holds SAMPLE, in a file with CR LF', {
    emails: withCrLf(emailsWith('Thanks! Your free SAMPLE is on its way.')),
  });
  mustList(plan, wrong, '    email: "jo@example", // the owner', 'an address that is not one, with a comment after it, in a file with CR LF', { written: withCrLf });
  mustList(plan, wrong, "    email: 'jo@example',", 'an address that is not one, in single quotes, in a file with CR LF', { written: withCrLf });
  // The marker, in a file with CR LF, is listed once.
  const notSet = checkSiteOn(plan, withCrLf(siteConfig(plan, '    email: "",', MARKER)));
  if (notSet.status !== 1 || listed(notSet).join() !== `- ${NOT_SET}`) {
    wrong.push(`On an address that is not set, in a file with CR LF, check-site.mjs of K.2 exits ${notSet.status} and lists ${JSON.stringify(listed(notSet))}. It must list the marker once and exit 1.`);
  }
  return wrong;
}

/**
 * K.2: an address that is empty is listed as "a business detail that is not set" when no `SAMPLE` marker is on the line
 * above it. As the plan writes the file, the marker is what lists it. With the marker gone, nothing else did.
 */
function theEmptyAddressWithNoMarker(plan: Plan): string[] {
  const wrong: string[] = [];
  for (const [quotes, emailLine] of [['in double quotes', '    email: "",'], ['in single quotes', "    email: '',"]] as const) {
    const config = siteConfig(plan, emailLine, '    ');
    const where = `site.config.js:${lineOf(config, emailLine)}`;
    mustListNotSet(plan, wrong, config, `an empty address with no marker above it, ${quotes}`, (row) => row.where === where);
  }
  return wrong;
}

/** K.2: a file with no line for `email` is listed the same way. The address is not set, and nothing else in the file says so. */
function noLineForTheAddress(plan: Plan): string[] {
  const wrong: string[] = [];
  mustListNotSet(plan, wrong, siteConfig(plan, undefined), 'a file with no line for `email`', (row) => /\bemail\b/.test(`${row.where} ${row.detail}`));
  return wrong;
}

/** What `check-site.mjs` must keep doing: a real address is `OK`, the whole sentence, and an address that is not set is listed once. */
function theCheckAsItIs(plan: Plan): string[] {
  const wrong: string[] = [];
  // The file is the template of G.3 with every value set, as a download holds it. So this asks too that the check lists nothing in the template's own header.
  const ok = checkSiteOn(plan, siteConfig(plan, '    email: "hello@northside.example",'));
  if (ok.status !== 0 || ok.stdout.trim() !== OK) {
    wrong.push(`On a real address, check-site.mjs of K.2 exits ${ok.status} and prints ${JSON.stringify(ok.stdout.trim())}. It must print OK and exit 0.`);
  }
  const notSet = checkSiteOn(plan, siteConfig(plan, '    email: "",', MARKER));
  if (notSet.status !== 1 || listed(notSet).join() !== '- a business detail that is not set') {
    wrong.push(
      `On an address that is not set, check-site.mjs of K.2 exits ${notSet.status} and lists ${JSON.stringify(listed(notSet))}. `
        + 'It must list the marker once, as "a business detail that is not set", and exit 1.',
    );
  }
  return wrong;
}

/**
 * The pattern a line of the plan gives to a name, as one text: the regular expression from its first slash to its
 * last, with its flags. Undefined when the line is not one.
 */
const patternOn = (line: string): string | undefined => /^const [A-Z_]+ = (\/.*\/[a-z]*);$/.exec(line)?.[1];

/**
 * K.2 and B.3: `ADDRESS` of the check is the pattern of `EMAIL_RE` of the builder, flags and all. K.2 says that the two
 * change together, because the script runs with Node and nothing else and cannot import the rule. Until #93 only that
 * sentence kept it true.
 */
function theSamePattern(plan: Plan): string[] {
  const { b3, checkSite } = pieces(plan);
  const inB3 = b3.body.findIndex((line) => line.startsWith('const EMAIL_RE = '));
  const inK2 = checkSite.body.findIndex((line) => line.startsWith('const ADDRESS = '));
  if (inB3 === -1) return ['B.3 of the plan has no `EMAIL_RE`.'];
  if (inK2 === -1) return ['K.2 of the plan has no `ADDRESS`.'];
  const rule = patternOn(b3.body[inB3]!);
  const again = patternOn(checkSite.body[inK2]!);
  if (rule === undefined) return [`B.3: EMAIL_RE is not one regular expression, with its flags. ${inBlock(b3, inB3)}`];
  if (again === undefined) return [`K.2: ADDRESS is not one regular expression, with its flags. ${inBlock(checkSite, inK2)}`];
  return rule === again ? [] : [`K.2: ADDRESS is not the pattern of EMAIL_RE in B.3, so the two no longer change together. ${inBlock(checkSite, inK2)}`];
}

// Task 1.12: the tests of the check.

/** The line of a test of a test file the plan gives, as `testsOf` names it. */
const lineOfTest = (file: Block, test: { name: string }): number => file.body.findIndex((line) => line.trim() === test.name);

/** Task 1.12: its test of `check-site.mjs` plants a wrong address in `site.config.js`, and expects the check to list it. */
function theTestOfTheCheck(plan: Plan): string[] {
  const { checksTest } = pieces(plan);
  const tests = testsOf(checksTest);
  const group = checksTest.body.findIndex((line) => /^describe\('check-site\.mjs', \(\) => \{$/.test(line));
  if (group === -1) return ["Task 1.12's tests/generated/checks.test.ts has no tests of check-site.mjs."];
  // The tests under "describe('check-site.mjs'". The test whose lines name the file and the address on it plants the fault.
  const inTheGroup = tests.filter((one) => lineOfTest(checksTest, one) > group);
  const planted = inTheGroup.find(
    (one) => one.lines.some((line) => /site\.config\.js/.test(line)) && one.lines.some((line) => /email/.test(line)),
  );
  if (!planted) {
    return [
      "Task 1.12's tests/generated/checks.test.ts has no test of check-site.mjs that plants a wrong address in site.config.js. "
        + `Its tests of check-site.mjs: ${inTheGroup.map((one) => one.name).join(' ')}`,
    ];
  }
  const wrong: string[] = [];
  const at = lineOfTest(checksTest, planted);
  if (!planted.lines.some((line) => /\.status\)\.toBe\(1\)/.test(line))) {
    wrong.push(`The test that plants a wrong address does not expect check-site.mjs to exit 1. ${inBlock(checksTest, at)}`);
  }
  if (!planted.lines.some((line) => NOT_AN_ADDRESS.test(line))) {
    wrong.push(`The test that plants a wrong address does not expect check-site.mjs to name it. ${inBlock(checksTest, at)}`);
  }
  // The line it is on, as the test's own text asks for it: "site.config.js:12", or a pattern that reads a number there.
  if (!/site\\?\.config\\?\.js:(\\d\+|\d+)/.test(planted.lines.join('\n'))) {
    wrong.push(`The test that plants a wrong address does not expect check-site.mjs to name the line it is on. ${inBlock(checksTest, at)}`);
  }
  return wrong;
}

/**
 * Task 1.12: its tests of `check-site.mjs` plant what a hand typed after the download: a line in single quotes, a
 * comment after the value, and the line for the address deleted. Each must be listed, and a line in single quotes
 * with a real address must pass. The reading is on the test whose lines hold a line in single quotes.
 */
function theTestOfTheHandTypedLines(plan: Plan): string[] {
  const { checksTest } = pieces(plan);
  const tests = testsOf(checksTest);
  const group = checksTest.body.findIndex((line) => /^describe\('check-site\.mjs', \(\) => \{$/.test(line));
  if (group === -1) return ["Task 1.12's tests/generated/checks.test.ts has no tests of check-site.mjs."];
  const inTheGroup = tests.filter((one) => lineOfTest(checksTest, one) > group);
  const typed = inTheGroup.find((one) => one.lines.some((line) => /email: '[^']+@/.test(line)));
  if (!typed) {
    return [
      "Task 1.12's tests/generated/checks.test.ts has no test of check-site.mjs with a line for the address in single quotes. "
        + `Its tests of check-site.mjs: ${inTheGroup.map((one) => one.name).join(' ')}`,
    ];
  }
  const at = lineOfTest(checksTest, typed);
  const body = typed.lines.join('\n');
  const wrong: string[] = [];
  const needs: [need: RegExp, what: string][] = [
    [/\/\/ the owner/, 'a comment after the value'],
    [/email: "\[\^"\]\*",\\n\/, ''/, 'the line for the address deleted'],
    [/\.status\)[^\n]*\.toBe\(1\)/, 'the check to exit 1'],
    [/address that is not an address/, 'the check to name an address that is not an address'],
    [/business detail that is not set/, 'the check to name a business detail that is not set'],
    [/\.status\)\.toBe\(0\)/, 'the check to pass on a real address in single quotes'],
  ];
  for (const [need, what] of needs) {
    if (!need.test(body)) wrong.push(`The test of Task 1.12 with a line in single quotes does not expect ${what}. ${inBlock(checksTest, at)}`);
  }
  return wrong;
}

/**
 * Task 1.12, after #117: its tests of `check-site.mjs` plant the word SAMPLE into a typed name, a tagline and a closing
 * line, and expect the check to pass and to list the marker alone, once; and they write `site.config.js` with CR LF,
 * with a comment after the address and without, and expect the check to read it as one with LF.
 */
function theTestOfTheTypedWord(plan: Plan): string[] {
  const { checksTest } = pieces(plan);
  const tests = testsOf(checksTest);
  const group = checksTest.body.findIndex((line) => /^describe\('check-site\.mjs', \(\) => \{$/.test(line));
  if (group === -1) return ["Task 1.12's tests/generated/checks.test.ts has no tests of check-site.mjs."];
  const inTheGroup = tests.filter((one) => lineOfTest(checksTest, one) > group);
  const wrong: string[] = [];
  const wholeSentence = new RegExp(OK.replaceAll('.', String.raw`\.`));
  /** What the test that holds `found` must expect. A test that is not there is reported by the words given for it. */
  const mustExpect = (found: (typeof inTheGroup)[number] | undefined, missing: string, needs: [need: RegExp, what: string][]): void => {
    if (!found) {
      wrong.push(`${missing} Its tests of check-site.mjs: ${inTheGroup.map((one) => one.name).join(' ')}`);
      return;
    }
    const body = found.lines.join('\n');
    for (const [need, what] of needs) {
      if (!need.test(body)) wrong.push(`The test of Task 1.12 ${found.name} does not expect ${what}. ${inBlock(checksTest, lineOfTest(checksTest, found))}`);
    }
  };
  mustExpect(
    inTheGroup.find((one) => one.lines.some((line) => /SAMPLE Studio/.test(line))),
    "Task 1.12's tests/generated/checks.test.ts has no test of check-site.mjs with SAMPLE typed into the business's name.",
    [
      [/CALL TODAY FOR A FREE SAMPLE/, 'the word typed into the tagline'],
      [/free SAMPLE/, 'the word typed into the closing line'],
      [/successText/, 'the closing line to be the content’s own, which G.6 writes into src/emails.js'],
      [/examples: undefined/, 'a site with nothing else to fix'],
      [/\.status\)\.toBe\(0\)/, 'the check to pass'],
      [wholeSentence, 'the whole sentence of OK'],
      [/Fix these 1 things/, 'the marker alone to be listed, once'],
      [/business detail that is not set/, 'the marker to be named a business detail that is not set'],
    ],
  );
  mustExpect(
    inTheGroup.find((one) => one.lines.some((line) => /\\r\\n/.test(line))),
    "Task 1.12's tests/generated/checks.test.ts has no test of check-site.mjs that writes a file with CR LF.",
    [
      [/site\.config\.js/, 'the file with CR LF to be site.config.js'],
      [/\/\/ the owner/, 'a comment after the address'],
      [/\.status\)\.toBe\(0\)/, 'the check to pass'],
      [wholeSentence, 'the whole sentence of OK'],
      [/\.status\)\.toBe\(1\)/, 'a wrong address, with a comment after it, to be listed'],
      [/address that is not an address/, 'a wrong address to be named an address that is not an address'],
    ],
  );
  return wrong;
}

/** Task 1.12: an address that is not an address is one of its planted faults, and the test that runs the faults looks for it under what must be fixed. */
function thePlantedFault(plan: Plan): string[] {
  const { checksTest } = pieces(plan);
  const first = checksTest.body.findIndex((line) => /^const faults: Fault\[\] = \[$/.test(line));
  if (first === -1) return ["Task 1.12's tests/generated/checks.test.ts has no list of faults."];
  const last = checksTest.body.findIndex((line, at) => at > first && line === '];');
  const at = checksTest.body.findIndex((line, i) => i > first && i < last && /edit\(f, 'site\.config\.js',.*email/.test(line));
  const wrong: string[] = [];
  if (at === -1) {
    wrong.push('The list of faults of Task 1.12 has no fault that plants an address that is not an address in site.config.js.');
  } else if (!/fix: true/.test(checksTest.body[at]!)) {
    wrong.push(`The fault is not marked \`fix\`, so the test looks for it under errors and not under mustFix. ${inBlock(checksTest, at)}`);
  }
  // The test that runs the faults: four lines from its `it(`.
  const loop = checksTest.body.findIndex((line) => /it\(`reports \$\{fault\.name\}`/.test(line));
  const body = checksTest.body.slice(loop, loop + 4).join('\n');
  if (loop === -1 || !/fault\.fix \? mustFix : errors/.test(body) || !/if \(fault\.fix\) expect\(errors\)\.toEqual\(\[\]\)/.test(body)) {
    wrong.push('The test of Task 1.12 that runs the faults does not look for a fault marked `fix` under mustFix, and for nothing under errors.');
  }
  return wrong;
}

// G.5 and K.1: what the guides and the table of K.1 say.

/** G.5 and K.1: step 3 of the README and the `config` row of K.1 say that an address that is not an address is listed. */
function theWordsOfTheGuides(plan: Plan): string[] {
  const { g5, k1 } = pieces(plan);
  const wrong: string[] = [];
  const step = g5.lines.findIndex((line) => /^3\. \*\*Fix what the check lists\.\*\*/.test(line));
  if (step === -1) {
    wrong.push('G.5 has no step 3, "Fix what the check lists".');
  } else if (!NOT_AN_ADDRESS.test(g5.lines[step]!)) {
    wrong.push(`Step 3 of the README does not say the check lists an address that is not an address. ${inPart(g5, step, g5.lines[step]!)}`);
  }
  const row = k1.lines.findIndex((line) => /^\| `config` \|/.test(line));
  if (row === -1) {
    wrong.push('K.1 has no row for `config`.');
  } else if (!NOT_AN_ADDRESS.test(k1.lines[row]!)) {
    wrong.push(`The config row of K.1 does not say an address that is not an address is listed. ${inPart(k1, row, k1.lines[row]!)}`);
  }
  return wrong;
}

/**
 * Issue #117. K.1 and K.2: the two rows and the paragraph after the script say that a marker is a `SAMPLE` comment and
 * not the word, which a typed value may hold; and K.2 says that a file with CR LF is read as one with LF.
 */
function theWordsOfAMarker(plan: Plan): string[] {
  const { k1, checkSite } = pieces(plan);
  const k2 = section(plan, /^### K\.2 /);
  const wrong: string[] = [];
  for (const code of ['sample', 'config']) {
    const row = k1.lines.findIndex((line) => line.startsWith(`| \`${code}\` |`));
    if (row === -1) wrong.push(`K.1 has no row for \`${code}\`.`);
    else if (!/`SAMPLE` comment/.test(k1.lines[row]!)) {
      wrong.push(`The ${code} row of K.1 does not say a \`SAMPLE\` comment: a comment holds the marker, and a value a visitor typed may hold the word. ${inPart(k1, row, k1.lines[row]!)}`);
    }
  }
  // What K.2 says after its script: the lines of the section that follow the closing fence of the block.
  const after = k2.lines.slice(checkSite.line - k2.at + checkSite.body.length).join('\n');
  const sentence = (need: RegExp, missing: string): void => {
    if (!need.test(after)) wrong.push(`K.2 does not say ${missing}, in the lines after its script.`);
  };
  sentence(/`SAMPLE` stands in a `\/\/` comment/, 'that a line is listed when SAMPLE stands in a `//` comment of it');
  sentence(/not listed when the word stands inside a value/, 'that a line is not listed when the word stands inside a value');
  sentence(/file with CR LF is read as one with LF/, 'that a file with CR LF is read as one with LF');
  return wrong;
}

const READINGS: [string, (plan: Plan) => string[]][] = [
  ['is an email field with a rule, in B.2 and B.3', theRuleOfTheBuilder],
  ['is a real address at every size in the wording B.5 builds', theWordingOfB5],
  ['has a control in the table of Task 3.4', theControl],
  ['is listed by check-site.mjs of K.2 when it is not an address, with the line it is on', theCheckOfTheDownload],
  ['is held by K.2 to the pattern of EMAIL_RE in B.3: written once more, and not another', theSamePattern],
  ['is read from the line of `email:` whatever quote its value is in, so that a line typed by hand in single quotes is checked', theLineInSingleQuotes],
  ['is read from the line of `email:` with a comma or not, and with a comment after the value or not', theCommaAndTheComment],
  ['is read from the line of `email:` with a tab before the key, and with a tab after the comma', theLineEndings],
  ['is listed by check-site.mjs of K.2 as a business detail that is not set when it is empty and no marker is above it', theEmptyAddressWithNoMarker],
  ['is listed by check-site.mjs of K.2 as a business detail that is not set when the file has no line for `email`', noLineForTheAddress],
  ['has that fault planted in the test of check-site.mjs that Task 1.12 gives', theTestOfTheCheck],
  ['has the lines typed by hand and the missing line planted in the test of check-site.mjs that Task 1.12 gives', theTestOfTheHandTypedLines],
  ['is one of the faults Task 1.12 plants into a good site, for the structure check', thePlantedFault],
  ['is said to be listed by step 3 of the README and by the config row of K.1', theWordsOfTheGuides],
  ['keeps check-site.mjs of K.2 printing OK for a real address, and listing an address that is not set once', theCheckAsItIs],
  // Issue #117.
  ['is no marker when the word SAMPLE stands inside a value a visitor typed: check-site.mjs of K.2 passes on a name, a tagline and a closing line that hold the word', theWordInsideAValue],
  ['is a comment that holds SAMPLE, and check-site.mjs of K.2 lists it once, with the word typed into other values of the same files', theMarkerAlone],
  ['is read by check-site.mjs of K.2 from a file with CR LF as from one with LF, with a comment after the address and without', theFileWithCrLf],
  ['has the word typed into a value, and a file with CR LF, planted in the tests of check-site.mjs that Task 1.12 gives', theTestOfTheTypedWord],
  ['is a `SAMPLE` comment, as the rows sample and config of K.1 and the lines after the script of K.2 say; and K.2 says a file with CR LF is read as one with LF', theWordsOfAMarker],
];

// What follows proves that each reading can fail. Each fault is the plan as issue #76, #93 or #117 found it, put back
// into a scratch copy of the plan's lines one finding at a time, and the reading that owns it must report it.

/** What the plan said at 72603e5, where a line is put back whole. */
const OLD = {
  types: "export type FieldType = 'text' | 'long' | 'photo' | 'price' | 'button' | 'icon' | 'boolean' | 'url' | 'target';",
  rule: "  f('email', 'fact', 'text', 'Email', { hint: 'Your email address', max: 120 }),",
  step3:
    '3. **Fix what the check lists.** Run `node check-site.mjs` in this folder. It lists example wording, grey placeholder photos and unset details. It must print `OK` before anything else is done.',
  configRow: '| `config` | mustFix | A `SAMPLE` marker in `site.config.js` | no |',
};

/** The third line of the template of G.3 as it was at 5d50619, before #93. Every download held it, and the check listed it. */
const OLD_HEADER = '// Change anything marked SAMPLE before the website goes live.';

/** `ADDRESS` as #85 gave it, before #93: it refused neither a colon nor a character a reader cannot see. */
const OLD_ADDRESS = 'const ADDRESS = /^[^\\s@"<>`\\\\,;.]+(?:\\.[^\\s@"<>`\\\\,;.]+)*@[^\\s@"<>`\\\\,;.]+(?:\\.[^\\s@"<>`\\\\,;.]+)+$/;';

/** `ADDRESS` as it was before #117: it refused a colon and a format character, and let a control and five characters that look like nothing through. */
const ADDRESS_BEFORE_117 =
  'const ADDRESS = /^(?!.*[:\\p{Cf}\\u{FE00}-\\u{FE0F}\\u{E0100}-\\u{E01EF}])[^\\s@"<>`\\\\,;.]+(?:\\.[^\\s@"<>`\\\\,;.]+)*@[^\\s@"<>`\\\\,;.]+(?:\\.[^\\s@"<>`\\\\,;.]+)+$/u;';

/**
 * The two lines of K.2 that ask whether a line is a marker, as #117 found them: they asked for the word `SAMPLE`
 * anywhere in the line, and a typed value holds the word as well.
 */
const PUT_BACK_THE_WORD: Edit[] = [
  { from: 'const isMarker = (line) => /SAMPLE/.test(commentOf(line));', to: 'const isMarker = (line) => /SAMPLE/.test(line);' },
  { from: 'if (index === 0 || !isMarker(configLines[index - 1])) {', to: 'if (index === 0 || !/SAMPLE/.test(configLines[index - 1])) {' },
];

/** The paragraph after the script of K.2 with its three sentences of #117 taken out: the word again, and nothing of a value or of CR LF. */
const WITHOUT_THE_SENTENCES = (line: string): string =>
  line
    .replace('`SAMPLE` stands in a `//` comment of it', '`SAMPLE` stands in it')
    .replace('and is not listed when the word stands inside a value, in quotes.', 'and that is all.')
    .replace('a file with CR LF is read as one with LF', 'a file is read');

/**
 * The reader of the address in K.2 as #93 found it: it wanted `email: "…"` in double quotes, then a comma or the end of
 * the line. So it printed `OK` for a line in single quotes, for a line with a comment after the value, for an empty
 * address with no marker above it, and for a file with no line for the address at all.
 */
const OLD_READER: string[] = [
  '// The address enquiries are sent to. It is read as text and never run. It must be one email address: the builder',
  '// accepts one address only, so an address that is not one was typed by hand, and a typo here fails every enquiry.',
  '// An address that is not set is not listed here: its SAMPLE marker is on the line above it.',
  OLD_ADDRESS,
  "read('site.config.js').split('\\n').forEach((line, index) => {",
  '  const email = /^\\s*email:\\s*"(.*)",?\\s*$/.exec(line);',
  "  if (email && email[1] !== '' && !ADDRESS.test(email[1])) {",
  "    rows.push(['an email address that is not an address', `site.config.js:${index + 1}`, line.trim()]);",
  '  }',
  '});',
];

/**
 * The edits that take the reader of the address in K.2 out of a copy of the plan, whole: from its first comment to the
 * row it lists for a file with no line for the address. The tail goes first, so that the head then runs to the end of
 * the reader's loop and no further.
 */
const TAKE_OUT_THE_READER: Edit[] = [
  { from: 'if (!addressFound) {', until: '}', to: '' },
  { from: '// The address enquiries are sent to.', until: '});', to: '' },
];
/** The same, with the reader as #93 found it put in the place of the one the plan has now. */
const PUT_BACK_THE_READER: Edit[] = [
  { from: 'if (!addressFound) {', until: '}', to: '' },
  { from: '// The address enquiries are sent to.', until: '});', to: OLD_READER.join('\n') },
];

/** A fault put back into a copy of the plan: what is changed, and what the reading must then say. */
type Fault = { name: string; reading: (plan: Plan) => string[]; edits: Edit[]; reports: RegExp[] };

const FAULTS: Fault[] = [
  {
    name: 'a text field with no rule, in B.2 and B.3',
    reading: theRuleOfTheBuilder,
    edits: [
      { from: /^export type FieldType = .* \| 'email';$/, to: OLD.types },
      { from: "f('email', 'fact', 'email', 'Email',", to: OLD.rule },
      { from: "} else if (rule.type === 'email' && !EMAIL_RE.test(text)) {", until: '}', to: '        }' },
    ],
    reports: [/B\.2: the types of a field have no "email"/, /B\.2: the address is not an email field/, /B\.3 of the plan has no rule/],
  },
  {
    name: 'no case for `email` in valueFor of B.5',
    reading: theWordingOfB5,
    edits: [{ from: "    case 'email':", until: 'default:', to: '    default:' }],
    reports: [/valueFor has no case for `email`/, /B\.5 gives "Test email 0" for site\.email at size default, and B\.3 reports it: BAD_FORMAT/],
  },
  {
    name: 'an address of the wrong length at the long size of B.5',
    reading: theWordingOfB5,
    edits: [
      {
        from: "return size === 'long' ? `${long((rule.max ?? 140) - 18).replaceAll(' ', '-')}@northside.example` : 'hello@northside.example';",
        to: "      return 'hello@northside.example';",
      },
    ],
    reports: [/B\.5 gives an address of 23 characters at size long/],
  },
  {
    name: 'no row for `email` in the table of controls',
    reading: theControl,
    edits: [{ from: '| `email` | A one-line input for an email address', to: '' }],
    reports: [/has no row for `email`/],
  },
  {
    name: 'a row for `email` with no type="email"',
    reading: theControl,
    edits: [{ from: '`type="email"`, as for `text` |', to: (line) => line.replace('`type="email"`, ', '') }],
    reports: [/does not give type="email"/],
  },
  {
    name: 'a check-site.mjs that does not look at the address',
    reading: theCheckOfTheDownload,
    edits: TAKE_OUT_THE_READER,
    reports: [/\(no dot after the @\): check-site\.mjs of K\.2 exits 0 and prints "OK\. Nothing is left to fix before launch\."/],
  },
  {
    name: 'a check-site.mjs that lists the address without the line it is on',
    reading: theCheckOfTheDownload,
    edits: [
      {
        from: "rows.push(['an email address that is not an address', `site.config.js:${index + 1}`, line.trim()]);",
        to: "rows.push(['an email address that is not an address', 'site.config.js', line.trim()]);",
      },
    ],
    reports: [/exits 1 and prints "Fix these 1 things[^\n]*- an email address that is not an address\\n {4}site\.config\.js\\n/],
  },
  {
    name: 'a check-site.mjs that lists every address, a real one too, and one that is not set twice',
    reading: theCheckAsItIs,
    edits: [
      // The row for an address that is not set, although its marker is on the line above; and every other address too.
      { from: 'if (index === 0 || !isMarker(configLines[index - 1])) {', to: 'if (true) {' },
      { from: '} else if (value === null || !ADDRESS.test(value[2])) {', to: '} else {' },
    ],
    reports: [/On a real address, check-site\.mjs of K\.2 exits 1/, /On an address that is not set, check-site\.mjs of K\.2 exits 1 and lists \["- a business detail that is not set","- a business detail that is not set"\]/],
  },
  {
    name: 'no test of check-site.mjs that plants a wrong address',
    reading: theTestOfTheCheck,
    edits: [
      { from: "it('lists an email address that is not an address, with the line it is on', async () => {", until: '});', to: '' },
      { from: "it('lists a line for the address typed by hand, and a file with no line for it', async () => {", until: '});', to: '' },
      // Since #117 the test of a file with CR LF plants a wrong address too, and would be taken for one that is gone.
      { from: "it('reads a file written with CR LF as one with LF, with a comment after the address and without', async () => {", until: '});', to: '' },
    ],
    reports: [/has no test of check-site\.mjs that plants a wrong address/],
  },
  {
    name: 'no such fault in the list of faults of Task 1.12',
    reading: thePlantedFault,
    edits: [{ from: "{ name: 'an email address that is not an address', code: 'config', fix: true,", to: '' }],
    reports: [/has no fault that plants an address that is not an address/],
  },
  {
    name: 'a test of Task 1.12 that looks for the fault under errors only',
    reading: thePlantedFault,
    edits: [
      { from: 'expect((fault.fix ? mustFix : errors).map((e) => e.code)).toContain(fault.code);', to: 'expect(errors.map((e) => e.code)).toContain(fault.code);' },
      { from: 'if (fault.fix) expect(errors).toEqual([]);', to: '' },
    ],
    reports: [/does not look for a fault marked `fix` under mustFix/],
  },
  {
    name: 'a README step 3 and a config row that do not say it',
    reading: theWordsOfTheGuides,
    edits: [
      { from: '3. **Fix what the check lists.**', to: OLD.step3 },
      { from: /^\| `config` \| mustFix \| A `SAMPLE` comment in `site\.config\.js`, and an email address that is not an address \| no \|$/, to: OLD.configRow },
    ],
    reports: [/Step 3 of the README does not say/, /config row of K\.1 does not say/],
  },
  // Issue #93.
  {
    name: 'a template whose own header says SAMPLE, so that every download is listed and the check never prints OK',
    reading: theCheckAsItIs,
    edits: [{ from: '// Change every line this file marks before the website goes live.', to: OLD_HEADER }],
    reports: [
      /On a real address, check-site\.mjs of K\.2 exits 1 and prints "Fix these 1 things[^\n]*- a business detail that is not set\\n {4}site\.config\.js:3\\n/,
      /On an address that is not set, check-site\.mjs of K\.2 exits 1 and lists \["- a business detail that is not set","- a business detail that is not set"\]/,
    ],
  },
  {
    name: 'an ADDRESS that lets a mailto: and a character a reader cannot see through, as before #93',
    reading: theCheckOfTheDownload,
    edits: [{ from: /^const ADDRESS = \//, to: OLD_ADDRESS }],
    reports: [/\(a `mailto:` before the address\): check-site\.mjs of K\.2 exits 0 and prints "OK\. Nothing is left to fix before launch\."/],
  },
  {
    name: 'an ADDRESS that is not the pattern of EMAIL_RE',
    reading: theSamePattern,
    edits: [{ from: /^const ADDRESS = \//, to: OLD_ADDRESS }],
    reports: [/K\.2: ADDRESS is not the pattern of EMAIL_RE in B\.3/],
  },
  {
    name: 'the reader of K.2 as #93 found it: double quotes only, and a comma or the end of the line',
    reading: theLineInSingleQuotes,
    edits: PUT_BACK_THE_READER,
    reports: [/\(in single quotes\): check-site\.mjs of K\.2 exits 0 and prints "OK\. Nothing is left to fix before launch\."/],
  },
  {
    name: 'the reader of K.2 as #93 found it, which prints OK for a comment after the value',
    reading: theCommaAndTheComment,
    edits: PUT_BACK_THE_READER,
    reports: [/\(with a comment after the value\): check-site\.mjs of K\.2 exits 0 and prints "OK\. Nothing is left to fix before launch\."/],
  },
  {
    name: 'the reader of K.2 as #93 found it, which lists an empty address only through its marker',
    reading: theEmptyAddressWithNoMarker,
    edits: PUT_BACK_THE_READER,
    reports: [
      /On an empty address with no marker above it, in double quotes, check-site\.mjs of K\.2 exits 0 and lists \[\]/,
      /On an empty address with no marker above it, in single quotes, check-site\.mjs of K\.2 exits 0 and lists \[\]/,
    ],
  },
  {
    name: 'a check-site.mjs that says nothing about a file with no line for the address',
    reading: noLineForTheAddress,
    edits: [{ from: 'if (!addressFound) {', until: '}', to: '' }],
    reports: [/On a file with no line for `email`, check-site\.mjs of K\.2 exits 0 and lists \[\]/],
  },
  {
    name: 'a reader of K.2 that wants four spaces before the key, and reads no line with a tab there',
    reading: theLineEndings,
    edits: [{ from: 'if (!/^\\s*email:\\s*/.test(line)) return;', to: 'if (!/^ {4}email: /.test(line)) return;' }],
    reports: [/\(a tab before the key\): check-site\.mjs of K\.2 exits 1 and prints "Fix these 1 things[^\n]*- a business detail that is not set\\n {4}site\.config\.js\\n/],
  },
  {
    // Since #117 the file is split on CR LF too, so no line ends in CR any more. The whitespace after the comma is
    // still read for a tab a hand left there.
    name: 'a reader of K.2 that reads no whitespace after the comma, so a tab after it is not read',
    reading: theLineEndings,
    edits: [
      {
        from: 'const value = /^\\s*email:\\s*(["\'])(.*?)\\1\\s*,?\\s*(?:\\/\\/.*)?$/.exec(line);',
        to: 'const value = /^\\s*email:\\s*(["\'])(.*?)\\1,?(?:\\/\\/.*)?$/.exec(line);',
      },
    ],
    reports: [/On a real address with a tab after the comma, check-site\.mjs of K\.2 exits 1/],
  },
  {
    name: 'no test of the lines typed by hand in the tests Task 1.12 gives',
    reading: theTestOfTheHandTypedLines,
    edits: [{ from: "it('lists a line for the address typed by hand, and a file with no line for it', async () => {", until: '});', to: '' }],
    reports: [/has no test of check-site\.mjs with a line for the address in single quotes/],
  },
  // Issue #117.
  {
    name: 'a check-site.mjs that lists every line with the word SAMPLE, a value a visitor typed too, as before #117',
    reading: theWordInsideAValue,
    edits: PUT_BACK_THE_WORD,
    reports: [
      /On a name that holds SAMPLE, check-site\.mjs of K\.2 exits 1 and prints "Fix these 1 things[^\n]*- a business detail that is not set\\n {4}site\.config\.js:\d+\\n {4}name: /,
      /On a tagline that holds SAMPLE, check-site\.mjs of K\.2 exits 1/,
      /On a closing line that holds SAMPLE, check-site\.mjs of K\.2 exits 1 and prints "Fix these 1 things[^\n]*- email wording that is still an example\\n {4}src\/emails\.js:\d+\\n {4}const SUCCESS_TEXT = /,
      /On values of src\/emails\.js that hold SAMPLE after a quote, a \/\/ or a web address, check-site\.mjs of K\.2 exits 1 and prints "Fix these 3 things/,
    ],
  },
  {
    name: 'the same, so that the word typed into a value doubles the marker or hides an empty address',
    reading: theMarkerAlone,
    edits: PUT_BACK_THE_WORD,
    reports: [
      /On an address that is not set, in a file whose name and tagline hold SAMPLE, check-site\.mjs of K\.2 exits 1 and lists \[(?:[^\n]*"what":"a business detail that is not set"){3}[^\n]*\]/,
      /On a SAMPLE comment in src\/emails\.js, with the word typed into the closing line, check-site\.mjs of K\.2 exits 1 and lists \[(?:[^\n]*"what":"email wording that is still an example"){2}[^\n]*\]/,
      /On an empty address whose line above holds SAMPLE inside a value, check-site\.mjs of K\.2 exits 1 and lists \[\{"what":"a business detail that is not set","where":"site\.config\.js:\d+","detail":"name: /,
    ],
  },
  {
    name: 'a check-site.mjs that splits the file on LF alone, so every line of a file with CR LF ends in CR, as before #117',
    reading: theFileWithCrLf,
    edits: [{ from: 'const linesOf = (text) => text.split(/\\r?\\n/);', to: "const linesOf = (text) => text.split('\\n');" }],
    reports: [/On a real address with a comment after it, in a file with CR LF, check-site\.mjs of K\.2 exits 1 and prints "Fix these 1 things[^\n]*- an email address that is not an address\\n {4}site\.config\.js:\d+\\n/],
  },
  {
    name: 'an ADDRESS that lets a C0 control and a character that looks like nothing through, as before #117',
    reading: theCheckOfTheDownload,
    edits: [{ from: /^const ADDRESS = \//, to: ADDRESS_BEFORE_117 }],
    reports: [
      /\(a C0 control inside the domain, U\+001B\): check-site\.mjs of K\.2 exits 0 and prints "OK\. Nothing is left to fix before launch\."/,
      /\(a C1 control inside the domain, U\+009F\): check-site\.mjs of K\.2 exits 0/,
      /\(the blank Braille pattern, U\+2800, after the address\): check-site\.mjs of K\.2 exits 0/,
    ],
  },
  {
    name: 'no test of the word typed into a value, nor of the marker alone, in the tests Task 1.12 gives',
    reading: theTestOfTheTypedWord,
    edits: [{ from: "it('prints OK for a site whose typed name, tagline and closing line hold SAMPLE, and lists the marker alone', async () => {", until: '});', to: '' }],
    reports: [/has no test of check-site\.mjs with SAMPLE typed into the business's name/],
  },
  {
    name: 'no test of a file with CR LF in the tests Task 1.12 gives',
    reading: theTestOfTheTypedWord,
    edits: [{ from: "it('reads a file written with CR LF as one with LF, with a comment after the address and without', async () => {", until: '});', to: '' }],
    reports: [/has no test of check-site\.mjs that writes a file with CR LF/],
  },
  {
    name: 'rows of K.1, and lines after the script of K.2, that speak of the word SAMPLE and not of a comment, and say nothing of CR LF',
    reading: theWordsOfAMarker,
    edits: [
      { from: /^\| `sample` \| mustFix \| /, to: (line) => line.replace('`SAMPLE` comment', '`SAMPLE` marker') },
      { from: /^\| `config` \| mustFix \| A `SAMPLE` comment/, to: (line) => line.replace('`SAMPLE` comment', '`SAMPLE` marker') },
      { from: /^A line of `site\.config\.js` or of `src\/emails\.js` is listed when /, to: WITHOUT_THE_SENTENCES },
    ],
    reports: [
      /The sample row of K\.1 does not say a `SAMPLE` comment/,
      /The config row of K\.1 does not say a `SAMPLE` comment/,
      /K\.2 does not say that a line is listed when SAMPLE stands in a `\/\/` comment of it/,
      /K\.2 does not say that a line is not listed when the word stands inside a value/,
      /K\.2 does not say that a file with CR LF is read as one with LF/,
    ],
  },
  {
    name: 'a check-site.mjs that prints "OK." and no more, so that a list of faults could follow it',
    reading: theCheckAsItIs,
    edits: [{ from: "console.log('OK. Nothing is left to fix before launch.');", to: "console.log('OK.');" }],
    reports: [/On a real address, check-site\.mjs of K\.2 exits 0 and prints "OK\."\. It must print OK and exit 0\./],
  },
];

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('the address of a client site in plan.md, as issue #76 asked for it', () => {
  for (const [name, reading] of READINGS) {
    it(name, () => {
      expect(reading(PLAN)).toEqual([]);
    });
  }
});

describe('the same readings, on copies of the plan with the faults of issues #76, #93 and #117 put back', () => {
  for (const fault of FAULTS) {
    it(`report ${fault.name}`, () => {
      // `edited` throws when a line to change is not there, so a fault is never passed over as planted.
      const found = fault.reading(edited(PLAN, fault.edits));
      expect(found.length, 'nothing was reported').toBeGreaterThan(0);
      fault.reports.forEach((report) => {
        expect(found.some((one) => report.test(one)), `nothing reported matches ${report}`).toBe(true);
      });
    });
  }
});
