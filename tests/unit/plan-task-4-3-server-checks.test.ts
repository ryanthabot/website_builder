import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/site/spec/content';
import { SECTION_TYPES, validateDesign, type Catalog, type Design, type DesignError, type SectionType } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '../../src/site/spec/schema';
import { validateContent, type ContentIssue, type IssueCode } from '../../src/site/spec/validate';
import { blocks, readPlan, section as sectionOf } from './plan-read';

// Issue #39. Task 4.3 of plan.md gives the tests of the routes that store a design, and Appendix J.1 says what each
// route answers. Before it was fixed, the row of `PUT /api/designs/:token` told the server to check nothing about the
// design and the wording it stores, the row of `POST /api/designs` told it to check the design only, and no test sent
// either route something that the page's own checks refuse. So a visitor could store a design the renderer throws on
// (Appendix F.1) and wording that breaks the rules. The owner's own browser then draws both, signed in, in a frame
// that is on the builder's own site (Task 3.2), and a download writes a link's target as it is (Appendix G.2).
//
// The plan's helpers and its test file are run here as the plan gives them. The server is replaced by a recorder,
// which writes down what each test sends, and Playwright's `expect` by one that fails nothing but writes down what
// each test hopes of each answer. `seed` is made by Task 1.8 and is not in the repository yet, so it is replaced by
// wording built from the rules as the plan's is built (Appendix B.5). Then the page's own checks, `validateDesign`
// and `validateContent` from the repository, run on what was sent.
//
// So this does not ask whether the words "invalid-content" are somewhere in the plan. It asks what the plan's tests
// would prove, and what they would let the server store.
//
// The blocks are found by their headings, not by line number, so that editing the plan does not break this.

const PLAN = readPlan();

// ---- reading the plan ----

/** Where a section of the plan is: from its heading to before the next heading of the same or a higher level. */
function rangeOf(lines: string[], heading: RegExp): [number, number] {
  const part = sectionOf(lines, heading);
  return [part.at + 1, part.at + part.lines.length];
}

/** One section of the plan, without its heading. */
const section = (lines: string[], heading: RegExp): string[] => lines.slice(...rangeOf(lines, heading));

