import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blocks, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #345, the first deploy. `wrangler.jsonc` is the configuration Cloudflare's own build of the repository reads
 * when it deploys the Worker (5.1). Until this issue it could not work.
 *
 * Measured on `main` at 7f023b5 (Windows, Node 24.21.0, wrangler 4.168.0, the owner's login), with commands that
 * change nothing:
 *
 * - `npx wrangler d1 list --json` answered `[]`: the account had no database.
 * - `npx wrangler d1 migrations list DB --remote` answered `Invalid property: databaseId => Invalid uuid [code:
 *   7400]`: the file held `REPLACE_WITH_DATABASE_ID` where the database's id goes.
 * - `npx wrangler r2 bucket list` answered `Please enable R2 through the Cloudflare Dashboard. [code: 10042]`: R2 is
 *   not switched on for the account, so the photo bucket could not be made from here. That is the owner's step.
 *
 * Then `npx wrangler d1 create website-creator` made the database (in region ENAM), `npm run db:migrate:remote`
 * applied 1 migration (`0001_init.sql`, 14 commands), and `npx wrangler d1 migrations list DB --remote` answered
 * `No migrations to apply!` afterwards.
 *
 * So four things are held here, on the file and on the block of Task 1.1 that gives it:
 *
 * - **The block is the file, line for line.** The block and the file are held together, as the workflow of CI is
 *   (issue #220): a change to one is a change to both.
 * - **The database.** One D1 binding, `DB`, for `website-creator`, whose `database_id` is a UUID: the id of the
 *   database 5.1 made. It is an identifier and not a secret, so it is in the file and in the repository.
 * - **The sender.** `MAIL_FROM` is Resend's test sender, which reaches the owner's own address alone until a domain is
 *   verified. With no sender the Worker sends no mail (Task 4.2).
 * - **No plain variable where the owner sets a secret.** A secret is never removed by a deploy. A plain variable of
 *   the same name in this file would overwrite it on the next deploy, or be overwritten. So `vars` names none of the
 *   settings 5.1 has the owner add as secrets in the Worker's settings, and `ADMIN_NOTIFY_EMAIL` among them.
 *
 * What follows proves that each reading can fail. Each fault is the file or the plan as issue #345 found it, put back
 * into a copy, and the reading that owns it must report it. A section of the plan is found by its heading and a block
 * by the line above it, never by line number, so that editing the plan does not break this.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const WRANGLER = 'wrangler.jsonc';
const TASK_11 = /^### Task 1\.1: /;
/** The line above the block of `wrangler.jsonc` in Task 1.1, which names the file. */
const ABOVE = /^`wrangler\.jsonc`\./;
/** What stood where the database's id goes until the owner made the database. */
const PLACEHOLDER = 'REPLACE_WITH_DATABASE_ID';
/** The id of a database, as Cloudflare prints it: 32 lower-case hex characters in the five groups of a UUID. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Resend's test sender (5.1). */
const SENDER = 'onboarding@resend.dev';
/**
 * The settings the owner adds as secrets in the Worker's settings (5.1), by name and never by value. A plain variable
 * of one of these names in `wrangler.jsonc` would overwrite the secret on a deploy, or be overwritten.
 */
const SECRETS = ['ADMIN_NOTIFY_EMAIL', 'ADMIN_SETUP_KEY', 'SESSION_SECRET', 'RESEND_API_KEY', 'TURNSTILE_SECRET_KEY'];
/** The database binding, as Task 1.1 gives it and 5.1 creates it. */
const WANTED: [key: string, value: string][] = [
  ['binding', 'DB'],
  ['database_name', 'website-creator'],
  ['migrations_dir', 'migrations'],
];
/** The `assets` of the file as it is (the block of Task 4.1), and as Task 1.1 first wrote it. */
const ASSETS_NOW = ['    "binding": "ASSETS",', '    "run_worker_first": ["/api/*", "/d/*", "/admin", "/admin/*"]'];
const ASSETS_FIRST = ['    "not_found_handling": "single-page-application",', '    "run_worker_first": ["/api/*"]'];

type Database = { binding: string; database_name: string; database_id: string; migrations_dir: string };
type Settings = { d1_databases?: Partial<Database>[]; vars?: Record<string, unknown> };
type BlockOf = { body: string[]; line: number } | null;

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
/** The lines of a text that ends with one line break, as a file of the repository does. */
const linesOf = (source: string): string[] => source.replace(/\n$/, '').split('\n');
const said = (what: string): string => `${WRANGLER}: ${what}`;

/** The settings of a `wrangler.jsonc` as Wrangler reads it: its comments taken out, then as JSON. Throws when it is not JSON then. */
const settingsOf = (source: string): Settings => JSON.parse(source.replace(/^\s*\/\/.*$/gm, '')) as Settings;
/** The id the file gives its database. */
const idIn = (source: string): string => settingsOf(source).d1_databases?.[0]?.database_id ?? '';

/** What is wrong with a `wrangler.jsonc` as the configuration of the first deploy, as a report says it. Nothing wrong gives an empty list. */
function wrongInConfig(source: string): string[] {
  let settings: Settings;
  try {
    settings = settingsOf(source);
  } catch (error) {
    return [said(`is not JSON once its comments are taken out: ${(error as Error).message}`)];
  }
  const wrong: string[] = [];
  const [one, ...others] = settings.d1_databases ?? [];
  if (!one || others.length > 0) wrong.push(said(`gives ${settings.d1_databases?.length ?? 0} D1 bindings, and the first deploy needs one: \`${WANTED[0]![1]}\` for \`${WANTED[1]![1]}\`.`));
  else {
    for (const [key, value] of WANTED) {
      if (one[key as keyof Database] !== value) wrong.push(said(`gives \`${String(one[key as keyof Database])}\` for \`${key}\` of the D1 binding, and not \`${value}\`.`));
    }
    if (one.database_id === PLACEHOLDER) wrong.push(said(`\`database_id\` is still the placeholder \`${PLACEHOLDER}\`, so no deploy can bind the database.`));
    else if (!UUID.test(one.database_id ?? '')) wrong.push(said(`\`database_id\` is "${one.database_id}", and not the id of a database (a UUID).`));
  }
  const vars = settings.vars ?? {};
  if (vars.MAIL_FROM !== SENDER) {
    wrong.push(said(`\`vars\` gives \`MAIL_FROM\` as ${vars.MAIL_FROM === undefined ? 'nothing' : JSON.stringify(vars.MAIL_FROM)}, and not Resend's test sender "${SENDER}": with no sender the Worker sends no mail.`));
  }
  for (const name of SECRETS) {
    if (name in vars) wrong.push(said(`\`vars\` names \`${name}\`, which the owner sets as a secret in the Worker's settings: a plain variable here would overwrite it on a deploy, or be overwritten.`));
  }
  return wrong;
}

/** Every jsonc block under Task 1.1 whose line above names `wrangler.jsonc`, as `tests/unit/plan-read.ts` finds the line above: the nearest one that says something. */
const blocksOf = (plan: Plan) => blocks(section(plan, TASK_11)).filter((one) => one.lang === 'jsonc' && ABOVE.test(one.before));

/** The block of `wrangler.jsonc` in Task 1.1, when the plan gives exactly one. */
const blockOf = (plan: Plan): BlockOf => {
  const [one, ...others] = blocksOf(plan);
  return others.length === 0 && one ? { body: one.body, line: one.line } : null;
};

/**
 * What is wrong when the block of `wrangler.jsonc` in Task 1.1 is not the file, line for line, as a report says it.
 * Nothing wrong gives an empty list. `onDisk` is the text the block is compared with: the file itself, or a copy with
 * a fault in it.
 */
function wrongInBlock(plan: Plan, onDisk: string): string[] {
  const found = blocksOf(plan);
  if (found.length !== 1) return [`plan.md gives ${found.length} jsonc blocks under Task 1.1 whose line above names \`${WRANGLER}\`. This reads one.`];
  const planned = text(found[0]!.body);
  if (planned === onDisk) return [];
  const lines = [planned, onDisk].map(linesOf);
  const at = lines[0]!.findIndex((line, index) => line !== lines[1]![index]);
  return [
    `The block of ${WRANGLER} in Task 1.1 is not the file, line for line. They first differ on line ${at + 1} of the file: the file says "${(lines[1]![at] ?? '').trim()}", and the plan says "${(lines[0]![at] ?? '').trim()}".`,
  ];
}

/**
 * A copy of the plan whose block of `wrangler.jsonc` in Task 1.1 holds `lines` instead. `null` takes the block away
 * with its two fences. With `twice` a second copy of the block is written below the first, under a line of its own
 * that names the file.
 */
function blockHolding(plan: Plan, lines: string[] | null, twice = false): Plan {
  const one = blockOf(plan);
  if (!one) throw new Error('plan.md gives no jsonc block under Task 1.1 whose line above names wrangler.jsonc, so this fault cannot be planted.');
  // `line` is where the first line inside the block is, counted from 1: the opening fence is two lines above, counted from 0.
  const open = one.line - 2;
  const close = one.line - 1 + one.body.length;
  const whole = lines === null ? [] : ['```jsonc', ...lines, '```'];
  const again = whole.length === 0 || !twice ? [] : ['', plan[one.line - 4] ?? '', '', ...whole];
  return [...plan.slice(0, open), ...whole, ...again, ...plan.slice(close + 1)];
}

/** A copy of the plan where `from` gives way to `to` on the one line of the block that holds it. */
function editedInBlock(plan: Plan, from: string, to: string): Plan {
  const one = blockOf(plan);
  if (!one) throw new Error('plan.md gives no jsonc block under Task 1.1 whose line above names wrangler.jsonc, so this fault cannot be planted.');
  const at = one.body.indexOf(from);
  if (at === -1) throw new Error(`"${from}" is on no line of the block of wrangler.jsonc in Task 1.1, so this fault cannot be planted.`);
  return plan.map((line, index): string => (index === one.line - 1 + at ? to : line));
}

/**
 * The file as issue #345 found it, made from the file as it is: the placeholder for the id, no sender, and
 * `ADMIN_NOTIFY_EMAIL` as an empty plain variable.
 */
function asFound(source: string): string {
  return source
    .replace(`"database_id": "${idIn(source)}"`, `"database_id": "${PLACEHOLDER}"`)
    .replace(`    "MAIL_FROM": "${SENDER}"\n`, '')
    .replace('    "TURNSTILE_EXPECTED_HOST": "",\n', '    "TURNSTILE_EXPECTED_HOST": "",\n    "ADMIN_NOTIFY_EMAIL": ""\n');
}

const NOT_THE_FILE = `The block of ${WRANGLER} in Task 1.1 is not the file, line for line. They first differ on line`;
/** How a report quotes a line of the file or of the plan: without the space around it. */
const QUOTED = (line: string | undefined): string => `"${(line ?? '').trim()}"`;
const DIFFER = (line: number, onDisk: string | undefined, planned: string | undefined): string => `${NOT_THE_FILE} ${line} of the file: the file says ${QUOTED(onDisk)}, and the plan says ${QUOTED(planned)}.`;
const NO_BLOCK = (count: number): string => `plan.md gives ${count} jsonc blocks under Task 1.1 whose line above names \`${WRANGLER}\`. This reads one.`;
const A_SECRET = (name: string): string => said(`\`vars\` names \`${name}\`, which the owner sets as a secret in the Worker's settings: a plain variable here would overwrite it on a deploy, or be overwritten.`);
const A_SENDER = (shown: string): string => said(`\`vars\` gives \`MAIL_FROM\` as ${shown}, and not Resend's test sender "${SENDER}": with no sender the Worker sends no mail.`);

describe('wrangler.jsonc, the configuration of the first deploy', () => {
  it("says nothing wrong, read as it is: the id of a database, Resend's test sender, and no secret as a plain variable", () => {
    expect(wrongInConfig(file(WRANGLER))).toEqual([]);
  });

  it('is the block of Task 1.1, line for line', () => {
    expect(blockOf(PLAN)?.body).toEqual(linesOf(file(WRANGLER)));
    expect(wrongInBlock(PLAN, file(WRANGLER))).toEqual([]);
  });
});

describe('the same readings, with each fault of issue #345 put back', () => {
  it("report the file as the issue found it: the placeholder for the id, no sender, and the owner's address as a plain variable", () => {
    const old = asFound(file(WRANGLER));
    // The faults are in the copy, and nowhere else.
    expect(old).not.toBe(file(WRANGLER));
    expect(old).toContain(`"database_id": "${PLACEHOLDER}"`);
    expect(old).toContain('"ADMIN_NOTIFY_EMAIL": ""');
    expect(old).not.toContain('MAIL_FROM');
    expect(wrongInConfig(old)).toEqual([
      said(`\`database_id\` is still the placeholder \`${PLACEHOLDER}\`, so no deploy can bind the database.`),
      A_SENDER('nothing'),
      A_SECRET('ADMIN_NOTIFY_EMAIL'),
    ]);
  });

  it('report an id that is neither the placeholder nor the one of a database', () => {
    const other = file(WRANGLER).replace(`"database_id": "${idIn(file(WRANGLER))}"`, '"database_id": "website-creator"');
    expect(other).not.toBe(file(WRANGLER));
    expect(wrongInConfig(other)).toEqual([said('`database_id` is "website-creator", and not the id of a database (a UUID).')]);
    // The id as it is: lower-case hex characters, in the five groups.
    expect(idIn(file(WRANGLER))).toMatch(UUID);
  });

  it("report a sender that is not Resend's test sender", () => {
    // The last two lines of `vars`, as the file has them.
    const tail = `    "TURNSTILE_EXPECTED_HOST": "",\n    "MAIL_FROM": "${SENDER}"\n`;
    for (const [lines, shown] of [
      ['    "TURNSTILE_EXPECTED_HOST": ""\n', 'nothing'],
      [`    "TURNSTILE_EXPECTED_HOST": "",\n    "MAIL_FROM": "hello@example.com"\n`, '"hello@example.com"'],
      [`    "TURNSTILE_EXPECTED_HOST": "",\n    "MAIL_FROM": ""\n`, '""'],
    ] as const) {
      const other = file(WRANGLER).replace(tail, lines);
      expect(other).not.toBe(file(WRANGLER));
      expect(wrongInConfig(other)).toEqual([A_SENDER(shown)]);
    }
  });

  it('report every setting the owner sets as a secret, the day it comes back as a plain variable', () => {
    // The address the owner is told at, as the issue found it: an empty plain variable.
    const empty = file(WRANGLER).replace(`    "MAIL_FROM": "${SENDER}"\n`, `    "MAIL_FROM": "${SENDER}",\n    "ADMIN_NOTIFY_EMAIL": ""\n`);
    expect(empty).not.toBe(file(WRANGLER));
    expect(wrongInConfig(empty)).toEqual([A_SECRET('ADMIN_NOTIFY_EMAIL')]);
    for (const name of SECRETS) {
      const other = file(WRANGLER).replace(`    "MAIL_FROM": "${SENDER}"\n`, `    "MAIL_FROM": "${SENDER}",\n    "${name}": "x"\n`);
      expect(other).not.toBe(file(WRANGLER));
      expect(wrongInConfig(other)).toEqual([A_SECRET(name)]);
    }
  });

  it('report a database binding that is not the one 5.1 creates: another name, another binding, none, or two', () => {
    const now = file(WRANGLER);
    expect(wrongInConfig(now.replace('"database_name": "website-creator",', '"database_name": "another-site",'))).toEqual([
      said('gives `another-site` for `database_name` of the D1 binding, and not `website-creator`.'),
    ]);
    expect(wrongInConfig(now.replace('"binding": "DB",', '"binding": "DATABASE",'))).toEqual([said('gives `DATABASE` for `binding` of the D1 binding, and not `DB`.')]);
    expect(wrongInConfig(now.replace('"migrations_dir": "migrations"', '"migrations_dir": "sql"'))).toEqual([
      said('gives `sql` for `migrations_dir` of the D1 binding, and not `migrations`.'),
    ]);
    const two = now.replace(/( {6}"migrations_dir": "migrations"\n {4}\})(\n {2}\],)/, `$1,\n    { "binding": "DB2", "database_name": "website-creator", "database_id": "${idIn(now)}", "migrations_dir": "migrations" }\n$2`);
    expect(two).not.toBe(now);
    expect(wrongInConfig(two)).toEqual([said('gives 2 D1 bindings, and the first deploy needs one: `DB` for `website-creator`.')]);
    const none = now.replace(/( {2}"d1_databases": \[[\s\S]*?\n {2}\],\n)/, '');
    expect(none).not.toBe(now);
    expect(wrongInConfig(none)).toEqual([said('gives 0 D1 bindings, and the first deploy needs one: `DB` for `website-creator`.')]);
  });

  it('report a file that is not JSON once its comments are taken out', () => {
    const broken = file(WRANGLER).replace('"observability": { "enabled": true },', '"observability": { "enabled": true }');
    expect(broken).not.toBe(file(WRANGLER));
    expect(wrongInConfig(broken)).toEqual([expect.stringMatching(/^wrangler\.jsonc: is not JSON once its comments are taken out: /)]);
  });

  it("report the block of Task 1.1 as Task 1.1 wrote it, against the file as it is, and the other way round", () => {
    // The file as the issue found it, with the `assets` Task 4.1 changed since: the block as Task 1.1 first wrote it.
    const first = asFound(file(WRANGLER)).replace(ASSETS_NOW.join('\n'), ASSETS_FIRST.join('\n'));
    expect(first).not.toBe(file(WRANGLER));
    const asTask11WroteIt = blockHolding(PLAN, linesOf(first));
    // The fault is in the copy of the plan, and nowhere else.
    expect(asTask11WroteIt).not.toEqual(PLAN);
    expect(wrongInBlock(asTask11WroteIt, file(WRANGLER))).toEqual([DIFFER(7, ASSETS_NOW[0], ASSETS_FIRST[0])]);
    expect(wrongInBlock(PLAN, first)).toEqual([DIFFER(7, ASSETS_FIRST[0], ASSETS_NOW[0])]);
    // The block beside a file that says the same: equal, so the reading says nothing.
    expect(wrongInBlock(asTask11WroteIt, first)).toEqual([]);
  });

  it('report a block that differs on one line, and say which', () => {
    const now = file(WRANGLER);
    const id = `      "database_id": "${idIn(now)}",`;
    const sender = `    "MAIL_FROM": "${SENDER}"`;
    const plan = blockOf(PLAN);
    if (!plan) throw new Error('plan.md gives no block of wrangler.jsonc in Task 1.1, so this fault cannot be planted.');
    const lineOf = (line: string): number => plan.body.indexOf(line) + 1;
    expect(lineOf(id)).toBeGreaterThan(0);
    expect(lineOf(sender)).toBeGreaterThan(0);
    const placeholder = editedInBlock(PLAN, id, `      "database_id": "${PLACEHOLDER}",`);
    expect(placeholder).not.toEqual(PLAN);
    expect(wrongInBlock(placeholder, now)).toEqual([DIFFER(lineOf(id), id, `      "database_id": "${PLACEHOLDER}",`)]);
    const address = editedInBlock(PLAN, sender, '    "ADMIN_NOTIFY_EMAIL": ""');
    expect(address).not.toEqual(PLAN);
    expect(wrongInBlock(address, now)).toEqual([DIFFER(lineOf(sender), sender, '    "ADMIN_NOTIFY_EMAIL": ""')]);
    // Both faults at once: the first line where they differ is said, and it is the one higher up.
    const both = editedInBlock(placeholder, sender, '    "ADMIN_NOTIFY_EMAIL": ""');
    expect(wrongInBlock(both, now)).toEqual([DIFFER(lineOf(id), id, `      "database_id": "${PLACEHOLDER}",`)]);
    expect(lineOf(id)).toBeLessThan(lineOf(sender));
    // A line more at the end of the block.
    const longer = blockHolding(PLAN, [...plan.body, '  "workers_dev": true']);
    expect(longer).not.toEqual(PLAN);
    expect(wrongInBlock(longer, now)).toEqual([DIFFER(plan.body.length + 1, undefined, '  "workers_dev": true')]);
    // A line more in the file: said on the file's side. Line 31 is where `vars` closes, and it gains a comma.
    const grown = now.replace('  }\n}\n', '  },\n  "workers_dev": true\n}\n');
    expect(grown).not.toBe(now);
    expect(linesOf(now)[plan.body.length - 2]).toBe('  }');
    expect(wrongInBlock(PLAN, grown)).toEqual([DIFFER(plan.body.length - 1, '  },', '  }')]);
  });

  it('report when Task 1.1 gives no such block, or two', () => {
    // The block taken away from a copy of the plan: the file is still there, and the reading says what is missing.
    const without = blockHolding(PLAN, null);
    expect(without.length).toBe(PLAN.length - planBody().length - 2);
    expect(wrongInBlock(without, file(WRANGLER))).toEqual([NO_BLOCK(0)]);
    // The block named by another line: the line above it no longer names the file.
    const at = blockOf(PLAN)?.line ?? 0;
    expect(PLAN[at - 4]).toMatch(ABOVE);
    const unnamed = PLAN.map((line, index): string => (index === at - 4 ? 'The settings of the Worker.' : line));
    expect(unnamed).not.toEqual(PLAN);
    expect(wrongInBlock(unnamed, file(WRANGLER))).toEqual([NO_BLOCK(0)]);
    // The block twice, each under a line that names the file.
    const twice = blockHolding(PLAN, planBody(), true);
    expect(twice.length - PLAN.length).toBe(planBody().length + 5);
    expect(wrongInBlock(twice, file(WRANGLER))).toEqual([NO_BLOCK(2)]);
  });
});

/** The lines of the block of `wrangler.jsonc` in Task 1.1, as the plan has it. */
function planBody(): string[] {
  const one = blockOf(PLAN);
  if (!one) throw new Error('plan.md gives no block of wrangler.jsonc in Task 1.1.');
  return one.body;
}
