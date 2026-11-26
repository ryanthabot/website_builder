// Probe for issue #45, step "Create fix", criteria 7 and 8. Does a test notice when a check is changed?
//
// Sets:
//   places      Every place in validateDesign and in validateContent that reports an error or an issue. Each is
//               changed in turn to report another code, then to report nothing. The places are found by reading
//               the two files, so none is left out by hand.
//   conditions  One operand of a condition, removed or loosened, one at a time. These are what a run over the places
//               cannot reach: the place still reports, but for less. The limits are here too, one step either way.
//
// Each edit is made in the file and in its copy in plan.md (a test holds the two equal), the tests are run, and the
// files are put back byte for byte.
//
// The first tier is the 12 test files that read the two files directly (214 tests, about a second). The second tier
// is the whole unit suite (about a minute). It runs for an edit the first tier does not notice, so that a "nothing
// noticed" is a statement about the whole suite. --tier2=only runs the second tier alone, for edits named in --only.
//
// Run from the root of the repository, with nothing uncommitted:
//   node checks-probe.mjs <places|conditions> [--tier2=auto|never|only] [--only=id,id] [--slice=from:to]
//   node checks-probe.mjs report

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const HERE = dirname(fileURLToPath(import.meta.url));
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const PLAN = 'plan.md';
const FILES = { design: 'src/site/spec/design.ts', validate: 'src/site/spec/validate.ts' };
const DIRECT = ['tests/unit/design', 'tests/unit/content', 'tests/unit/schema-interface-text.test.ts'];

const DESIGN_CODES = ['NOT_AN_OBJECT', 'BAD_VERSION', 'TOO_FEW_SECTIONS', 'TOO_MANY_SECTIONS', 'BAD_ID', 'DUPLICATE_ID', 'UNKNOWN_TYPE', 'BAD_LAYOUT', 'MISSING_HEADER', 'MISSING_FOOTER', 'HEADER_NOT_FIRST', 'FOOTER_NOT_LAST', 'NOT_REPEATABLE', 'UNKNOWN_THEME', 'BAD_COLOURS'];
const CONTENT_CODES = ['REQUIRED', 'TOO_LONG', 'TOO_MANY', 'TOO_FEW', 'BAD_FORMAT', 'EXAMPLE_FACT'];

const [set, ...rest] = process.argv.slice(2);
const option = Object.fromEntries(rest.map((part) => { const [key, value] = part.replace(/^--/, '').split('='); return [key, value ?? true]; }));
const tier2 = option.tier2 ?? 'auto';

const occurrences = (text, part) => text.split(part).length - 1;
const first = (text) => (text ?? '').split('\n')[0];