const HEADING = { task: /^### Task 4\.3: /, j1: /^### J\.1 /, j2: /^### J\.2 /, admin: /^### Task 4\.10: / } as const;
/** The two files of test code Task 4.3 gives. */
const HELPERS_FILE = 'tests/helpers/server.ts';
const SPEC_FILE = 'tests/e2e/api/designs.spec.ts';

/** Where the TypeScript block is that follows the line of a plan which names a file. */
function blockRange(lines: string[], file: string): [number, number] {
  const named = lines.findIndex((line) => line === `\`${file}\`:`);
  // The blocks from the line that names the file on: the first of TypeScript is the file's.
  const first = named === -1 ? undefined : blocks({ at: named, lines: lines.slice(named) }).find((one) => one.lang === 'ts');
  if (named === -1 || !first) throw new Error(`plan.md does not give a closed TypeScript block for ${file}.`);
  const open = first.line - 2;
  return [open + 1, open + 1 + first.body.length];
}

/** A TypeScript block of the plan as the plan gives it. */
const fileOf = (lines: string[], file: string): string => `${lines.slice(...blockRange(lines, file)).join('\n')}\n`;

/** The cells of the row of a route in a table of the plan: the route, the body, the answer and the notes. */
function rowOf(lines: string[], route: string): string[] {
  const line = lines.find((one) => one.startsWith(`| \`${route}\` |`));
  if (!line) throw new Error(`plan.md has no row for \`${route}\` there.`);
  return line.split(/(?<!\\)\|/).map((cell) => cell.trim()).slice(1, -1);
}

/** What the last step of a task says: "Expected: PASS, 8 tests." */
function testsPromised(task: string[]): number {
  const count = /Expected: PASS, (\d+) tests/.exec(task.filter((line) => line.includes('Expected: PASS')).at(-1) ?? '');
  if (!count) throw new Error('Task 4.3 of plan.md does not say how many tests pass at its end.');
  return Number(count[1]);
}

// ---- what the page's own checks are run against ----

/** Stands in for the library Stage 2 builds: ten layouts of every type, one theme and one colour set. */
const CATALOG: Catalog = {
  layouts: { layoutsOf: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  themeIds: ['sunlit'],
  presetIds: ['teal-sun'],
};

const DEFAULT_SECTIONS: SectionType[] = ['header', 'hero', 'faq', 'contact', 'footer'];

/** A short value that passes its rule: never a hint, and never over a limit (the smallest is 8). */
const valueFor = (rule: FieldRule, at: number): unknown => {
  switch (rule.type) {
    case 'photo':
      return { photoId: `photo-${at}`, alt: 'A photo' };
    case 'price':
      return { kind: 'quote' };
    case 'button':
      return { label: 'Go', target: '#contact' };
    case 'url':
      return `https://example.com/${at}`;
    case 'email':
      // One address, as the rule of an email field asks (issue #76).
      return `hello${at}@example.com`;
    case 'target':
      return '#contact';
    case 'icon':
      return 'check';
    case 'boolean':
      return true;
    // A date is no text since issue #217: one of the forms its rule accepts.
    case 'date':
      return '2012';
    default:
      return `Test ${at}`;
  }
};

const setPath = (target: Record<string, unknown>, path: string, value: unknown): void => {
  const [head, ...rest] = path.split('.');
  if (!rest.length) {
    target[head!] = value;
    return;
  }
  const next = (target[head!] ??= {}) as Record<string, unknown>;
  setPath(next, rest.join('.'), value);
};

/**
 * Wording for one set of rules, every field filled, as the plan's `buildFixtureContent` fills it (Appendix B.5).
 * A list whose rule reads the item itself ("areas.*") holds values. A list whose rules read fields inside the item
 * ("items.*.name") holds objects.
 */
function wordingFor(fields: FieldRule[], lists: Record<string, ListRule>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const howMany = (rule: ListRule): number => Math.min(Math.max(rule.min, 1), rule.max);
  for (const [key, rule] of Object.entries(lists)) {
    if (key.includes('.*.')) continue;
    const off = key.length + 3;
    const itemRule = fields.find((one) => one.path === `${key}.*`);
    const itemFields = fields.filter((one) => one.path.startsWith(`${key}.*.`) && !one.path.slice(off).includes('.'));
    out[key] = Array.from({ length: howMany(rule) }, (_, at) =>
      itemRule ? valueFor(itemRule, at) : Object.fromEntries(itemFields.map((field) => [field.path.slice(off), valueFor(field, at)])),
    );
  }
  for (const [key, rule] of Object.entries(lists)) {
    if (!key.includes('.*.')) continue;
    const [outer, inner] = key.split('.*.') as [string, string];
    const itemRule = fields.find((one) => one.path === `${key}.*`);
    for (const item of (out[outer] as Record<string, unknown>[] | undefined) ?? []) {
      if (itemRule) item[inner] = Array.from({ length: howMany(rule) }, (_, at) => valueFor(itemRule, at));
    }
  }
  for (const rule of fields) {
    if (!rule.path.includes('*')) setPath(out, rule.path, valueFor(rule, 0));
  }
  return out;
}

/**
 * The design and wording a test starts from, as `seed(size, sections)` gives them. The wording is built from the
 * rules, as the plan's is, so it holds the lists whose items are texts (`areas`, `paragraphs`, `tags`, `features`).
 */
const SEED = (_size = 'default', sections: SectionType[] = DEFAULT_SECTIONS): { design: Design; content: Content; examples: Content } => {
  const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: sections.map((type) => ({ id: type, type, layout: 1 })) };
  const content = {
    site: wordingFor(SITE_RULES, SITE_LISTS),
    sections: Object.fromEntries(sections.map((type) => [type, wordingFor(SECTION_RULES[type].fields, SECTION_RULES[type].lists)])),
  } as unknown as Content;
  return { design, content: structuredClone(content), examples: structuredClone(content) };
};

// ---- the recorder ----

const ANSWERS = Symbol('which request an answer answers');

type Send = { test: string; method: string; path: string; data: unknown };
/** What a test hopes of the answer to one request: a matcher on its status or on its body. */
type Hope = { seq: number; matcher: string; negated: boolean; expected: unknown };
type Fixtures = { request: unknown };

/**
 * Stands for the body of an answer. Whatever a test reads from it is the same stand-in, so a test runs to its end.
 * Each hope it expresses on the way still names the request the answer belongs to.
 */
function standIn(seq: number): unknown {
  const proxy: unknown = new Proxy(() => undefined, {
    apply: () => proxy,
    get: (_target, name) => {
      if (name === ANSWERS) return seq;
      // Not a thenable, so "await" gives the stand-in itself.
      if (name === 'then') return undefined;
      // A private link, when a test writes one into a path.
      if (name === Symbol.toPrimitive) return () => 'link';
      return proxy;
    },
    has: (_target, name) => name === ANSWERS,
  });
  return proxy;
}

const seqOf = (value: unknown): number | undefined =>
  value !== null && (typeof value === 'object' || typeof value === 'function') && ANSWERS in value
    ? (value as Record<symbol, number>)[ANSWERS]
    : undefined;

/** What a test gets back from `expect`. It fails nothing; it only writes down. */
interface Hoping {
  toBe(expected: unknown): Hoping;
  toEqual(expected: unknown): Hoping;
  toMatchObject(expected: unknown): Hoping;
  toMatch(expected: unknown): Hoping;
  toContain(expected: unknown): Hoping;
  not: Hoping;
}

/** What running the plan's test file gave: its tests, what they sent, what they hoped, and which could not run to their end. */
interface Recorded {
  tests: { title: string; body: (fixtures: Fixtures) => Promise<void> }[];
  sends: Send[];
  hopes: Hope[];
  errors: string[];
  run: () => Promise<void>;
}

/** Loads the two blocks of the plan as modules, the way a builder would, with the server replaced by a recorder. */
async function record(helpers: string, spec: string): Promise<Recorded> {
  const sends: Send[] = [];
  const hopes: Hope[] = [];
  const tests: Recorded['tests'] = [];
  const errors: string[] = [];
  let prefix = '';
  let running = '(outside a test)';

  const answer =
    (method: string) =>
    (path: string, init?: { data?: unknown }): Record<string, unknown> => {
      const seq = sends.length;
      sends.push({ test: running, method, path, data: init?.data });
      const status = { [ANSWERS]: seq };
      return {
        status: () => status,
        ok: () => standIn(seq),
        headers: () => standIn(seq),
        text: async () => '',
        json: async () => standIn(seq),
      };
    };
  const request = {
    get: answer('GET'),
    put: answer('PUT'),
    post: answer('POST'),
    patch: answer('PATCH'),
    delete: answer('DELETE'),
  };

  const expectThatHopes = (actual: unknown): Hoping => {
    const on = (negated: boolean): Hoping => {
      const match =
        (matcher: string) =>
        (expected: unknown): Hoping => {
          const seq = seqOf(actual);
          if (seq !== undefined) {
            hopes.push({ seq, matcher, negated, expected });
          } else if (Array.isArray(actual)) {
            // "expect(codes).toEqual([403, 403, 429])": each answer with the status hoped for it.
            actual.forEach((item, at) => {
              const one = seqOf(item);
              if (one !== undefined) hopes.push({ seq: one, matcher, negated, expected: (expected as unknown[])[at] });
            });
          }
          return on(negated);
        };
      return {
        toBe: match('toBe'),
        toEqual: match('toEqual'),
        toMatchObject: match('toMatchObject'),
        toMatch: match('toMatch'),
        toContain: match('toContain'),
        // Made when a test asks for it, or each chain would make the other for ever.
        get not(): Hoping {
          return on(!negated);
        },
      };
    };
    return on(false);
  };

  const test = Object.assign(
    (title: string, body: (fixtures: Fixtures) => Promise<void>) => {
      tests.push({ title: prefix ? `${prefix} ${title}` : title, body });
    },
    {
      describe: (title: string, inside: () => void) => {
        const before = prefix;
        prefix = prefix ? `${prefix} ${title}` : title;
        inside();
        prefix = before;
      },
      beforeEach: () => undefined,
      afterEach: () => undefined,
    },
  );

  const crypto = { createHash, pbkdf2Sync, randomBytes };
  const standIns: Record<string, Record<string, unknown>> = {
    'node:crypto': crypto,
    '@playwright/test': { expect: expectThatHopes },
    '../fixtures/seed': { seed: SEED },
  };
  const moduleOf = async (source: string, names: Record<string, Record<string, unknown>>): Promise<Record<string, unknown>> => {
    const exports: Record<string, unknown> = {};
    const javascript = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const require = (name: string): Record<string, unknown> => {
      const found = names[name];
      if (!found) throw new Error(`The plan's test code asks for "${name}", which this test does not stand in for.`);
      return found;
    };
    // The body of an async function, so that a module may await at its top, as the spec does where it asks for `library()`.
    const run = new Function('require', 'exports', `return (async () => {\n${javascript}\n})();`) as (require: (name: string) => Record<string, unknown>, exports: Record<string, unknown>) => Promise<void>;
    await run(require, exports);
    return exports;
  };

  const server = await moduleOf(helpers, standIns);
  // The spec takes the helper, the fixture and the catalog through `library()` (K.3), as every test in Playwright does:
  // each is answered from here. The catalog stands in for the finished library, with ten layouts of every type.
  const through: Record<string, Record<string, unknown>> = {
    '/tests/helpers/server.ts': server,
    '/tests/fixtures/seed.ts': { seed: SEED },
    '/src/site/contract/catalog.ts': { catalog: CATALOG },
  };
  await moduleOf(spec, {
    ...standIns,
    '@playwright/test': { expect: expectThatHopes, test },
    '../../helpers/vite': {
      library: async (path: string) => {
        if (!(path in through)) throw new Error(`The plan's spec asks \`library()\` for "${path}", which this test does not stand in for.`);
        return through[path];
      },
    },
  });

  return {
    tests,
    sends,
    hopes,
    errors,
    run: async () => {
      for (const { title, body } of tests) {
        running = title;
        try {
          await body({ request });
        } catch (error) {
          errors.push(`${title}: ${(error as Error).message}`);
        }
      }
      running = '(outside a test)';
    },
  };
}

// ---- what the page's own checks say about what was sent ----

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What is at a path such as "links.0.target": through an object, and through a list by its number. */
const valueAt = (root: unknown, path: string): unknown =>
  path.split('.').reduce((at: unknown, key: string) => (at !== null && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined), root);

/** The path of the rule an issue's path comes from: "social.0.url" is "social.*.url". */
const rulePath = (path: string): string => path.replace(/\.\d+(?=\.|$)/g, '.*');

/**
 * Whether every list the rules name is a list, and, where a rule reads a field inside its items, whether every item
 * is an object. A list whose rule reads the item itself ("areas.*") holds texts, or a photo, which `validateContent`
 * reads, so its items are not looked at. `where` names the place for the report.
 */
function listsThatAreNot(root: unknown, path: string[], where: string, itemsHoldFields: boolean, out: string[]): void {
  const [head, ...rest] = path;
  if (head === undefined) {
    if (root === undefined || root === null) return;
    if (!Array.isArray(root)) out.push(`${where} is not a list`);
    else if (itemsHoldFields && root.some((item) => !isObject(item))) out.push(`${where} holds something that is not an item`);
    return;
  }
  if (head === '*') {
    if (!Array.isArray(root)) return;
    root.forEach((item, at) => listsThatAreNot(item, rest, `${where}.${at}`, itemsHoldFields, out));
    return;
  }
  listsThatAreNot(isObject(root) ? root[head] : undefined, rest, where ? `${where}.${head}` : head, itemsHoldFields, out);
}

type Faults = {
  /** What stops the design: the errors of `validateDesign`. */
  design: DesignError[];
  /** The body itself is not JSON or not an object, so there is nothing to check. */
  body: boolean;
  /** Wording the checks cannot read: they would throw, or report nothing. */
  shape: string[];
  /** What is wrong with the wording: the issues of `validateContent`. */
  issues: ContentIssue[];
  /** The value each issue is about, as "footer:links.0.target". */
  values: Record<string, unknown>;
  /** The type of each section, by id. */
  types: Record<string, SectionType>;
};

const NO_FAULTS = (design: DesignError[] = []): Faults => ({ design, body: false, shape: [], issues: [], values: {}, types: {} });

/** What the page's own checks say about a body of `{ design, content }`. */
function faultsOf(data: unknown): Faults {
  if (!isObject(data)) return { ...NO_FAULTS(), body: true, shape: ['the body is not JSON or not an object'] };
  const checked = validateDesign(data.design, CATALOG);
  if (!checked.ok) return NO_FAULTS(checked.errors);
  const { design } = checked;
  const content = data.content;
  const types = Object.fromEntries(design.sections.map((one) => [one.id, one.type]));

  // validateContent reads the shape and does not check it: it throws on a wording with no "sections", and it
  // reports nothing where a list should be. So the shape is read here first, as the server has to read it.
  const shape: string[] = [];
  if (!isObject(content)) return { ...NO_FAULTS(), shape: ['content is not an object'], types };
  if (!isObject(content.site)) shape.push('content.site is not an object');
  if (!isObject(content.sections)) shape.push('content.sections is not an object');
  const places: [string, FieldRule[], Record<string, ListRule>, unknown][] = [['site', SITE_RULES, SITE_LISTS, content.site]];
  for (const one of design.sections) {
    const rules = SECTION_RULES[one.type];
    const wording = isObject(content.sections) ? content.sections[one.id] : undefined;
    if (wording !== undefined && !isObject(wording)) shape.push(`content.sections.${one.id} is not an object`);
    places.push([one.id, rules.fields, rules.lists, wording]);
  }
  for (const [id, fields, lists, root] of places) {
    for (const path of Object.keys(lists)) {
      // An item must be an object only where a rule reads a field inside it: "items.*.name", not "areas.*".
      const itemsHoldFields = fields.some((rule) => rule.path.startsWith(`${path}.*.`));
      listsThatAreNot(root, path.split('.'), id, itemsHoldFields, shape);
    }
  }
  if (shape.length) return { ...NO_FAULTS(), shape, types };

  const issues = validateContent(content as unknown as Content, design);
  // The value each issue is about: from the site, or from the section's own wording.
  const values: Record<string, unknown> = {};
  const sections: Record<string, unknown> = content.sections as Record<string, unknown>;
  for (const issue of issues) {
    const root = issue.sectionId === 'site' ? content.site : sections[issue.sectionId];
    values[`${issue.sectionId}:${issue.path}`] = valueAt(root, issue.path);
  }
  return { ...NO_FAULTS(), issues, values, types };
}

/** The codes that are about something missing. A draft may still miss things. */
const MISSING: IssueCode[] = ['REQUIRED', 'TOO_FEW'];

/** What the server must answer, as issue #39 asks the plan to say. */
type Must = 'invalid-design' | 'invalid-content' | 'a 400' | 'may be stored';
const mustOf = (faults: Faults): Must =>
  faults.design.length
    ? 'invalid-design'
    : faults.shape.length
      ? 'a 400'
      : faults.issues.some((issue) => !MISSING.includes(issue.code))
        ? 'invalid-content'
        : 'may be stored';

// ---- what each test hopes ----

type Hoped = { status: number | undefined; ok: boolean | undefined; error: string | undefined; codes: unknown[]; any: boolean };

function hopedOf(hopes: Hope[], seq: number): Hoped {
  const mine = hopes.filter((hope) => hope.seq === seq && !hope.negated);
  // A status is hoped on its own, or as one of a list: "expect(codes).toEqual([403, 403, 429])".
  const status = mine.find((hope) => ['toBe', 'toEqual'].includes(hope.matcher) && typeof hope.expected === 'number')?.expected;
  const bodies = mine.flatMap((hope) => (['toMatchObject', 'toEqual'].includes(hope.matcher) && isObject(hope.expected) ? [hope.expected] : []));
  return {
    status: typeof status === 'number' ? status : undefined,
    ok: bodies.find((body) => typeof body.ok === 'boolean')?.ok as boolean | undefined,
    error: bodies.find((body) => typeof body.error === 'string')?.error as string | undefined,
    codes: bodies.flatMap((body) => [body.errors, body.issues]).filter(Array.isArray).map((list) => list.map((one) => (isObject(one) ? one.code : one)).join(', ')),
    any: mine.length > 0,
  };
}

type Verdict = 'accepted' | 'refused' | 'not hoped';
/** What a test hopes the server did with a request, when it says: stored, or refused. */
const verdictOf = (hoped: Hoped): Verdict => {
  if (hoped.status !== undefined) return hoped.status < 300 ? 'accepted' : 'refused';
  if (hoped.error !== undefined) return 'refused';
  if (hoped.ok !== undefined) return hoped.ok ? 'accepted' : 'refused';
  return 'not hoped';
};

type Stored = { seq: number; test: string; method: string; data: unknown; faults: Faults; must: Must; hoped: Hoped; verdict: Verdict };

/** `POST /api/designs` and `PUT /api/designs/:token`: the two public routes that store a design and wording. */
const stores = (send: Send): boolean =>
  (send.method === 'POST' && send.path === '/api/designs') || (send.method === 'PUT' && /^\/api\/designs\/[^/]+$/.test(send.path));

const SCRIPT = /^\s*javascript:/i;
const keyOf = (issue: ContentIssue): string => `${issue.sectionId}:${issue.path}`;

/** Whether an issue is about a script address. */
const isScript = (one: Stored, issue: ContentIssue): boolean => SCRIPT.test(String(one.faults.values[keyOf(issue)]));

/** Whether an issue is about a link of the footer: "links.3.target". */
const isFooterLink = (one: Stored, issue: ContentIssue): boolean =>
  one.faults.types[issue.sectionId] === 'footer' && /(^|\.)links\.\d+\.target$/.test(issue.path);

/** Whether an issue is about a field the rules ask a web address for. */
const isWebAddress = (one: Stored, issue: ContentIssue): boolean => {
  const rules = issue.sectionId === 'site' ? SITE_RULES : SECTION_RULES[one.faults.types[issue.sectionId] ?? 'header'].fields;
  return rules.some((rule) => rule.path === rulePath(issue.path) && rule.type === 'url');
};

const saidOf = (one: Stored): string =>
  [
    one.hoped.status === undefined
      ? one.hoped.ok === undefined
        ? 'nothing hoped'
        : `hoped ${one.hoped.ok ? 'ok: true' : 'ok: false'}${one.hoped.error ? ` ${one.hoped.error}` : ''}`
      : `hoped ${one.hoped.status}${one.hoped.error ? ` ${one.hoped.error}` : ''}`,
    one.faults.design.length ? `design: ${one.faults.design.map((error) => error.code).join(', ')}` : 'design passes',
    one.faults.shape.length ? `shape: ${one.faults.shape.join(', ')}` : '',
    one.faults.issues.length
      ? `wording: ${one.faults.issues.map((issue) => `${issue.code} ${keyOf(issue)} ${JSON.stringify(one.faults.values[keyOf(issue)])}`).join('; ')}`
      : 'wording passes',
    `the server must answer: ${one.must}`,
  ]
    .filter(Boolean)
    .join(' | ');

// ---- one reading of a plan ----

type Read = { task: string[]; j1: string[]; j2: string[]; admin: string[]; run: Recorded; storing: Stored[] };

/** Reads a plan as this test reads it: its sections, what its test file sends, and what the page's own checks say about that. */
async function readThePlan(lines: string[]): Promise<Read> {
  const task = section(lines, HEADING.task);
  const run = await record(fileOf(task, HELPERS_FILE), fileOf(task, SPEC_FILE));
  await run.run();
  const storing = run.sends
    .map((send, seq) => ({ send, seq }))
    .filter(({ send }) => stores(send))
    .map(({ send, seq }): Stored => {
      const faults = faultsOf(send.data);
      const hoped = hopedOf(run.hopes, seq);
      return { seq, test: send.test, method: send.method, data: send.data, faults, must: mustOf(faults), hoped, verdict: verdictOf(hoped) };
    });
  return { task, j1: section(lines, HEADING.j1), j2: section(lines, HEADING.j2), admin: section(lines, HEADING.admin), run, storing };
}

/** The numbers of one reading. They are the report, and they go with every failure. */
function summary(read: Read): string {
  const puts = read.storing.filter((one) => one.method === 'PUT');
  return [
    `The test file Task 4.3 gives has ${read.run.tests.length} tests. The plan promises ${testsPromised(read.task)}. ${read.run.errors.length} could not run to their end.`,
    `They send ${puts.length} PUT and ${read.storing.length - puts.length} POST to the routes that store a design and wording.`,
    `PUT that the checks say must be refused: ${puts.filter((one) => one.must !== 'may be stored').length}. Hoped refused: ${puts.filter((one) => one.verdict === 'refused').length}.`,
    ...read.storing.map((one) => `  ${one.seq}. [${one.method}] in "${one.test}": ${saidOf(one)}`),
  ].join('\n');
}

// ---- the checks ----

/** One check of the plan: its name, and what is wrong, or nothing. */
type Check = { name: string; problems: (read: Read) => string[] };

const NAME = {
  runs: 'each run to their end against the recorder, and are as many as the plan promises',
  hopes: "never hope the server stores what the page's own checks refuse, nor refuse what they accept",
  scriptLink: 'refuse a PUT whose footer link goes to a script address, and then read the design again',
  design: 'refuse a PUT whose design does not validate',
  tooLong: 'refuse a PUT with a text over its limit',
  lenient: 'still store a PUT whose wording only misses things',
  scriptAddress: 'refuse a POST with a script address where a web address is asked for',
  shapeBody: 'refuse a PUT or a POST whose wording is not of the shape the checks read',
  notJson: 'refuse a PUT or a POST whose body is not JSON, or not an object',
  textLists: 'store wording whose lists hold texts: areas, paragraphs, badges, tags and features',
  putRow: 'J.1: the row of PUT says what is refused, and with which code',
  postRow: 'J.1: the row of POST says what is refused, and with which code',
  adminRow: "J.2: the row of the admin's own route says it runs the same checks",
  server: 'Task 4.3: the server runs both checks itself, on POST and on PUT, and never trusts the browser',
  shapeItems: 'Task 4.3: an item of a list must be an object only where a rule reads a field inside it',
  shape: 'Task 4.3: a body that is not JSON, or not of the right shape, answers 400 and is never a 500',
  proof: 'Task 4.3: each refusal is proven to fail without the check',
} as const;

const puts = (read: Read, pick: (one: Stored) => boolean): Stored[] => read.storing.filter((one) => one.method === 'PUT' && pick(one));
const listed = (found: Stored[]): string => found.map((one) => `  [${one.method}] in "${one.test}": ${saidOf(one)}`).join('\n');

/** The lists whose rule reads the item itself, so their items are texts. */
const TEXT_LISTS = ['site.areas', 'location.areas', 'about.paragraphs', 'about.badges', 'offers.items.*.tags', 'pricing.plans.*.features'] as const;

/** Which of the lists that hold texts a body's wording holds, each as a list of texts. */
function textListsIn(one: Stored): string[] {
  if (!isObject(one.data) || !isObject(one.data.content)) return [];
  const site = one.data.content.site;
  const sections = isObject(one.data.content.sections) ? one.data.content.sections : {};
  const texts = (value: unknown): boolean => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');
  const inItems = (list: unknown, field: string): boolean => (Array.isArray(list) ? list : []).some((item) => isObject(item) && texts(item[field]));
  const found: string[] = [];
  if (isObject(site) && texts(site.areas)) found.push('site.areas');
  for (const [id, type] of Object.entries(one.faults.types)) {
    const wording = sections[id];
    if (!isObject(wording)) continue;
    if (type === 'location' && texts(wording.areas)) found.push('location.areas');
    if (type === 'about' && texts(wording.paragraphs)) found.push('about.paragraphs');
    if (type === 'about' && texts(wording.badges)) found.push('about.badges');
    if (type === 'offers' && inItems(wording.items, 'tags')) found.push('offers.items.*.tags');
    if (type === 'pricing' && inItems(wording.plans, 'features')) found.push('pricing.plans.*.features');
  }
  return found;
}

const ON_THE_TESTS: Check[] = [
  {
    name: NAME.runs,
    problems: (read) => [
      ...read.run.errors,
      ...(read.run.tests.length === testsPromised(read.task) ? [] : [`There are ${read.run.tests.length}, not ${testsPromised(read.task)}.`]),
    ],
  },
  {
    name: NAME.hopes,
    problems: (read) =>
      read.storing
        .filter((one) => {
          if (one.verdict === 'accepted') return one.must !== 'may be stored';
          if (one.verdict !== 'refused') return false;
          if (one.must === 'may be stored') return ['invalid-design', 'invalid-content'].includes(one.hoped.error ?? '');
          if (one.must === 'a 400') return false;
          return one.hoped.error !== undefined && one.hoped.error !== one.must;
        })
        .map((one) => `[${one.method}] in "${one.test}": ${saidOf(one)}`),
  },
  {
    name: NAME.scriptLink,
    problems: (read) => {
      const sent = puts(read, (one) => one.faults.issues.some((issue) => issue.code === 'BAD_FORMAT' && isFooterLink(one, issue) && isScript(one, issue)));
      if (!sent.length) return ['No test of Task 4.3 sends a PUT with a script address as the target of a footer link.'];
      const refused = sent.filter((one) => one.hoped.status === 400 && one.hoped.error === 'invalid-content');
      // "A GET then shows the wording that was there before."
      const readAgain = sent.filter((one) =>
        read.run.sends.some(
          (send, seq) => seq > one.seq && send.test === one.test && send.method === 'GET' && /^\/api\/designs\/[^/]+$/.test(send.path) && hopedOf(read.run.hopes, seq).any,
        ),
      );
      return [
        ...(refused.length ? [] : [`Not one of them is hoped to answer 400 invalid-content:\n${listed(sent)}`]),
        ...(readAgain.length ? [] : [`In none of them does a GET follow, with something hoped of its answer:\n${listed(sent)}`]),
      ];
    },
  },
  {
    name: NAME.design,
    problems: (read) => {
      const sent = puts(read, (one) => one.must === 'invalid-design');
      if (!sent.length) return ['No test of Task 4.3 sends a PUT with a design that does not validate.'];
      return sent.some((one) => one.hoped.status === 400 && one.hoped.error === 'invalid-design') ? [] : [`Not one of them is hoped to answer 400 invalid-design:\n${listed(sent)}`];
    },
  },
  {
    name: NAME.tooLong,
    problems: (read) => {
      const sent = puts(read, (one) => one.faults.issues.some((issue) => issue.code === 'TOO_LONG'));
      if (!sent.length) return ['No test of Task 4.3 sends a PUT with a text over its limit.'];
      return sent.some((one) => one.hoped.status === 400 && one.hoped.error === 'invalid-content') ? [] : [`Not one of them is hoped to answer 400 invalid-content:\n${listed(sent)}`];
    },
  },
  {
    name: NAME.lenient,
    problems: (read) => {
      const sent = puts(read, (one) => one.must === 'may be stored' && one.faults.issues.length > 0);
      if (!sent.length) return ['No test of Task 4.3 sends a PUT whose wording only misses things.'];
      return sent.some((one) => one.verdict === 'accepted' && one.hoped.status === 200) ? [] : [`Not one of them is hoped to answer 200:\n${listed(sent)}`];
    },
  },
  {
    name: NAME.scriptAddress,
    problems: (read) => {
      const sent = read.storing.filter((one) => one.method === 'POST' && one.faults.issues.some((issue) => issue.code === 'BAD_FORMAT' && isWebAddress(one, issue) && isScript(one, issue)));
      return sent.length && sent.some((one) => one.hoped.status === 400) ? [] : ['No test of Task 4.3 sends a POST, hoped to answer 400, with a script address as a web address.'];
    },
  },
  {
    // validateContent reads a body's shape and does not check it: it throws on some, and reports nothing on most.
    // So wording of the wrong shape needs a test of its own, or nothing shows the server refuses it.
    name: NAME.shapeBody,
    problems: (read) => {
      const sent = read.storing.filter((one) => one.must === 'a 400' && !one.faults.body);
      return sent.length && sent.some((one) => one.verdict === 'refused' && one.hoped.status === 400)
        ? []
        : ['No test of Task 4.3 sends a PUT or a POST, hoped to answer 400, with wording that is not of the shape the checks read.'];
    },
  },
  {
    name: NAME.notJson,
    problems: (read) => {
      const sent = read.storing.filter((one) => one.faults.body);
      return sent.length && sent.some((one) => one.verdict === 'refused' && one.hoped.status === 400)
        ? []
        : ['No test of Task 4.3 sends a PUT or a POST, hoped to answer 400, with a body that is not JSON or not an object.'];
    },
  },
  {
    // Six lists hold texts, which validateContent accepts. A server that makes every item of every list an object
    // refuses them (review of #40). So a test must store wording that holds them.
    name: NAME.textLists,
    problems: (read) =>
      read.storing.some((one) => one.verdict === 'accepted' && one.must === 'may be stored' && textListsIn(one).length === TEXT_LISTS.length)
        ? []
        : [
            `No test of Task 4.3 sends, hoped to be stored, wording that holds every list whose items are texts: ${TEXT_LISTS.join(', ')}. The lists are left to validateContent, which accepts them.`,
          ],
  },
];

/** What a row of J.1 must say: both codes, and that a draft may still miss things. The functions' names belong to Task 4.3. */
function unsaid(text: string, where: string): string[] {
  const words = ['invalid-design', 'invalid-content'].filter((word) => !text.includes(word));
  const lenient = ['REQUIRED', 'TOO_FEW', 'missing'].some((word) => text.includes(word));
  return [...words.map((word) => `"${word}"`), ...(lenient ? [] : ['that a draft may still miss things (`REQUIRED`, `TOO_FEW`)'])].map(
    (what) => `${where} does not say ${what}. It says: ${text}`,
  );
}

const ADMIN_ROUTE = 'PUT /api/admin/designs/:id/content';

const ON_THE_WORDS: Check[] = [
  {
    name: NAME.putRow,
    problems: (read) => unsaid(rowOf(read.j1, 'PUT /api/designs/:token')[3] ?? '', 'The row of `PUT /api/designs/:token` in J.1'),
  },
  {
    name: NAME.postRow,
    problems: (read) => unsaid(rowOf(read.j1, 'POST /api/designs')[3] ?? '', 'The row of `POST /api/designs` in J.1'),
  },
  {
    name: NAME.adminRow,
    problems: (read) => {
      const said = [rowOf(read.j2, ADMIN_ROUTE)[3] ?? '', ...read.admin.filter((line) => line.includes(ADMIN_ROUTE))];
      const names = (text: string): boolean =>
        (text.includes('validateDesign') || text.includes('invalid-design')) && (text.includes('validateContent') || text.includes('invalid-content'));
      return said.some((text) => names(text) || /same checks/.test(text))
        ? []
        : [`Nothing the plan says about \`${ADMIN_ROUTE}\` says whether the server runs validateDesign and validateContent on it:\n${said.join('\n')}`];
    },
  },
  {
    name: NAME.server,
    problems: (read) => {
      const said = read.task.join('\n');
      const missing = ['validateDesign', 'validateContent', 'invalid-design', 'invalid-content', 'BAD_FORMAT', 'TOO_LONG', 'TOO_MANY', 'EXAMPLE_FACT', 'REQUIRED', 'TOO_FEW'].filter(
        (word) => !said.includes(word),
      );
      const trusts = read.task.some((line) => /\bserver\b/.test(line) && /\bbrowser\b/.test(line));
      return [
        ...missing.map((word) => `Task 4.3 does not say "${word}".`),
        ...(trusts ? [] : ['No line of Task 4.3 says, of the server and the browser, that the server runs the checks and does not trust a check the browser made.']),
      ];
    },
  },
  {
    name: NAME.shape,
    problems: (read) =>
      read.task.some((line) => line.includes('JSON') && line.includes('400') && line.includes('500'))
        ? []
        : ['No line of Task 4.3 says that a body which is not JSON, or not of the right shape, answers 400 and never 500.'],
  },
  {
    name: NAME.proof,
    problems: (read) =>
      read.task.some((line) => /\bfail/i.test(line) && /\bwithout\b/.test(line) && /\bcheck/.test(line))
        ? []
        : ['No line of Task 4.3 says that the tests of the refusals fail without the check.'],
  },
  {
    // Read as "every item of every list is an object", the bullet refused areas, paragraphs, badges, tags and
    // features, which hold texts and which validateContent accepts (the review of #40).
    name: NAME.shapeItems,
    problems: (read) => [
      ...(read.task.some((line) => /\bitem\b/.test(line) && /\bobject\b/.test(line) && /\bfield\b/.test(line))
        ? []
        : ['No line of Task 4.3 says that an item must be an object where a rule reads a field inside the item.']),
      ...(read.task.some((line) => /\bitem itself\b/.test(line) && /validateContent/.test(line))
        ? []
        : ['No line of Task 4.3 says that a list whose rule reads the item itself is left to validateContent.']),
    ],
  },
];

const GROUPS: { title: string; checks: Check[] }[] = [
  { title: 'the tests plan.md gives Task 4.3, run as the plan gives them', checks: ON_THE_TESTS },
  { title: 'what plan.md tells the server', checks: ON_THE_WORDS },
];

type Audit = { read: Read; failed: Map<string, string[]> };

/** Runs every check on a plan. A check that passes is left out of `failed`. */
async function audit(lines: string[]): Promise<Audit> {
  const plan = await readThePlan(lines);
  const failed = new Map<string, string[]>();
  for (const check of GROUPS.flatMap((group) => group.checks)) {
    const problems = check.problems(plan);
    if (problems.length) failed.set(check.name, problems);
  }
  return { read: plan, failed };
}

const BASE = await audit(PLAN);

console.log(`plan.md as it is: ${GROUPS.flatMap((group) => group.checks).length - BASE.failed.size} of ${GROUPS.flatMap((group) => group.checks).length} checks pass.`);
console.log(summary(BASE.read));

for (const { title, checks } of GROUPS) {
  describe(title, () => {
    for (const check of checks) {
      it(check.name, () => {
        expect(BASE.failed.get(check.name) ?? [], summary(BASE.read)).toEqual([]);
      });
    }
  });
}

// The reading of the shape is this test's own, so it is held here to wording that is known to be good and wording
// that is known to be bad. Read as "every item of every list is an object", it refused the six lists that hold
// texts, which the page's own check accepts (the review of #40).

describe("the test's own reading of the shape", () => {
  const whole = SEED('default', [...SECTION_TYPES]);
  /** The wording of every section, with one value replaced. */
  const body = (path: string, value: unknown): { design: Design; content: unknown } => {
    const content = structuredClone(whole.content) as unknown as Record<string, unknown>;
    setPath(content, path, value);
    return { design: whole.design, content };
  };

  it("starts from wording that passes the page's own checks, on every section type", () => {
    expect(validateDesign(whole.design, CATALOG).ok).toBe(true);
    expect(validateContent(whole.content, whole.design)).toEqual([]);
    expect(faultsOf(whole).shape).toEqual([]);
  });

  it('lets a list whose rule reads the item itself hold texts, as validateContent does', () => {
    for (const [path, value] of [
      ['site.areas', ['Northside', 'Bakertown']],
      ['sections.location.areas', ['Northside']],
      ['sections.about.paragraphs', ['We started with one van.']],
      ['sections.about.badges', ['Family run']],
      ['sections.offers.items.0.tags', ['Vegan', 'Popular']],
      ['sections.pricing.plans.0.features', ['One page', 'Two pages']],
    ] as const) {
      const faults = faultsOf(body(path, [...value]));
      expect(faults.shape, path).toEqual([]);
      expect(faults.issues, path).toEqual([]);
      expect(mustOf(faults), path).toBe('may be stored');
    }
  });

  it('still reads a list that is not a list, and an item that should hold fields and does not', () => {
    for (const [path, value, said] of [
      ['site.areas', 'Northside, Bakertown', 'site.areas is not a list'],
      ['site.areas', 5, 'site.areas is not a list'],
      ['sections.offers.items.0.tags', 'Vegan', 'offers.items.0.tags is not a list'],
      ['sections.pricing.plans.0.features', 'One page', 'pricing.plans.0.features is not a list'],
      ['sections.faq.items', [5], 'faq.items holds something that is not an item'],
      ['sections.footer.links', ['javascript:alert(1)'], 'footer.links holds something that is not an item'],
    ] as const) {
      expect(faultsOf(body(path, value)).shape, path).toContain(said);
    }
  });

  it('leaves a wrong kind inside a list of texts to validateContent, which refuses it', () => {
    const faults = faultsOf(body('sections.about.paragraphs', ['We started with one van.', 5]));
    expect(faults.shape).toEqual([]);
    expect(faults.issues.map((issue) => `${issue.code} ${issue.sectionId}:${issue.path}`)).toEqual(['BAD_FORMAT about:paragraphs.1']);
    expect(mustOf(faults)).toBe('invalid-content');
  });
});

// What follows proves that each check above can fail, as vision.md asks of every check. One thing the plan must say,
// or one thing its tests must send, is taken out of a copy. Exactly the checks that are about it must then fail, and
// no other. The plan's own lines are never touched.

/** A copy of the plan with `words` taken out of every line `picks`. */
const without = (lines: string[], picks: (line: string, at: number) => boolean, words: RegExp): string[] => {
  const gone = new RegExp(words.source, 'gi');
  return lines.map((line, at) => (picks(line, at) ? line.replace(gone, '') : line));
};

/** A copy of the plan with `words` in every line `picks` replaced by `by`. */
const swapped = (lines: string[], picks: (line: string, at: number) => boolean, words: RegExp, by: string): string[] => {
  const all = new RegExp(words.source, 'gi');
  return lines.map((line, at) => (picks(line, at) ? line.replace(all, by) : line));
};

/** Whether a line is in a run of lines of the plan, by where the run is. */
const inRange =
  ([start, end]: [number, number]): ((line: string, at: number) => boolean) =>
  (_line, at) =>
    at >= start && at < end;

/** The lines of Task 4.3 in plan.md, and those of the test file it gives. */
const taskAt = rangeOf(PLAN, HEADING.task);
const specAt = blockRange(section(PLAN, HEADING.task), SPEC_FILE);
const TASK_LINES = inRange(taskAt);
const SPEC_LINES = inRange([taskAt[0] + specAt[0], taskAt[0] + specAt[1]]);

/** A known-bad copy: what is taken out, the copy, and the checks that must fail on it. */
type Planted = { what: string; plant: (lines: string[]) => string[]; fails: string[] };

const PLANTED: Planted[] = [
  {
    what: 'the content check is taken out of the row of PUT in J.1',
    plant: (lines) => without(lines, (line) => line.startsWith('| `PUT /api/designs/:token` |'), /validateContent|invalid-content/),
    fails: [NAME.putRow],
  },
  {
    what: 'the content check is taken out of the row of POST in J.1',
    plant: (lines) => without(lines, (line) => line.startsWith('| `POST /api/designs` |'), /validateContent|invalid-content/),
    fails: [NAME.postRow],
  },
  {
    what: "the checks are taken out of what the plan says about the admin's own route",
    plant: (lines) => without(lines, (line) => line.includes(ADMIN_ROUTE), /validateContent|invalid-content|same checks/),
    fails: [NAME.adminRow],
  },
  {
    what: 'the browser is no longer named in Task 4.3',
    plant: (lines) => without(lines, (_line, at) => TASK_LINES(_line, at), /\bbrowser\b/),
    fails: [NAME.server],
  },
  {
    what: '"500" is taken out of the lines of Task 4.3 that speak of a body that is not JSON',
    plant: (lines) => without(lines, (line, at) => TASK_LINES(line, at) && line.includes('JSON') && line.includes('400'), /500/),
    fails: [NAME.shape],
  },
  {
    what: '"without" is taken out of the lines of Task 4.3 that speak of a test that fails',
    plant: (lines) => without(lines, (line, at) => TASK_LINES(line, at) && /\bfail/i.test(line) && /\bcheck/.test(line), /\bwithout\b/),
    fails: [NAME.proof],
  },
  {
    // The tests then hope the server refuses wording that passes the checks.
    what: 'every script address in the test file is made into a web address',
    plant: (lines) => swapped(lines, (line, at) => SPEC_LINES(line, at), /javascript:/, 'https://'),
    fails: [NAME.hopes, NAME.scriptLink, NAME.scriptAddress],
  },
  {
    // The bullet as it first read: every item of a list an object. That refuses the six lists that hold texts.
    what: 'the shape bullet is put back as it first read, that every item of a list must be an object',
    plant: (lines) =>
      lines.map((line) =>
        line.startsWith('- Where a rule reads a field inside the item of a list')
          ? '- Where a rule names a list (`items`, `plans.*.features`), it holds something that is not a list, or an item of it is not an object. The path of the issue is the list: `items`, `plans.2.features`.'
          : line.startsWith('Nothing else is read.')
            ? 'Nothing else is read. A value that is there but of the wrong kind is left to `validateContent`, as it is on the page.'
            : line,
      ),
    fails: [NAME.shapeItems],
  },
];

/** The checks that fail on a copy and not on the plan, by name and in a steady order. */
const newlyFailed = (copy: Audit): string[] => [...copy.failed.keys()].filter((name) => !BASE.failed.has(name)).sort();

describe('the same checks on copies of plan.md with one thing taken out', () => {
  for (const { what, plant, fails } of PLANTED) {
    it(`report only their own check when ${what}`, async () => {
      const copy = plant(PLAN);
      // The fault is in the copy, and nowhere else.
      expect(copy.join('\n'), 'So this known-bad example cannot be planted in a copy of plan.md.').not.toBe(PLAN.join('\n'));
      expect(newlyFailed(await audit(copy)), summary(BASE.read)).toEqual([...fails].sort());
    });
  }
});