// The same line, made to report nothing. The statement that pushes is replaced by "void 0"; what leads to it stays.
function nothing(line) {
  if (/errors: \[fail\(/.test(line)) return line.replace(/errors: \[fail\(.*\)\]/, 'errors: []');
  const at = line.search(/\b(?:errors|out)\.push\(/);
  const end = line.lastIndexOf(';');
  if (at === -1 || end < at) throw new Error(`Cannot make this line report nothing: "${line.trim()}"`);
  return `${line.slice(0, at)}void 0${line.slice(end)}`;
}

/** Every place that reports, found by reading the file: its line, its code, and the path it reports at. */
function placesOf(key, text) {
  const codes = key === 'design' ? DESIGN_CODES : CONTENT_CODES;
  const out = [];
  text.split('\n').forEach((line, i) => {
    const found = key === 'design' ? /fail\('([A-Z_]+)', (.+?), /.exec(line) : /issue\(sectionId, where, '([A-Z_]+)'/.exec(line);
    if (!found) return;
    const code = found[1];
    const path = key === 'design' ? found[2] : 'where';
    const other = codes.find((one) => one !== code);
    out.push(
      { id: `${key}:${i + 1}:${code}:another-code`, set: 'places', file: key, line: i + 1, code, path, how: 'another code', what: `reports ${other} instead of ${code}`, at: i + 1, edit: (line) => line.replace(`'${code}'`, `'${other}'`) },
      { id: `${key}:${i + 1}:${code}:nothing`, set: 'places', file: key, line: i + 1, code, path, how: 'nothing', what: 'reports nothing', at: i + 1, edit: nothing },
    );
  });
  return out;
}

// An edit of one line, by its number in the file as committed.
const at = (line, edit) => ({ at: line, edit });
const swap = (from, to) => (line) => line.replace(from, () => to);
const D = (id, line, bad, edit) => ({ id: `d-${id}`, set: 'conditions', file: 'design', line, bad, ...edit });
const V = (id, line, bad, edit) => ({ id: `v-${id}`, set: 'conditions', file: 'validate', line, bad, ...edit });

const CONDITIONS = [
  // design.ts, validateDesign.
  D('design-not-object', 62, 'a design that is text or a number (NOT_AN_OBJECT at "")', at(62, swap('typeof input !== \'object\' || ', ''))),
  D('design-null', 62, 'null as a design (NOT_AN_OBJECT at "")', at(62, swap('input === null || ', ''))),
  D('design-list', 62, 'a design that is a list (NOT_AN_OBJECT at "")', at(62, swap(' || Array.isArray(input)', ''))),
  D('sections-not-list', 72, 'sections that are not a list (counted as none)', { find: 'const listed = Array.isArray(raw.sections) ? raw.sections : [];', replace: 'const listed = (raw.sections ?? []) as unknown[];' }),
  D('section-not-object', 76, 'a section that is text (BAD_ID at sections.N)', at(76, swap('typeof entry !== \'object\' || ', ''))),
  D('section-null', 76, 'a section that is null (BAD_ID at sections.N)', at(76, swap(' || entry === null', ''))),
  D('id-not-text', 82, 'an id that is a number (BAD_ID at sections.N.id)', at(82, swap('typeof id !== \'string\' || !ID_RE.test(id)', '!ID_RE.test(id as string)'))),
  D('id-25-characters', 57, 'an id of 25 characters (BAD_ID)', { find: 'const ID_RE = /^[a-z0-9-]{1,24}$/;', replace: 'const ID_RE = /^[a-z0-9-]{1,25}$/;' }),
  D('id-needs-2-characters', 57, 'an id of 1 character, which is allowed', { find: 'const ID_RE = /^[a-z0-9-]{1,24}$/;', replace: 'const ID_RE = /^[a-z0-9-]{2,24}$/;' }),
  D('id-capital-letters', 57, 'an id with a capital letter, "Faq" (BAD_ID)', { find: 'const ID_RE = /^[a-z0-9-]{1,24}$/;', replace: 'const ID_RE = /^[A-Za-z0-9-]{1,24}$/;' }),
  D('nav-not-text', 98, 'a navigation label that is a number (BAD_ID)', at(98, swap('(typeof navLabel !== \'string\' || !navLabel.trim() ||', '(!(navLabel as string).trim() ||'))),
  D('nav-only-spaces', 98, 'a navigation label of only spaces (BAD_ID)', at(98, swap(' || !navLabel.trim()', ''))),
  D('nav-length', 98, 'a navigation label of any length (BAD_ID over 24)', at(98, swap(' || navLabel.length > 24', ''))),
  D('nav-25-characters', 98, 'a navigation label of 25 characters (BAD_ID)', at(98, swap('navLabel.length > 24', 'navLabel.length > 25'))),
  D('nav-23-characters', 98, 'a navigation label of 24 characters, which is allowed', at(98, swap('navLabel.length > 24', 'navLabel.length > 23'))),
  D('nav-guard', 98, 'a section with no navigation label, which is allowed', at(98, swap('navLabel !== undefined && ', ''))),
  D('second-occurrence', 125, 'every section that is not repeatable, the first one too', at(125, swap('count > 1 && ', ''))),
  D('repeatable-list', 125, 'a call to action twice, which is allowed', at(125, swap(' && !REPEATABLE_TYPES.includes(section.type)', ''))),
  D('preset-alone', 139, 'another key next to the preset (BAD_COLOURS at colours)', { find: "} else if (keys.length === 1 && keys[0] === 'preset') {", replace: "} else if (keys[0] === 'preset') {" }),
  D('preset-named', 139, 'one other key and no preset (BAD_COLOURS at colours, not at colours.preset)', { find: "} else if (keys.length === 1 && keys[0] === 'preset') {", replace: '} else if (keys.length === 1) {' }),
  D('highlight-optional', 144, 'a brand colour with no highlight, which is allowed', { find: '(rawColours.highlight === undefined || (typeof rawColours.highlight', replace: '((typeof rawColours.highlight' }),
  D('highlight-null', 144, 'a highlight of null (BAD_COLOURS at colours)', { find: 'rawColours.highlight === undefined || (typeof rawColours.highlight', replace: 'rawColours.highlight == null || (typeof rawColours.highlight' }),
  D('brand-other-key', 145, 'another key next to the brand colour (BAD_COLOURS at colours)', { find: 'keys.every((key) => key === \'brand\' || key === \'highlight\')', replace: 'true' }),
  D('colour-5-digits', 58, 'a colour of 5 digits, "#2ec4b" (BAD_COLOURS)', { find: 'const HEX_RE = /^#[0-9a-fA-F]{6}$/' + ';', replace: 'const HEX_RE = /^#[0-9a-fA-F]{5}$/' + ';' }),
  D('colour-7-digits', 58, 'a colour of 7 digits, "#2ec4b66" (BAD_COLOURS)', { find: 'const HEX_RE = /^#[0-9a-fA-F]{6}$/' + ';', replace: 'const HEX_RE = /^#[0-9a-fA-F]{7}$/' + ';' }),
  D('colour-other-letters', 58, 'a colour with a letter past f, "#2ec4bG" (BAD_COLOURS)', { find: 'const HEX_RE = /^#[0-9a-fA-F]{6}$/' + ';', replace: 'const HEX_RE = /^#[0-9a-gA-G]{6}$/' + ';' }),
  D('colour-kept-as-typed', 148, 'a colour in capital letters, which is stored in lower case', { find: 'const brand = rawColours.brand.toLowerCase();', replace: 'const brand = rawColours.brand;' }),
  D('minimum-3-sections', 12, 'a design of 3 sections (TOO_FEW_SECTIONS)', { find: 'minSections: 4,', replace: 'minSections: 3,' }),
  D('minimum-5-sections', 12, 'a design of 4 sections, which is allowed', { find: 'minSections: 4,', replace: 'minSections: 5,' }),
  D('maximum-21-sections', 12, 'a design of 21 sections (TOO_MANY_SECTIONS)', { find: 'maxSections: 20,', replace: 'maxSections: 21,' }),
  D('maximum-19-sections', 12, 'a design of 20 sections, which is allowed', { find: 'maxSections: 20,', replace: 'maxSections: 19,' }),
  D('starter-not-text', 158, 'a starter that is a number, which is left out', { find: "if (typeof raw.starter === 'string') design.starter = raw.starter;", replace: 'if (raw.starter !== undefined) design.starter = raw.starter as string;' }),

  // validate.ts, validateContent.
  V('empty-null', 16, 'a photo, a button or a text that is null (REQUIRED)', { find: "value === undefined || value === null || value === '';", replace: "value === undefined || value === '';" }),
  V('empty-nothing', 16, 'a required text that is "" (REQUIRED)', { find: "value === undefined || value === null || value === '';", replace: 'value === undefined || value === null;' }),
  V('photo-required-guard', 60, 'an optional photo that is missing, which is allowed', at(60, swap('if (rule.required)', 'if (true)'))),
  V('photo-not-object', 65, 'a photo that is text or a number (BAD_FORMAT)', at(65, swap("typeof value !== 'object' || ", ''))),
  V('photo-not-list', 65, 'a photo that is a list (BAD_FORMAT)', at(65, swap(' || Array.isArray(value)', ''))),
  V('photo-id-not-text', 71, 'a photo with no id (REQUIRED)', at(71, swap("typeof photo.photoId !== 'string' || !photo.photoId.trim()", '!(photo.photoId as string).trim()'))),
  V('photo-id-trimmed', 71, 'a photo id of only spaces (REQUIRED)', at(71, swap('!photo.photoId.trim()', '!photo.photoId'))),
  V('photo-alt-not-text', 72, 'a photo with no description, or a description that is a number (REQUIRED)', at(72, swap("typeof photo.alt !== 'string' || !photo.alt.trim()", '!(photo.alt as string).trim()'))),
  V('photo-alt-trimmed', 72, 'a photo description of only spaces (REQUIRED)', at(72, swap('!photo.alt.trim()', '!photo.alt'))),
  V('button-required-guard', 80, 'an optional button that is missing, which is allowed', at(80, swap('if (rule.required)', 'if (true)'))),
  V('button-label-not-text', 84, 'a button with no label, or a label that is a number (REQUIRED)', at(84, swap("typeof button.label === 'string' ? button.label.trim() : ''", '(button.label as string).trim()'))),
  V('button-label-trimmed', 84, 'a button label of only spaces (REQUIRED)', at(84, swap('button.label.trim()', 'button.label'))),
  V('button-25-characters', 86, 'a button label of 25 characters (TOO_LONG)', at(86, swap('text.length > 24', 'text.length > 25'))),
  V('button-23-characters', 86, 'a button label of 24 characters, which is allowed', at(86, swap('text.length > 24', 'text.length > 23'))),
  V('price-required-guard', 95, 'an optional price that is missing, which is allowed', at(95, swap('if (rule.required)', 'if (true)'))),
  V('price-fixed-amount', 101, 'a fixed price whose amount is not a number (BAD_FORMAT)', at(101, swap(' && money(price.amount)', ''))),
  V('price-from-amount', 102, 'a price "from" whose amount is not a number (BAD_FORMAT)', at(102, swap(' && money(price.amount)', ''))),
  V('price-range-low', 103, 'a range whose low price is not a number (BAD_FORMAT)', at(103, swap('money(price.low) && ', ''))),
  V('price-range-high', 103, 'a range whose high price is not a number (BAD_FORMAT)', at(103, swap(' && money(price.high)', ''))),
  V('price-quote', 104, 'a price on request, which is allowed', at(104, swap('price.kind === \'quote\'', 'false'))),
  V('amount-not-text', 99, 'an amount that is a number, 5 (BAD_FORMAT)', at(99, swap("typeof n === 'string' && MONEY_RE.test(n)", 'MONEY_RE.test(n as string)'))),
  V('amount-7-digits', 35, 'an amount of 7 digits (BAD_FORMAT)', { find: 'const MONEY_RE = /^\\d{1,6}(\\.\\d{2})?$/' + ';', replace: 'const MONEY_RE = /^\\d{1,7}(\\.\\d{2})?$/' + ';' }),
  V('amount-needs-2-digits', 35, 'an amount of 1 digit, "5.00", which is allowed', { find: 'const MONEY_RE = /^\\d{1,6}(\\.\\d{2})?$/' + ';', replace: 'const MONEY_RE = /^\\d{2,6}(\\.\\d{2})?$/' + ';' }),
  V('amount-1-decimal', 35, 'an amount with one decimal, "5.0" (BAD_FORMAT)', { find: 'const MONEY_RE = /^\\d{1,6}(\\.\\d{2})?$/' + ';', replace: 'const MONEY_RE = /^\\d{1,6}(\\.\\d{1,2})?$/' + ';' }),
  V('icon-empty', 110, 'an icon that is empty, which is allowed', at(110, swap('!empty(value) && ', ''))),
  V('text-trimmed', 115, 'a text of only spaces (REQUIRED)', at(115, swap("typeof value === 'string' ? value.trim() : value", 'value'))),
  V('text-required-guard', 117, 'an optional text that is empty, which is allowed', at(117, swap('if (rule.required)', 'if (true)'))),
  V('address-allow-list', 127, 'a text that is not a web address (BAD_FORMAT on a text field)', at(127, swap("rule.type === 'url' && ", ''))),
  V('target-allow-list', 129, 'a text that is not a link target (BAD_FORMAT on a text field)', at(129, swap("rule.type === 'target' && ", ''))),
  V('address-capital-scheme', 43, 'a web address in capital letters, "HTTPS://example.com", which is allowed', at(43, swap('$/i.test(text)', '$/.test(text)'))),
  V('address-no-exception', 45, 'a web address with a port that cannot exist, "https://example.com:99999" (BAD_FORMAT)', { find: "  try {\n    return new URL(text).host !== '';\n  } catch {\n    return false;\n  }", replace: "  return new URL(text).host !== '';" }),
  V('target-no-section', 34, 'a link to a section, "#contact", which is allowed', { find: 'TARGET_RE = /^(#[a-z0-9-]{1,24}|', replace: 'TARGET_RE = /^(' }),
  V('target-no-phone', 34, 'a link to a phone number, "tel:+15550100", which is allowed', { find: '|tel:\\+?[0-9 ().-]{5,25}|', replace: '|' }),
  V('target-no-mail', 34, 'a link to an email address, "mailto:jo@example.com", which is allowed', { find: '|mailto:[^\\s@]+@[^\\s@]+\\.[^\\s@]+|', replace: '|' }),
  V('target-no-web', 34, 'a link to a web address, "https://example.com/x", which is allowed', { find: '|https?:\\/\\/[^\\s]{4,})$/', replace: ')$/' }),
  V('target-section-25', 34, 'a link to a section of 25 characters (BAD_FORMAT)', { find: 'TARGET_RE = /^(#[a-z0-9-]{1,24}|', replace: 'TARGET_RE = /^(#[a-z0-9-]{1,25}|' }),
  V('target-phone-26', 34, 'a link to a phone number of 26 characters (BAD_FORMAT)', { find: '[0-9 ().-]{5,25}|', replace: '[0-9 ().-]{5,26}|' }),
  V('target-phone-4', 34, 'a link to a phone number of 4 characters, which is allowed', { find: '[0-9 ().-]{5,25}|', replace: '[0-9 ().-]{4,25}|' }),
  V('target-web-3', 34, 'a link with 3 characters after the scheme, "https://abc", which is allowed', { find: '[^\\s]{4,})$/', replace: '[^\\s]{3,})$/' }),
  V('target-mail-no-dot', 34, 'a link to an email address with no dot in its domain, "mailto:jo@example" (BAD_FORMAT)', { find: 'mailto:[^\\s@]+@[^\\s@]+\\.[^\\s@]+|', replace: 'mailto:[^\\s@]+@[^\\s@]+|' }),
  V('list-not-list', 140, 'a list that is missing, which counts as none', at(140, swap('Array.isArray(value) ? value.length : 0', '(value as unknown[]).length'))),
];

// --- from here on, the probe itself. -------------------------------------------------------------------------------------

const git = (...args) => {
  const ran = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return (ran.stdout + ran.stderr).trim();
};
const say = (text = '') => console.log(text);

function mutatedText(original, mutation) {
  if (mutation.at) {
    const lines = original.split('\n');
    const before = lines[mutation.at - 1];
    if (before === undefined) throw new Error(`Line ${mutation.at} does not exist.`);
    const after = mutation.edit(before);
    if (after === before) throw new Error(`The edit changed nothing on line ${mutation.at}: "${before.trim()}"`);
    lines[mutation.at - 1] = after;
    return lines.join('\n');
  }
  const count = occurrences(original, mutation.find);
  if (count !== 1) throw new Error(`Found ${count} times, not once: "${mutation.find}".`);
  return original.replace(mutation.find, () => mutation.replace);
}

// An edit that leaves the file impossible to read proves nothing, so it is refused before any test runs.
const esbuild = createRequire(join(ROOT, 'package.json'))('esbuild');
function assertParses(text, id) {
  try {
    esbuild.transformSync(text, { loader: 'ts' });
  } catch (error) {
    throw new Error(`${id}: the edit leaves a file that cannot be read, so it is not a measurement: ${String(error.errors?.[0]?.text ?? error).slice(0, 200)}`);
  }
}

const short = (file) => file.replace(/^tests\/unit\//, '').replace(/\.test\.ts$/, '');

function runVitest(args, report) {
  rmSync(report, { force: true });
  const env = { ...process.env, NO_COLOR: '1' };
  delete env.FORCE_COLOR;
  const started = Date.now();
  const ran = spawnSync(process.execPath, [VITEST, 'run', ...args, '--reporter=json', `--outputFile.json=${report}`], {
    cwd: ROOT, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  });
  if (!existsSync(report)) throw new Error(`Vitest wrote no report (exit code ${ran.status}).\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(report, 'utf8'));
  const failed = [];
  for (const file of json.testResults) {
    const name = relative(ROOT, file.name).replaceAll('\\', '/');
    if (file.assertionResults.length === 0 && file.status !== 'passed') {
      failed.push({ test: `${short(name)}: (the file could not be run)`, reason: first(file.message) });
    }
    for (const one of file.assertionResults) {
      if (one.status !== 'passed') failed.push({ test: `${short(name)}: ${one.title}`, reason: first(one.failureMessages?.[0]) });
    }
  }
  return { status: ran.status, total: json.numTotalTests, passed: json.numPassedTests, failed, seconds: ((Date.now() - started) / 1000).toFixed(1) };
}

if (set === 'report') {
  const all = readdirSync(HERE).filter((name) => /^checks-.*\.json$/.test(name)).flatMap((name) => JSON.parse(readFileSync(join(HERE, name), 'utf8')));
  process.stdout.write(`${JSON.stringify(all, null, 1)}\n`);
  process.exit(0);
}

if (set !== 'places' && set !== 'conditions') throw new Error('Name a set: places or conditions.');
const dirty = git('status', '--porcelain');
if (dirty) throw new Error(`The working tree has changes. Commit or undo them first, so that the files can be put back for certain:\n${dirty}`);

const ORIGINAL = { plan: readFileSync(join(ROOT, PLAN)), ...Object.fromEntries(Object.entries(FILES).map(([key, file]) => [key, readFileSync(join(ROOT, file))])) };
const PLAN_TEXT = ORIGINAL.plan.toString('utf8');
for (const key of Object.keys(FILES)) {
  const times = occurrences(PLAN_TEXT, ORIGINAL[key].toString('utf8'));
  if (times !== 1) throw new Error(`${FILES[key]} is found ${times} times in ${PLAN}, not once.`);
}

const found = set === 'places' ? Object.entries(FILES).flatMap(([key, file]) => placesOf(key, ORIGINAL[key].toString('utf8'))) : CONDITIONS;
const ids = typeof option.only === 'string' ? option.only.split(',') : null;
const [from, to] = typeof option.slice === 'string' ? option.slice.split(':').map(Number) : [0, found.length];
const chosen = found.slice(from, to ?? found.length).filter((one) => !ids || ids.includes(one.id));
const duplicated = chosen.map((one) => one.id).filter((id, i, all) => all.indexOf(id) !== i);
if (duplicated.length) throw new Error(`Ids used twice: ${duplicated.join(', ')}.`);

if (option.dry) {
  let bad = 0;
  for (const mutation of found) {
    const original = ORIGINAL[mutation.file].toString('utf8');
    try {
      const mutated = mutatedText(original, mutation);
      const was = original.split('\n');
      const now = mutated.split('\n');
      const at = now.findIndex((line, i) => line !== was[i]);
      say(`  ${mutation.id.padEnd(34)} ${mutation.file}.ts:${(at + 1)}  ${now[at].trim().slice(0, 150)}`);
    } catch (error) {
      bad++;
      say(`  ${mutation.id.padEnd(34)} CANNOT BE MADE: ${error}`);
    }
  }
  say(`Dry run: ${found.length} edits, ${bad} cannot be made.`);
  process.exit(bad ? 1 : 0);
}

say(`Probe "${set}" on ${git('rev-parse', '--short', 'HEAD')}: ${found.length} edits found, ${chosen.length} to run (from ${from} to ${to ?? found.length}). Second tier: ${tier2}.`);
say(`Places in the two files: ${Object.entries(FILES).flatMap(([key, file]) => placesOf(key, ORIGINAL[key].toString('utf8'))).length / 2}.`);

const results = [];
for (const mutation of chosen) {
  const file = FILES[mutation.file];
  const started = Date.now();
  const record = { id: mutation.id, set: mutation.set, file: mutation.file, line: mutation.line, code: mutation.code, path: mutation.path, how: mutation.how, what: mutation.what, bad: mutation.bad };
  try {
    const mutated = mutatedText(ORIGINAL[mutation.file].toString('utf8'), mutation);
    assertParses(mutated, mutation.id);
    writeFileSync(join(ROOT, file), mutated);
    writeFileSync(join(ROOT, PLAN), PLAN_TEXT.replace(ORIGINAL[mutation.file].toString('utf8'), () => mutated));
    record.tier1 = tier2 === 'only' ? null : runVitest(DIRECT, join(HERE, 'vitest-tier1.json'));
    if (tier2 === 'always' || tier2 === 'only' || (tier2 === 'auto' && record.tier1.failed.length === 0)) record.tier2 = runVitest([], join(HERE, 'vitest-tier2.json'));
  } catch (error) {
    record.error = String(error).slice(0, 2000);
  } finally {
    for (const [name, bytes] of [[PLAN, ORIGINAL.plan], ...Object.entries(FILES).map(([key, path]) => [path, ORIGINAL[key]])]) writeFileSync(join(ROOT, name), bytes);
    record.restored = Object.entries(FILES).every(([key, path]) => readFileSync(join(ROOT, path)).equals(ORIGINAL[key])) && readFileSync(join(ROOT, PLAN)).equals(ORIGINAL.plan);
    if (!record.restored) {
      say(`STOP. The files could not be put back after ${mutation.id}.`);
      results.push(record);
      break;
    }
  }
  record.seconds = ((Date.now() - started) / 1000).toFixed(1);
  results.push(record);
  const t1 = record.tier1 ? `${record.tier1.failed.length} of ${record.tier1.total} failed` : 'not run';
  const t2 = record.tier2 ? `${record.tier2.failed.length} of ${record.tier2.total} failed` : 'not run';
  say(`  ${mutation.id.padEnd(40)} first tier: ${t1.padEnd(22)} whole suite: ${t2.padEnd(22)} ${record.error ? 'ERROR ' : ''}(${record.seconds}s)`);
}

writeFileSync(join(HERE, `checks-${set}-${from}-${to ?? found.length}-${Date.now()}.json`), `${JSON.stringify(results, null, 1)}\n`);
say(`Done. ${results.length} edits run. git status: ${git('status', '--porcelain') || '(clean)'}`);
