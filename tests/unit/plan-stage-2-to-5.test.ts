import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/site/contract/catalog';
import { renderBody } from '../../src/site/generator/render';
import type { Content } from '../../src/site/spec/content';
import { validateDesign } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { seed } from '../fixtures/seed';
import { blocks, edited, readPlan, section, table, testsOf, type Block, type Plan } from './plan-read';

/**
 * Issue #46. Three pull requests changed plan.md on one day (#35, #40 and #41), and eight places in Stage 2 to 5 did not
 * follow. This test holds the plan to each of them, by reading it and by running what can be run.
 *
 * What is read: the sentences of J.1 and J.2, the rows of their tables, the prose of Tasks 1.5, 2.3, 3.1, 3.6, 4.3 and
 * 4.7, the table of Stage 2, D.5, and every object literal in the plan that is given as a `RenderContext`.
 *
 * What is run: the test code the plan gives for Tasks 3.6, 4.3 and 4.7, as the plan gives it. The server and the page are
 * replaced by recorders, which write down what each test sends and what it hopes of each answer, and `expect` by one that
 * fails nothing. Then the repository's own checks, `validateDesign` and `validateContent`, run on what was sent, and the
 * context of Task 3.2's test runs through the real `renderBody`. So this does not ask whether the words "invalid-json" are
 * somewhere in the plan. It asks what the plan's tests would prove.
 *
 * Each fault of the issue is then put back into a copy of the plan, in memory only, and the checks about it, and no
 * others, must fail: so no check passes by looking at nothing. A section is found by its heading, a block by the line
 * above it or by its place in its task, and a task by its number, never by line number.
 */

const PLAN = readPlan();

// ---------- where things are in the plan ----------

const headingOfTask = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);
const taskOf = (plan: Plan, id: string): string[] => section(plan, headingOfTask(id)).lines;
/** The lines of a section that are prose: its table is left out. */
const proseOf = (plan: Plan, heading: RegExp): string[] => section(plan, heading).lines.filter((line) => !line.startsWith('|'));
/** The block of a section whose line above names `file`, as "tests/helpers/server.ts:". */
function namedBlock(plan: Plan, heading: RegExp, file: string): Block {
  const found = blocks(section(plan, heading)).find((one) => one.before === `\`${file}\`:`);
  if (!found) throw new Error(`plan.md gives no block under ${heading} whose line above is \`${file}\`.`);
  return found;
}
/** The first block of TypeScript under a task: its test file, where the task names no file above the block. */
function firstTs(plan: Plan, id: string): Block {
  const found = blocks(section(plan, headingOfTask(id))).find((one) => one.lang === 'ts');
  if (!found) throw new Error(`plan.md gives no block of TypeScript under Task ${id}.`);
  return found;
}

const FILE = { helpers: 'tests/helpers/server.ts', designs: 'tests/e2e/api/designs.spec.ts' } as const;

/** The sentences of lines of prose. One ends where a full stop, a question mark or an exclamation mark is followed by a space and a capital letter or a backtick. */
const sentencesOf = (lines: string[]): string[] => lines.flatMap((line) => line.split(/(?<=[.?!])\s+(?=[`A-Z])/)).map((one) => one.trim()).filter(Boolean);

/** The routes a text names in backticks, as "POST /api/designs". */
const routesIn = (text: string): string[] => [...text.matchAll(/`((?:POST|PUT|GET|DELETE|PATCH) [^`]+)`/g)].map((one) => one[1]!);

type Row = { route: string; body: string; notes: string };
/** The rows of a table of routes: the route without its backticks, its body and its notes. */
const routeRows = (plan: Plan, heading: RegExp): Row[] =>
  table(section(plan, heading), /^\| Method and path \| Body \|/).map((cells) => ({ route: (cells[0] ?? '').replaceAll('`', ''), body: cells[1] ?? '', notes: cells[3] ?? '' }));

const ADMIN_CONTENT = 'PUT /api/admin/designs/:id/content';
const CLIENT_PUT = 'PUT /api/designs/:token';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// ---------- running the plan's test code against recorders ----------

const TAG = Symbol('what a stand-in stands for');

/** Stands for the body of an answer, or for what a helper gives back: whatever a test reads from it is the same stand-in, so a test runs to its end. */
function standIn(tag: unknown): unknown {
  const proxy: unknown = new Proxy(() => undefined, {
    apply: () => proxy,
    get: (_target, name) => {
      if (name === TAG) return tag;
      // Not a thenable, so "await" gives the stand-in itself.
      if (name === 'then') return undefined;
      // A private link, when a test writes one into a path.
      if (name === Symbol.toPrimitive) return () => 'link';
      return proxy;
    },
  });
  return proxy;
}
const tagOf = (value: unknown): unknown => (value !== null && (typeof value === 'object' || typeof value === 'function') ? (value as Record<symbol, unknown>)[TAG] : undefined);

type Note = (matcher: string, negated: boolean, expected: unknown) => void;

/** What a test gets back from `expect`. It fails nothing. It only writes down, through `note`. */
const hoper = (note: Note): unknown => {
  const on = (negated: boolean): unknown =>
    new Proxy(
      {},
      {
        get: (_target, name) => {
        // Not a thenable: "await expect(x).toBe(1)" must go on.
        if (name === 'then' || typeof name !== 'string') return undefined;
        return name === 'not' ? on(!negated) : (expected: unknown, ...rest: unknown[]) => {
          // A matcher with two arguments, as toHaveAttribute('aria-invalid', 'true'), is written down as both.
          note(name, negated, rest.length ? [expected, ...rest] : expected);
          return on(negated);
        };
      },
      },
    );
  return on(false);
};

/** Loads code of the plan as a module, as a builder would, with each import answered from `standIns`. */
async function load(source: string, standIns: Record<string, Record<string, unknown>>): Promise<Record<string, unknown>> {
  const exports: Record<string, unknown> = {};
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const require = (name: string): Record<string, unknown> => {
    const found = standIns[name];
    if (!found) throw new Error(`The plan's test code asks for "${name}", which this test does not stand in for.`);
    return found;
  };
  // The body of an async function, so that a module may await at its top, as a spec does where it asks for `library()`.
  const run = new Function('require', 'exports', `return (async () => {\n${javascript}\n})();`) as (require: (name: string) => Record<string, unknown>, exports: Record<string, unknown>) => Promise<void>;
  await run(require, exports);
  return exports;
}

type Send = { test: string; method: string; path: string; data: unknown };
type Hope = { of: number; matcher: string; negated: boolean; expected: unknown };
type ApiRun = { tests: { title: string; body: (fixtures: Record<string, unknown>) => Promise<void> }[]; sends: Send[]; hopes: Hope[]; errors: string[]; run: () => Promise<void> };

/** Loads the plan's helpers and one file of its API tests. The server is replaced by a recorder. */
async function recordApi(helpers: string, spec: string, more: Record<string, unknown> = {}): Promise<ApiRun> {
  const run: ApiRun = { tests: [], sends: [], hopes: [], errors: [], run: async () => undefined };
  let running = '';
  const answer =
    (method: string) =>
    (path: string, init?: { data?: unknown }): unknown => {
      const tag = run.sends.length;
      run.sends.push({ test: running, method, path: String(path), data: init?.data });
      return standIn(tag);
    };
  const request = { get: answer('GET'), put: answer('PUT'), post: answer('POST'), patch: answer('PATCH'), delete: answer('DELETE') };
  // `expect.any(String)` is used in an expected value, and stands for its kind there.
  const expectThatHopes = Object.assign(
    (actual: unknown): unknown =>
      hoper((matcher, negated, expected) => {
        const of = tagOf(actual);
        if (typeof of === 'number') run.hopes.push({ of, matcher, negated, expected });
        else if (Array.isArray(actual)) {
          // "expect(codes).toEqual([403, 429])": each answer with the status hoped for it.
          actual.forEach((item, at) => {
            const one = tagOf(item);
            if (typeof one === 'number') run.hopes.push({ of: one, matcher, negated, expected: Array.isArray(expected) ? expected[at] : undefined });
          });
        }
      }),
    { any: (kind: unknown) => ({ anyOf: kind }) },
  );
  const test = (title: string, body: (fixtures: Record<string, unknown>) => Promise<void>) => run.tests.push({ title, body });
  const standIns = { '@playwright/test': { expect: expectThatHopes, test }, '../../fixtures/seed': { seed }, '../fixtures/seed': { seed } };
  const server = { ...(await load(helpers, { ...standIns, 'node:crypto': { createHash, pbkdf2Sync, randomBytes } })), ...more };
  // A spec that takes the helper, the fixture and the catalog through `library()` (K.3), as Task 4.3's does, is answered from here.
  const through: Record<string, Record<string, unknown>> = { '/tests/helpers/server.ts': server, '/tests/fixtures/seed.ts': { seed }, '/src/site/contract/catalog.ts': { catalog } };
  await load(spec, {
    ...standIns,
    '../../helpers/server': server,
    '../../helpers/vite': {
      library: async (path: string) => {
        if (!(path in through)) throw new Error(`The plan's spec asks \`library()\` for "${path}", which this test does not stand in for.`);
        return through[path];
      },
    },
  });
  run.run = async () => {
    for (const { title, body } of run.tests) {
      running = title;
      try {
        await body({ request });
      } catch (error) {
        run.errors.push(`${title}: ${(error as Error).message}`);
      }
    }
  };
  return run;
}

type Step = { call: string; args: unknown[] };
type Chain = Step[];
type PageHope = { test: string; chain: Chain; matcher: string; negated: boolean; expected: unknown };
type PageAction = { test: string; chain: Chain; call: string };
type PageRun = {
  tests: { title: string; body: (fixtures: Record<string, unknown>) => Promise<void> }[];
  hopes: PageHope[];
  actions: PageAction[];
  /** What each test asked the double to refuse the next save with. */
  refusals: { test: string; answer: unknown }[];
  /** What each test hopes of what `lastApiState()` gave back. */
  state: { test: string; matcher: string; expected: unknown }[];
  errors: string[];
  run: () => Promise<void>;
};

/** What a test asks of a locator on the page: `click` and `fill` act, `getAttribute` reads, the rest build the locator. */
const ACTS = new Set(['click', 'fill', 'check', 'uncheck', 'setChecked', 'press', 'hover', 'focus', 'scrollIntoViewIfNeeded', 'tap', 'selectOption', 'setInputFiles', 'clear', 'dblclick', 'goto', 'reload', 'setViewportSize']);
const READS = new Set(['getAttribute', 'inputValue', 'textContent', 'innerText', 'allTextContents', 'count', 'isChecked', 'isFocused', 'isVisible', 'isEnabled', 'evaluate']);

/** Loads one file of the plan's browser tests. The page is replaced by a recorder of what each test looks up, does and hopes. */
function recordPage(spec: string): PageRun {
  const run: PageRun = { tests: [], hopes: [], actions: [], refusals: [], state: [], errors: [], run: async () => undefined };
  let running = '';
  const chains = new WeakMap<object, Chain>();
  const reads = new WeakMap<object, string>();
  const show = (value: unknown): string => JSON.stringify(picture(value)) ?? String(value);
  const showChain = (chain: Chain): string => chain.map((step) => `${step.call}(${step.args.map(show).join(', ')})`).join('.');
  const picture = (value: unknown): unknown => {
    if (typeof value === 'function') {
      const chain = chains.get(value);
      if (chain) return `locator ${showChain(chain)}`;
      const label = reads.get(value);
      return label ? `@${label}` : '[function]';
    }
    if (value instanceof RegExp) return { matches: value.source };
    if (Array.isArray(value)) return value.map(picture);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, picture(one)]));
    return value;
  };
  const read = (label: string): unknown => {
    const proxy = standIn(`read ${label}`);
    reads.set(proxy as object, label);
    return proxy;
  };
  const locator = (chain: Chain): unknown => {
    const proxy: unknown = new Proxy(() => undefined, {
      apply: () => proxy,
      get: (_target, name) => {
        if (name === TAG) return chain;
        if (typeof name !== 'string') return name === Symbol.toPrimitive ? () => 'link' : undefined;
        if (name === 'then') return undefined;
        return (...args: unknown[]) => {
          const step: Step = { call: name, args: args.map(picture) };
          if (READS.has(name)) return read(`${name}(${step.args.map(show).join(', ')}) of ${showChain(chain)}`);
          if (ACTS.has(name)) {
            run.actions.push({ test: running, chain, call: name });
            return undefined;
          }
          return locator([...chain, step]);
        };
      },
    });
    chains.set(proxy as object, chain);
    return proxy;
  };
  const page = locator([]);
  const expectThatHopes = (actual: unknown): unknown => {
    const chain = typeof actual === 'function' ? chains.get(actual) : undefined;
    const tag = tagOf(actual);
    return hoper((matcher, negated, expected) => {
      if (chain) run.hopes.push({ test: running, chain, matcher, negated, expected: picture(expected) });
      else if (tag === 'state') run.state.push({ test: running, matcher, expected });
    });
  };
  const test = (title: string, body: (fixtures: Record<string, unknown>) => Promise<void>) => run.tests.push({ title, body });
  const api = {
    lastApiState: () => standIn('state'),
    refuseNextSave: (answer: unknown) => void run.refusals.push({ test: running, answer: structuredClone(answer) }),
  };
  load(spec, {
    '@playwright/test': { expect: expectThatHopes, test },
    '../helpers/builder': {
      openBuilder: async () => undefined,
      fillRequiredFacts: async () => undefined,
      // From Task 3.9 on the designer's headings are looked up in its own region: the helper's `designer(page)` is that region.
      designer: (page: unknown) => (page as { getByRole: (...args: unknown[]) => unknown }).getByRole('region', { name: 'The designer' }),
    },
    '../helpers/api': api,
    // Task 3.6's block takes the double through `library` (K.3): the same double is answered from there.
    '../helpers/vite': { library: async () => api },
  });
  run.run = async () => {
    for (const { title, body } of run.tests) {
      running = title;
      try {
        await body({ page });
      } catch (error) {
        run.errors.push(`${title}: ${(error as Error).message}`);
      }
    }
  };
  return run;
}

/** Whether one step of a locator is a call with these arguments. A regular expression is matched against a text, also inside an object of options. */
function alike(found: unknown, asked: unknown): boolean {
  if (asked instanceof RegExp) return typeof found === 'string' && asked.test(found);
  if (isRecord(asked)) return isRecord(found) && Object.keys(asked).length === Object.keys(found).length && Object.keys(asked).every((key) => alike(found[key], asked[key]));
  return JSON.stringify(found) === JSON.stringify(asked);
}
const stepIs = (step: Step | undefined, call: string, ...args: unknown[]): boolean => step !== undefined && step.call === call && args.length === step.args.length && args.every((arg, at) => alike(step.args[at], arg));

/** What a test hopes of the answer to one request: its status, and the fields of its body. */
function hopedOf(run: ApiRun, at: number): { status?: number; body: Record<string, unknown> } {
  const mine = run.hopes.filter((hope) => hope.of === at && !hope.negated);
  const status = mine.find((hope) => hope.matcher === 'toBe' && typeof hope.expected === 'number')?.expected;
  const body: Record<string, unknown> = {};
  for (const hope of mine) if (['toEqual', 'toMatchObject'].includes(hope.matcher) && isRecord(hope.expected)) Object.assign(body, hope.expected);
  return { status: typeof status === 'number' ? status : undefined, body };
}

// ---------- the page's own checks on what was sent ----------

/** What the page's own checks refuse in a body sent to a route that stores a design and its wording: the codes of the design's errors, and the issues of the wording that are not about something missing, as "BAD_FORMAT footer:links.0.target". */
function refusalsIn(data: unknown): { design: string[]; content: string[] } {
  if (!isRecord(data) || !isRecord(data.design)) return { design: [], content: [] };
  const checked = validateDesign(data.design, catalog);
  if (!checked.ok) return { design: checked.errors.map((one) => one.code), content: [] };
  const { content } = data;
  if (!isRecord(content) || !isRecord(content.site) || !isRecord(content.sections)) return { design: [], content: [] };
  if (!Object.values(content.sections).every((one) => one === undefined || isRecord(one))) return { design: [], content: [] };
  const missing: string[] = ['REQUIRED', 'TOO_FEW'];
  return { design: [], content: validateContent(content as unknown as Content, checked.design).filter((one) => !missing.includes(one.code)).map((one) => `${one.code} ${one.sectionId}:${one.path}`) };
}

/** The body a test sent, when it can be read as one object: an object as it is, or a text that parses to one. Null for the rest. */
function bodyOf(data: unknown): Record<string, unknown> | null {
  if (isRecord(data)) return data;
  if (typeof data !== 'string') return null;
  try {
    return isRecord(JSON.parse(data)) ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

/** What is of another kind than a text: there, and not a text. Left out and `null` are allowed, as a text is. */
const otherKind = (value: unknown): boolean => value !== undefined && value !== null && typeof value !== 'string';

const isSubmit = (send: Send): boolean => send.method === 'POST' && /^\/api\/designs\/[^/]+\/submit$/.test(send.path);
const isCreate = (send: Send): boolean => send.method === 'POST' && send.path === '/api/designs';
const isClientPut = (send: Send): boolean => send.method === 'PUT' && /^\/api\/designs\/[^/]+$/.test(send.path);
const isAdminContent = (send: Send): boolean => send.method === 'PUT' && /^\/api\/admin\/designs\/[^/]+\/content$/.test(send.path);

const refused = (run: ApiRun, at: number, code: string): boolean => hopedOf(run, at).status === 400 && hopedOf(run, at).body.error === code;

/** Whether a test reads the design again after a request, with something hoped of the answer. `whole` asks that the versions be compared as one list. */
function readAgain(run: ApiRun, send: Send, at: number, whole: boolean): boolean {
  return run.hopes.some((hope) => {
    const after = run.sends[hope.of];
    return hope.of > at && after?.test === send.test && after.method === 'GET' && (!whole || (hope.matcher === 'toEqual' && Array.isArray(hope.expected)));
  });
}

const titles = (run: ApiRun, found: { send: Send; at: number }[]): string => found.map((one) => `  [${one.send.method}] in "${one.send.test}": hoped ${JSON.stringify(hopedOf(run, one.at))}`).join('\n');

// ---------- the plan's own words, for what the page shows of a refused save ----------

/** The control a design error's path names, as Tasks 3.1 and 3.3 name the page's controls: the theme button, the colour button, or the controls of a section of the blank design. Null for an error about no one control. */
function controlOf(path: string): { pick: (chain: Chain) => boolean; said: string } | null {
  const [head, second] = path.split('.');
  if (head === 'theme') return { pick: (chain) => stepIs(chain[0], 'getByRole', 'button', { name: /^Theme: / }), said: 'the theme button' };
  if (head === 'colours') return { pick: (chain) => stepIs(chain[0], 'getByRole', 'button', { name: 'Colours' }), said: 'the colour button' };
  if (head === 'sections' && /^\d+$/.test(second ?? '')) return { pick: (chain) => stepIs(chain[0], 'getByRole', 'group', { name: /.+ section$/ }), said: `the controls of the section at ${second}` };
  return null;
}

/** The rule of an issue's place: "site", or a section of the blank design. */
function ruleOf(sectionId: string, path: string): FieldRule | undefined {
  const { design } = seed('default');
  const rules = sectionId === 'site' ? SITE_RULES : SECTION_RULES[design.sections.find((one) => one.id === sectionId)?.type ?? 'header'].fields;
  const asked = path.replace(/\.\d+(?=\.|$)/g, '.*');
  return rules.find((one) => one.path === asked);
}

/** What the page's own check says of a field when a visitor types something it refuses: the messages of `validateContent` for values of the kinds the rule refuses. */
function messagesFor(sectionId: string, path: string): string[] {
  const rule = ruleOf(sectionId, path);
  if (!rule) return [];
  const { design, content } = seed('default');
  const bad: unknown[] = [];
  if (rule.hint) bad.push(rule.hint);
  if (rule.type === 'email' || rule.type === 'url') bad.push('not-an-address');
  if (rule.type === 'target') bad.push('javascript:alert(1)');
  if (rule.max && (rule.type === 'text' || rule.type === 'long')) bad.push('x'.repeat(rule.max + 1));
  return bad.flatMap((value) => {
    const copy = structuredClone(content) as unknown as Record<string, unknown>;
    const where = sectionId === 'site' ? ['site'] : ['sections', sectionId];
    let at = copy;
    const keys = [...where, ...path.split('.')];
    keys.forEach((key, index) => {
      if (index === keys.length - 1) at[key] = value;
      else at = (at[key] ??= {}) as Record<string, unknown>;
    });
    return validateContent(copy as unknown as Content, design).filter((one) => one.sectionId === sectionId && one.path === path).map((one) => one.message);
  });
}

/** The chain of a locator that is the field of an issue: it looks the field up by its label. */
const fieldIs = (sectionId: string, path: string): ((chain: Chain) => boolean) | null => {
  const rule = ruleOf(sectionId, path);
  return rule ? (chain) => chain.some((step) => step.call === 'getByLabel' && step.args[0] === rule.label) : null;
};

/** Whether a text a test gave matches a message of the page's own check: a text as it is, or a regular expression that it satisfies. */
const matchesOne = (expected: unknown, messages: string[]): boolean =>
  typeof expected === 'string' ? messages.includes(expected) : isRecord(expected) && typeof expected.matches === 'string' && messages.some((message) => new RegExp(expected.matches as string).test(message));

// ---------- every context the plan gives as a RenderContext ----------

/** Every fenced block of the plan: its language, where its first line is counted from 1, and its lines. */
function fencedOf(plan: Plan): { lang: string; at: number; lines: string[] }[] {
  const out: { lang: string; at: number; lines: string[] }[] = [];
  for (let at = 0; at < plan.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(plan[at]!);
    if (!open) continue;
    let close = at + 1;
    for (; close < plan.length && !plan[close]!.startsWith(open[1]!); close++);
    out.push({ lang: open[2] ?? '', at: at + 2, lines: plan.slice(at + 1, close) });
    at = close;
  }
  return out;
}

/** The members of `RenderContext` that E.1 asks for: those its block gives without a question mark. It throws when the plan gives none, so the reading cannot pass on nothing. */
function askedOf(plan: Plan): string[] {
  const code = blocks(section(plan, /^### E\.1 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('export interface RenderContext')))?.body.join('\n');
  if (!code) throw new Error('plan.md gives no `RenderContext` under E.1.');
  const file = ts.createSourceFile('section.ts', code, ts.ScriptTarget.ES2022, true);
  const found: string[] = [];
  const walk = (node: ts.Node): void => {
    if (ts.isInterfaceDeclaration(node) && node.name.text === 'RenderContext') {
      for (const member of node.members) if (ts.isPropertySignature(member) && !member.questionToken && ts.isIdentifier(member.name)) found.push(member.name.text);
    }
    ts.forEachChild(node, walk);
  };
  walk(file);
  if (!found.length) throw new Error('E.1 gives `RenderContext` with no member it asks for.');
  return found;
}

/** The object literal a node gives as a `RenderContext`, or null: a variable typed as one, or the value of a property named `ctx`. */
function contextLiteral(node: ts.Node, file: ts.SourceFile): ts.ObjectLiteralExpression | null {
  if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectLiteralExpression(node.initializer) && node.type && /^RenderContext\b/.test(node.type.getText(file))) return node.initializer;
  if (ts.isPropertyAssignment(node) && /^["']?ctx["']?$/.test(node.name.getText(file)) && ts.isObjectLiteralExpression(node.initializer)) return node.initializer;
  return null;
}

/** Every object literal in the plan's TypeScript that is given as a `RenderContext`, with where it starts in the plan, the names it sets, and whether it spreads another. */
function contextsIn(plan: Plan): { line: number; names: string[]; spread: boolean }[] {
  const out: { line: number; names: string[]; spread: boolean }[] = [];
  for (const { lang, at, lines } of fencedOf(plan)) {
    if (!/^(ts|tsx)$/.test(lang)) continue;
    const file = ts.createSourceFile('block.tsx', lines.join('\n'), ts.ScriptTarget.ES2022, true, lang === 'tsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const walk = (node: ts.Node): void => {
      const literal = contextLiteral(node, file);
      if (literal) {
        const names = literal.properties.flatMap((one) => (ts.isPropertyAssignment(one) || ts.isShorthandPropertyAssignment(one) || ts.isMethodDeclaration(one) ? [one.name.getText(file)] : []));
        out.push({ line: at + file.getLineAndCharacterOfPosition(literal.getStart(file)).line, names, spread: literal.properties.some((one) => ts.isSpreadAssignment(one)) });
      }
      ts.forEachChild(node, walk);
    };
    walk(file);
  }
  return out;
}

/** What happens when the context of Task 3.2's test, as the plan writes it, is run through the real `renderBody` on the reference design. Null when it renders. */
function runContextOfTask32(plan: Plan): string | null {
  const spec = firstTs(plan, '3.2');
  const at = spec.body.findIndex((line) => /\bctx: \{/.test(line));
  if (at === -1) return 'Task 3.2 gives no test that hands a context to the renderer.';
  const literal = /\bctx: (\{.*\}),?\s*$/.exec(spec.body[at]!)?.[1];
  if (!literal) return `plan.md line ${spec.line + at}: the context of Task 3.2's test is not one object literal, and this reading cannot run it.`;
  const ctx = new Function(`return (${literal});`)() as Record<string, unknown>;
  const { design, content } = seed('default');
  try {
    renderBody({ design, content, mode: 'export', examples: content, ctx: ctx as never });
  } catch (error) {
    return `plan.md line ${spec.line + at}: the context of Task 3.2's test, run through the real \`renderBody\`, throws: ${(error as Error).message}`;
  }
  return null;
}

// ---------- what each task makes, modifies and needs ----------

type Task = { id: string; needs: string[]; creates: string[]; createLines: string[]; modifies: string[] };

/** The tasks from one part of the plan to before another, each with the ids on its "Needs" line and the paths on its "Create" and "Modify" lines. */
function tasksBetween(plan: Plan, from: RegExp, to: RegExp): Task[] {
  const first = plan.findIndex((line) => from.test(line));
  const after = plan.findIndex((line, at) => at > first && to.test(line));
  if (first === -1 || after === -1) throw new Error(`plan.md has no part from ${from} to ${to}.`);
  const out: Task[] = [];
  for (let at = first; at < after; at++) {
    const heading = /^### Task (\d+\.\d+): /.exec(plan[at]!);
    if (!heading || fencedOf(plan).some((one) => at >= one.at - 2 && at < one.at + one.lines.length)) continue;
    const lines = taskOf(plan, heading[1]!);
    const needs = lines.find((line) => line.startsWith('**Needs:**')) ?? '';
    out.push({ id: heading[1]!, needs: [...needs.matchAll(/(\d+\.\d+)/g)].map((one) => one[1]!), creates: pathsOf(lines, 'Create'), createLines: lines.filter((line) => line.startsWith('- Create: ')), modifies: pathsOf(lines, 'Modify') });
  }
  if (!out.length) throw new Error(`plan.md gives no task from ${from} to ${to}.`);
  return out;
}

/** The paths a task's Files name on its "Create" or "Modify" lines. A bracket says why and is not read. A bare file name continues the folder of the path before it. */
function pathsOf(lines: string[], kind: 'Create' | 'Modify'): string[] {
  const out: string[] = [];
  for (const line of lines.filter((one) => one.startsWith(`- ${kind}: `))) {
    let folder = '';
    for (const path of [...line.slice(kind.length + 4).replace(/\([^()]*\)/g, '').matchAll(/`([^`]+)`/g)].map((one) => one[1]!)) {
      if (path.includes('/')) {
        out.push(path);
        folder = path.slice(0, path.lastIndexOf('/') + 1);
      } else out.push(path, folder + path);
    }
  }
  return out;
}

// ---------- one reading of the plan ----------

type Read = {
  task15: string[];
  task36: string[];
  task43: string[];
  task47: string[];
  j1: string[];
  j1Rows: Row[];
  j2: string[];
  j2Content: Row;
  j4: string;
  j4Prose: string[];
  d5: string[];
  stage2: Row[];
  api43: ApiRun;
  api47: ApiRun;
  page36: PageRun;
  sendTests: number;
  tasks: Task[];
  /** What E.1 asks of a `RenderContext`, and every context the plan gives as one. */
  asked: string[];
  contexts: { line: number; names: string[]; spread: boolean }[];
  /** What happens when the context of Task 3.2's test runs through the real `renderBody`. Null when it renders. */
  task32: string | null;
};

/** Reads a plan as this test reads it. */
async function readThePlan(plan: Plan): Promise<Read> {
  const task43 = taskOf(plan, '4.3');
  const helpers = namedBlock(plan, headingOfTask('4.3'), FILE.helpers).body.join('\n');
  const designs = namedBlock(plan, headingOfTask('4.3'), FILE.designs).body.join('\n');
  const send = firstTs(plan, '3.6');
  const api43 = await recordApi(helpers, designs);
  // `adminSession` is the helper Task 4.6 adds. Task 4.7's tests import it or they cannot run.
  const api47 = await recordApi(helpers, firstTs(plan, '4.7').body.join('\n'), { adminSession: async () => undefined });
  const page36 = recordPage(send.body.join('\n'));
  await Promise.all([api43.run(), api47.run(), page36.run()]);
  const stage2 = table(section(plan, /^## Part 2: /), /^\| Task \| What it adds \|/).map((cells) => ({ route: cells[0] ?? '', body: cells[2] ?? '', notes: cells[3] ?? '' }));
  return {
    task15: taskOf(plan, '1.5'),
    task36: taskOf(plan, '3.6'),
    task43,
    task47: taskOf(plan, '4.7'),
    j1: proseOf(plan, /^### J\.1 /),
    j1Rows: routeRows(plan, /^### J\.1 /),
    j2: proseOf(plan, /^### J\.2 /),
    j2Content: routeRows(plan, /^### J\.2 /).find((row) => row.route === ADMIN_CONTENT) ?? { route: '', body: '', notes: '' },
    j4: section(plan, /^### J\.4 /).lines.filter((line) => line.startsWith('export') || line.startsWith('/**')).join('\n'),
    j4Prose: proseOf(plan, /^### J\.4 /).filter((line) => !line.startsWith('export') && !line.startsWith('/**') && !line.startsWith('}')),
    d5: proseOf(plan, /^### D\.5 /),
    stage2,
    api43,
    api47,
    page36,
    sendTests: testsOf(send).length,
    tasks: tasksBetween(plan, /^## Part 1: /, /^## Part 5: /),
    asked: askedOf(plan),
    contexts: contextsIn(plan),
    task32: runContextOfTask32(plan),
  };
}

/** The numbers of one reading. They are the report, and they go with every failure. */
function summary(read: Read): string {
  return [
    `The tests Task 4.3 gives: ${read.api43.tests.length}, ${read.api43.errors.length} could not run to their end. Task 4.7: ${read.api47.tests.length}, ${read.api47.errors.length} could not. Task 3.6: ${read.page36.tests.length}, ${read.page36.errors.length} could not.`,
    ...[...read.api43.errors, ...read.api47.errors, ...read.page36.errors].slice(0, 6).map((one) => `  ${one}`),
  ].join('\n');
}

// ---------- the checks ----------

/** One check of the plan: its name, and what is wrong, or nothing. */
type Check = { name: string; problems: (read: Read) => string[] };

const NAME = {
  bot: 'J.1: two routes carry a bot token, POST /api/designs and submit, and PUT is said to carry none, and why',
  everyRoute: 'J.1, J.2 and Task 4.3: every route that reads JSON answers 400 invalid-json to a body that is not JSON or not an object, and never a 500',
  kinds: 'Task 4.3 and J.1: note, industry and starterId of another kind than a text answer 400 invalid-json, and nothing is stored',
  submitBody: 'Task 4.3: submit answers 400 invalid-json to a body that is not JSON or not an object, and to a body whose contact is not an object, and the design reads as it did before',
  createKinds: 'Task 4.3: POST answers 400 invalid-json to an industry or a starterId of another kind',
  putKinds: 'Task 4.3: PUT answers 400 invalid-json to a note of another kind, and the design reads as it did before',
  adminRuns: "Task 4.7: its tests run to their end, and bring in what they call",
  adminDesign: "Task 4.7: the admin's content route answers 400 invalid-design to a design that does not validate, and the versions are the same after",
  adminFormat: "Task 4.7: the admin's content route answers 400 invalid-content to wording with a BAD_FORMAT issue, and the versions are the same after",
  adminBody: "Task 4.7: the admin's content route answers 400 invalid-json to a body that is not JSON or not an object, and the versions are the same after",
  adminNote: "Task 4.7: the admin's content route answers 400 invalid-json to a note of another kind, and the versions are the same after",
  adminProof: 'Task 4.7: each refusal is proven to fail without the check that makes it',
  refusedSave: 'Task 3.6 and J.4: the page builds the refused save, and the double can refuse the next save',
  saveDesign: 'Task 3.6: a test of a save refused for its design shows each error at its control, brings the first into view and keeps what was typed',
  saveWording: 'Task 3.6: a test of a save refused for its wording shows each issue at its field, brings the first into view and keeps what was typed',
  contexts: 'every context the plan gives as a RenderContext has each member E.1 asks for, and the one of Task 3.2 renders',
  presets: 'the table of Stage 2 and D.5 say that the preset of each theme is already there',
  starters: 'Task 2.3 and Task 3.1 agree on src/site/starters/types.ts: each says it makes it, in the same words, and neither only modifies it',
  task15: "Task 1.5's Files line lists the preset files it makes, types.ts among them",
} as const;

/** Whether a test of a file reads the design again after each of some requests. */
const eachReadAgain = (run: ApiRun, found: { send: Send; at: number }[], whole: boolean): boolean => found.length > 0 && found.every((one) => readAgain(run, one.send, one.at, whole));

const ON_THE_WORDS: Check[] = [
  {
    name: NAME.bot,
    problems: (read) => {
      const withToken = read.j1Rows.filter((row) => row.body.includes('turnstileToken')).map((row) => row.route).sort();
      if (withToken.join(' | ') !== ['POST /api/designs', 'POST /api/designs/:token/submit'].sort().join(' | ')) {
        throw new Error(`J.1's table gives the bot token to ${withToken.join(' and ') || 'no route'}. This reading expects it on POST /api/designs and on submit.`);
      }
      const said = sentencesOf(read.j1);
      const namedWithTheCheck = said.filter((one) => one.includes('(403 `bot`)'));
      const wrong = namedWithTheCheck.flatMap((one) => routesIn(one).filter((route) => !withToken.includes(route)).map((route) => [`J.1 names \`${route}\` in a sentence with the bot check, and its body carries no token: ${one}`])[0] ?? []);
      const carrying = said.filter((one) => /carr(?:y|ies) a bot token/.test(one));
      const why = said.some((one) => one.includes(CLIENT_PUT) && /carries none|no bot check/.test(one) && /\bbecause\b/.test(one));
      return [
        ...wrong,
        ...(carrying.some((one) => [...routesIn(one)].sort().join(' | ') === withToken.join(' | ')) ? [] : [`J.1 does not say which routes carry a bot token. Its table gives it to ${withToken.map((one) => `\`${one}\``).join(' and ')}.`]),
        ...(why ? [] : [`J.1 does not say that \`${CLIENT_PUT}\` carries no bot token, nor why it needs none.`]),
      ];
    },
  },
  {
    name: NAME.everyRoute,
    problems: (read) => {
      const j1 = sentencesOf(read.j1).some((one) => /\bevery route\b/i.test(one) && /not an object/.test(one) && one.includes('`invalid-json`') && one.includes('500'));
      const j2 = sentencesOf(read.j2).some((one) => /not an object/.test(one) && one.includes('`invalid-json`') && one.includes('500'));
      const lines = read.task43.filter((line) => line.includes('JSON') && line.includes('500'));
      const two = read.task43.find((line) => line.includes('The two routes'));
      return [
        ...(j1 ? [] : ['No sentence of J.1 says that every route that reads JSON answers 400 `invalid-json` to a body that is not JSON or not an object, and never a 500.']),
        ...(j2 ? [] : ['No sentence of J.2 says that a route which reads JSON answers 400 `invalid-json` to a body that is not JSON or not an object, and never a 500.']),
        ...(read.j2Content.notes.includes('`invalid-json`') ? [] : [`J.2: the row of \`${ADMIN_CONTENT}\` does not say that a body which cannot be read answers 400 \`invalid-json\`.`]),
        ...(lines.some((line) => /\bsubmit\b/.test(line)) ? [] : ['Task 4.3: its paragraph on a body that cannot be read names no `submit`, so `submit` is left out.']),
        ...(two ? [`Task 4.3 still says "The two routes", which leaves \`submit\` out: ${two}`] : []),
      ];
    },
  },
  {
    name: NAME.kinds,
    problems: (read) => {
      const names = ['`note`', '`industry`', '`starterId`'];
      const said = read.task43.filter((line) => names.every((name) => line.includes(name)));
      const j1 = sentencesOf(read.j1).some((one) => names.every((name) => one.includes(name)) && one.includes('`invalid-json`'));
      return [
        ...(said.some((line) => line.includes('400 `invalid-json`') && /nothing is stored/.test(line)) ? [] : ['No line of Task 4.3 says that `note`, `industry` and `starterId` of another kind answer 400 `invalid-json` and that nothing is stored.']),
        ...(j1 ? [] : ['No sentence of J.1 names `note`, `industry` and `starterId` with `invalid-json`.']),
      ];
    },
  },
  {
    name: NAME.adminProof,
    problems: (read) => {
      const step = read.task47.findIndex((line) => /Prove that each refusal can fail/.test(line));
      const end = read.task47.findIndex((line, at) => at > step && /^- \[ \] \*\*Step \d+: Commit\*\*/.test(line));
      const said = step === -1 ? [] : read.task47.slice(step, end === -1 ? undefined : end);
      const proven = said.some((line) => /\bfail/.test(line) && /\bwithout\b/.test(line) && /\bcheck/.test(line));
      return proven && said.some((line) => line.includes('checkBody')) ? [] : ["Task 4.7 has no step that takes each check out of the admin's content route and names the tests that must then fail."];
    },
  },
  {
    name: NAME.refusedSave,
    problems: (read) => {
      const bullet = read.task36.find((line) => line.startsWith('- **A refused save.**')) ?? '';
      const asked: [RegExp, string][] = [
        [/`invalid-design`/, 'invalid-design'],
        [/`invalid-content`/, 'invalid-content'],
        [/role `alert`/, 'a line with role alert'],
        [/We could not save your design\. Nothing you typed is lost\./, 'the words of that line'],
        [/`aria-invalid="true"`/, 'a field marked aria-invalid'],
        [/accessible description/, 'the message as the accessible description of the control'],
        [/never a server/, 'that the words are never a server\'s'],
        [/Change this and try again\./, 'the line it shows where its own check says nothing'],
        [/focus/, 'focus on the first'],
        [/into view/, 'the first brought into view'],
      ];
      const missing = asked.filter(([has]) => !has.test(bullet)).map(([, what]) => what);
      const step = read.task36.filter((line) => line.includes('refuseNextSave')).length;
      const five = read.sendTests === 6 && /Expected: PASS, the five tests/.test(read.task36.join('\n'));
      return [
        ...missing.map((what) => `Task 3.6's bullet on a refused save (${bullet ? 'there is one' : 'there is none'}) does not say ${what}.`),
        ...(read.j4.includes('refuseNextSave') ? [] : ['J.4: the double has no way to refuse the next save.']),
        ...(read.j4Prose.some((line) => line.includes('refuseNextSave')) ? [] : ['J.4: no sentence says that the double refuses the next save.']),
        ...(step ? [] : ['Task 3.6: no step says that the double refuses the next save.']),
        ...(five ? [] : [`Task 3.6: Step 3 does not say that five tests pass before the review page of Task 3.7, and its test file gives ${read.sendTests} tests, of which one needs that page.`]),
      ];
    },
  },
  {
    name: NAME.contexts,
    problems: (read) => {
      const wrong = read.contexts.flatMap((context) => {
        const missing = context.spread ? [] : read.asked.filter((name) => !context.names.includes(name));
        return missing.map((name) => `plan.md line ${context.line}: a context the plan gives as a \`RenderContext\` sets no \`${name}\`, which E.1 asks for.`);
      });
      return [...wrong, ...(read.task32 ? [read.task32] : [])];
    },
  },
  {
    name: NAME.presets,
    problems: (read) => {
      const row = read.stage2.find((one) => one.route === '2.1') ?? { route: '', body: '', notes: '' };
      const makes = read.task15.filter((line) => line.startsWith('- Create:')).some((line) => line.includes('src/site/tokens/presets/<id>.ts'));
      if (!makes) throw new Error("Task 1.5's Files no longer makes the preset files, so a theme of Stage 2 may have to.");
      const brief = read.d5.find((line) => line.startsWith('Each theme follows')) ?? '';
      return [
        ...(!/its own preset file/.test(row.notes) && /Task 1\.5/.test(row.notes) ? [] : [`The row of 2.1 in the table of Stage 2 still says each agent touches its own preset file, and Task 1.5 made them all: "${row.notes}"`]),
        ...(!/its own preset file where it does not exist yet/.test(brief) && /Task 1\.5/.test(brief) ? [] : [`D.5 still says a theme has its own preset file where it does not exist yet, and Task 1.5 made them all: "${brief}"`]),
      ];
    },
  },
  {
    // Stages 2 and 3 run at the same time, so either task can be built first. The two lines must say the same thing.
    name: NAME.starters,
    problems: (read) => {
      const file = 'src/site/starters/types.ts';
      const makers = read.tasks.filter((task) => task.creates.includes(file));
      const modifiers = read.tasks.filter((task) => task.modifies.includes(file)).map((task) => `Task ${task.id}`);
      const ids = makers.map((task) => task.id).sort();
      return [
        ...(ids.join(',') === '2.3,3.1' ? [] : [`\`${file}\` is made by ${ids.map((id) => `Task ${id}`).join(' and ') || 'no task'}. Task 2.3 and Task 3.1 should each say they make it, because either can be built first.`]),
        ...(modifiers.length ? [`${modifiers.join(' and ')} modifies \`${file}\` without saying it makes it, so on the day it is built the file may not be there.`] : []),
        ...makers.flatMap((task) => {
          const other = task.id === '2.3' ? '3.1' : '2.3';
          return task.createLines.some((line) => line.includes(file) && line.includes(`Task ${other}`)) ? [] : [`The Create line of Task ${task.id} names \`${file}\` and does not say that Task ${other} may have made it, or makes it too.`];
        }),
      ];
    },
  },
  {
    name: NAME.task15,
    problems: (read) => {
      const line = read.task15.find((one) => one.startsWith('- Create:') && one.includes('src/site/tokens/presets/<id>.ts'));
      return line?.includes('src/site/tokens/presets/types.ts') ? [] : ["Task 1.5's Files line names the preset files and not `src/site/tokens/presets/types.ts`, which Appendix C.4 names first."];
    },
  },
];

const ON_THE_TESTS: Check[] = [
  {
    name: NAME.submitBody,
    problems: (read) => {
      const run = read.api43;
      const sent = run.sends.map((send, at) => ({ send, at })).filter(({ send }) => isSubmit(send));
      const unreadable = sent.filter(({ send }) => bodyOf(send.data) === null);
      const noContact = sent.filter(({ send }) => { const body = bodyOf(send.data); return body !== null && 'contact' in body && !isRecord(body.contact); });
      const both = [...unreadable, ...noContact];
      return [
        ...(unreadable.some((one) => refused(run, one.at, 'invalid-json')) ? [] : ['No test of Task 4.3 sends to submit a body that is not JSON or not an object, hoped to answer 400 invalid-json.']),
        ...(noContact.some((one) => refused(run, one.at, 'invalid-json')) ? [] : ['No test of Task 4.3 sends to submit a body whose contact is not an object, hoped to answer 400 invalid-json.']),
        ...(eachReadAgain(run, both, false) ? [] : [`In not every one of them does a GET follow, with something hoped of its answer:\n${titles(run, both) || '  (none were sent)'}`]),
      ];
    },
  },
  {
    name: NAME.createKinds,
    problems: (read) => {
      const run = read.api43;
      const found = (field: string) => run.sends.map((send, at) => ({ send, at })).filter(({ send }) => isCreate(send) && bodyOf(send.data) !== null && otherKind(bodyOf(send.data)![field]));
      return ['industry', 'starterId'].flatMap((field) => (found(field).some((one) => refused(run, one.at, 'invalid-json')) ? [] : [`No test of Task 4.3 sends to POST /api/designs a \`${field}\` of another kind, hoped to answer 400 invalid-json.`]));
    },
  },
  {
    name: NAME.putKinds,
    problems: (read) => {
      const run = read.api43;
      const found = run.sends.map((send, at) => ({ send, at })).filter(({ send }) => isClientPut(send) && bodyOf(send.data) !== null && otherKind(bodyOf(send.data)!.note));
      return found.some((one) => refused(run, one.at, 'invalid-json')) ? (eachReadAgain(run, found, false) ? [] : ['In not every one of them does a GET follow, with something hoped of its answer.']) : ['No test of Task 4.3 sends to PUT /api/designs/:token a note of another kind, hoped to answer 400 invalid-json.'];
    },
  },
  {
    name: NAME.adminRuns,
    problems: (read) => read.api47.errors,
  },
  // The four checks on the admin's content route, one for each refusal: the check, the code it hopes, and what the test sends.
  ...([
    ['adminDesign', 'invalid-design', 'design'],
    ['adminFormat', 'invalid-content', 'content'],
    ['adminBody', 'invalid-json', null],
    ['adminNote', 'invalid-json', 'note'],
  ] as [key: 'adminDesign' | 'adminFormat' | 'adminBody' | 'adminNote', code: string, pick: 'design' | 'content' | 'note' | null][]).flatMap(([key, code, pick]): Check[] => {
    const name = NAME[key];
    return [
      {
        name,
        problems: (read) => {
          const run = read.api47;
          const found = run.sends.map((send, at) => ({ send, at })).filter(({ send }) => {
            if (!isAdminContent(send)) return false;
            if (pick === 'design' || pick === 'content') { const body = bodyOf(send.data); return body !== null && refusalsIn(body)[pick].length > 0; }
            if (pick === 'note') { const body = bodyOf(send.data); return body !== null && otherKind(body.note); }
            return bodyOf(send.data) === null;
          });
          const good = found.filter((one) => refused(run, one.at, code) && readAgain(run, one.send, one.at, true));
          const where = pick === 'design' ? 'a design that does not validate' : pick === 'content' ? 'wording with an issue that is not about something missing' : pick === 'note' ? 'a note of another kind' : 'a body that is not JSON or not an object';
          return good.length ? [] : [`No test of Task 4.7 sends to the admin's content route ${where}, hoped to answer 400 ${code} and followed by the versions read again:\n${titles(run, found) || '  (none was sent)'}`];
        },
      },
    ];
  }),
  {
    name: NAME.saveDesign,
    problems: (read) => refuseProblems(read.page36, 'invalid-design'),
  },
  {
    name: NAME.saveWording,
    problems: (read) => refuseProblems(read.page36, 'invalid-content'),
  },
];

/** What is wrong with the test of Task 3.6 that makes the double refuse a save with `error`, when nothing is wrong gives an empty list. */
function refuseProblems(run: PageRun, error: string): string[] {
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  const armed = run.refusals.find((one) => isRecord(one.answer) && one.answer.error === error && list(one.answer.errors ?? one.answer.issues).length === 2);
  if (!armed) return [`No test of Task 3.6 makes the double refuse a save with 400 ${error} and two ${error === 'invalid-design' ? 'errors' : 'issues'}.`];
  const { test } = armed;
  const answer = armed.answer as { errors?: { code: string; path: string; message: string }[]; issues?: { sectionId: string; path: string; code: string; message: string }[] };
  const hopes = run.hopes.filter((hope) => hope.test === test && !hope.negated);
  const has = (matcher: string, pick: (chain: Chain) => boolean, expected?: (value: unknown) => boolean): boolean => hopes.some((hope) => hope.matcher === matcher && pick(hope.chain) && (!expected || expected(hope.expected)));
  const problems: string[] = [];
  if (!run.actions.some((one) => one.test === test && one.call === 'click' && stepIs(one.chain[0], 'getByRole', 'button', { name: 'Save and get a link' }))) problems.push('It does not click "Save and get a link" after that.');
  const step = error === 'invalid-design' ? 'Design' : 'Your wording';
  // The step's heading is looked up on the page or, from Task 3.9 on, inside the designer's own region on the home page
  // (`designer(page)` in tests/helpers/builder.ts): one lookup, or that region and then the heading, and nothing else.
  const headingShown = (chain: Chain, name: string): boolean =>
    stepIs(chain[0], 'getByRole', 'heading', { name }) ||
    (chain.length === 2 && stepIs(chain[0], 'getByRole', 'region', { name: 'The designer' }) && stepIs(chain[1], 'getByRole', 'heading', { name }));
  if (!has('toBeVisible', (chain) => headingShown(chain, step))) problems.push(`It does not expect the step "${step}" to be shown.`);
  if (!has('toHaveText', (chain) => stepIs(chain[0], 'getByRole', 'alert'), (value) => value === 'We could not save your design. Nothing you typed is lost.')) problems.push('It does not expect the line with role alert, "We could not save your design. Nothing you typed is lost."');
  // Where each error and each issue is shown: a control of the design step, or a field of the wording step.
  const places: { path: string; message: string; where: { pick: (chain: Chain) => boolean; said: string } | null }[] =
    error === 'invalid-design'
      ? (answer.errors ?? []).map((one) => ({ path: one.path, message: one.message, where: controlOf(one.path) }))
      : (answer.issues ?? []).map((one) => {
          const pick = fieldIs(one.sectionId, one.path);
          return { path: `${one.sectionId}:${one.path}`, message: one.message, where: pick ? { pick, said: `the field of ${one.sectionId}:${one.path}` } : null };
        });
  places.forEach(({ path, message, where }, at) => {
    if (!where) return;
    const [sectionId, field] = path.split(':') as [string, string];
    if (!has('toHaveAccessibleDescription', where.pick, error === 'invalid-design' ? undefined : (value) => matchesOne(value, messagesFor(sectionId, field)))) {
      problems.push(`It does not expect a message at ${where.said}, where the ${error === 'invalid-design' ? 'error' : 'issue'} at "${path}" belongs${error === 'invalid-content' ? ', in the words of the page\'s own check' : ''}.`);
    }
    if (error === 'invalid-content' && !has('toHaveAttribute', where.pick, (value) => Array.isArray(value) && value[0] === 'aria-invalid' && value[1] === 'true')) problems.push(`It does not expect the field of "${path}" to be marked aria-invalid="true".`);
    if (at === 0 && !(has('toBeFocused', where.pick) && has('toBeInViewport', where.pick))) problems.push('It does not expect the first of them to be focused and in view.');
    if (!has('toHaveCount', (chain) => stepIs(chain[0], 'getByText', message), (value) => value === 0)) problems.push(`It does not expect the server's message of the ${error === 'invalid-design' ? 'error' : 'issue'} at "${path}" to be shown nowhere.`);
  });
  if (!has('toHaveValue', (chain) => stepIs(chain[0], 'getByLabel', 'Business name'), (value) => value === 'Northside Café')) problems.push('It does not expect the business name the visitor typed to still be in its field.');
  if (error === 'invalid-content') {
    const kept = (answer.issues ?? []).every((one) => { const pick = fieldIs(one.sectionId, one.path); return pick !== null && has('toHaveValue', pick); });
    if (!kept) problems.push('It does not expect what was typed in each field of an issue to still be there.');
  }
  if (!run.state.some((one) => one.test === test && one.matcher === 'toHaveLength' && one.expected === 0)) problems.push('It does not expect the double to hold no design, which is how nothing is shown to be sent again by itself.');
  return problems;
}

const GROUPS: { title: string; checks: Check[] }[] = [
  { title: 'what plan.md tells the server, the page and its builder', checks: ON_THE_WORDS },
  { title: 'the tests plan.md gives, run as the plan gives them', checks: ON_THE_TESTS },
];

type Audit = { read: Read; failed: Map<string, string[]> };

/** Runs every check on a plan. A check that passes is left out of `failed`. */
async function audit(lines: Plan): Promise<Audit> {
  const read = await readThePlan(lines);
  const failed = new Map<string, string[]>();
  for (const check of GROUPS.flatMap((group) => group.checks)) {
    const problems = check.problems(read);
    if (problems.length) failed.set(check.name, problems);
  }
  return { read, failed };
}

const BASE = await audit(PLAN);
const EVERY = GROUPS.flatMap((group) => group.checks).map((check) => check.name);

console.log(`plan.md as it is: ${EVERY.length - BASE.failed.size} of ${EVERY.length} checks pass.`);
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

// ---------- each fault put back into a copy of the plan ----------

/** A copy of the plan with the one line of task `id` that matches `from` replaced. It throws unless exactly one line does. */
function editedIn(plan: Plan, id: string, from: RegExp, to: string | ((line: string) => string)): Plan {
  const task = section(plan, headingOfTask(id));
  const found = task.lines.flatMap((line, at) => (from.test(line) ? [at] : []));
  if (found.length !== 1) throw new Error(`Task ${id} has ${found.length} lines that match ${from}, not one.`);
  const out = [...plan];
  const at = task.at + found[0]!;
  out[at] = typeof to === 'string' ? to : to(out[at]!);
  return out;
}

/** A copy of the plan with one test taken out of a block of the plan: from its title to the line that closes the test, which stands alone. */
function withoutTest(plan: Plan, title: string): Plan {
  const start = plan.findIndex((line) => line.includes(title));
  if (start === -1 || plan.filter((line) => line.includes(title)).length !== 1) throw new Error(`"${title}" is on ${plan.filter((line) => line.includes(title)).length} lines of the plan, not on one.`);
  const end = plan.findIndex((line, at) => at > start && line === '});');
  if (end === -1) throw new Error(`No line after "${title}" closes the test.`);
  return [...plan.slice(0, start), ...plan.slice(end + 1)];
}

/** The plan as issue #46 found it, line by line, where one line is enough to put a fault back. */
const AS_IT_WAS = {
  order:
    "`POST /api/designs`, `PUT /api/designs/:token` and `POST /api/designs/:token/submit` check, in this order: the body is under 512 KB (413 `too-large`), the request is from the builder's own pages (403 `cross-origin`), the rate limit (429 `too-many`), the bot token (403 `bot`), then the content.",
  j1Second:
    "`POST` and `PUT` check the content on the server with the page's own checks, `validateDesign` and `validateContent`: the same code the builder page runs, so the server never trusts a check that only the browser made (Task 4.3). A body that is not JSON, or not an object, answers 400 `invalid-json`. A refusal stores nothing, so a `GET` after it reads as it did before. When a save is refused, the builder page shows each error and issue at its own field and keeps everything the visitor typed.",
  j2: 'Every route from `GET /api/admin/team` to the end needs a session and a same-site request. Without a session it answers 401. With no `SESSION_SECRET` set, every admin route answers 503 `not-configured`.',
  stage2Row: '| 2.1 | The other nine themes, each with its default colour set | 9 | its own theme files, its own font source file and font folder, its own preset file |',
  starters: '- Create: `src/site/starters/index.ts`, `src/site/starters/<industry>/<n>.json` (two per industry)\n- Modify: `src/site/starters/types.ts`',
} as const;

/** A known-bad copy: what is put back, how, and the checks that must fail on it and no others. */
type Planted = { what: string; plant: (lines: Plan) => Plan; fails: string[] };

const T36 = {
  design: "test('a save refused for its design shows each error",
  wording: "test('a save refused for its wording shows each issue",
};
const T43 = {
  submit: "test('what is sent is checked: a body that is not JSON, or not an object, is refused, and the design is still a draft'",
  create: "test('an industry or a starting design of another kind is refused",
  put: "test('what is saved is checked: a note of another kind is refused",
};
const T47 = ['a design with no header is refused', 'a link to a script address is refused', 'a body that is not JSON, or not an object, is refused', 'a note of another kind is refused'].map((one) => `test('a change by an admin is checked: ${one}`);

const PLANTED: Planted[] = [
  { what: 'J.1 says again that PUT /api/designs/:token checks the bot token', plant: (lines) => edited(lines, [{ from: /^`POST \/api\/designs`, `PUT \/api\/designs\/:token` and `POST \/api\/designs\/:token\/submit` check, in this order: the body is read/, to: AS_IT_WAS.order }]), fails: [NAME.bot] },
  { what: "J.1's second paragraph is put back as it was", plant: (lines) => edited(lines, [{ from: /^`POST` and `PUT` check the content on the server with the page's own checks/, to: AS_IT_WAS.j1Second }]), fails: [NAME.everyRoute, NAME.kinds] },
  { what: 'J.2 no longer says that a route which reads JSON answers 400 invalid-json', plant: (lines) => edited(lines, [{ from: /^Every route from `GET \/api\/admin\/team` to the end needs a session/, to: AS_IT_WAS.j2 }]), fails: [NAME.everyRoute] },
  { what: 'Task 4.3 says "The two routes" again, and leaves submit out', plant: (lines) => edited(lines, [{ from: /^\*\*A body that cannot be read\.\*\*/, to: (line) => line.replace('`POST`, `PUT` and `submit` each answer 400 `invalid-json` to both', 'The two routes answer 400 `invalid-json` to both') }]), fails: [NAME.everyRoute] },
  { what: 'Task 4.3 no longer says what happens to a note, an industry or a starterId of another kind', plant: (lines) => edited(lines, [{ from: /^\*\*The rest of the body\.\*\*/, to: '' }]), fails: [NAME.kinds] },
  { what: 'the three tests of a body that cannot be read are taken out of Task 4.3', plant: (lines) => withoutTest(withoutTest(withoutTest(lines, T43.submit), T43.create), T43.put), fails: [NAME.submitBody, NAME.createKinds, NAME.putKinds] },
  { what: 'one test of Task 4.7 calls a helper it does not bring in', plant: (lines) => editedIn(lines, '4.7', /^ {2}const a = await createDesign\(request\);$/, '  await adminSessionX(request);\n  const a = await createDesign(request);'), fails: [NAME.adminRuns] },
  { what: 'the four tests of a refusal are taken out of Task 4.7', plant: (lines) => T47.reduce((copy, title) => withoutTest(copy, title), lines), fails: [NAME.adminDesign, NAME.adminFormat, NAME.adminBody, NAME.adminNote] },
  { what: 'Task 4.7 has no step that proves each refusal can fail', plant: (lines) => editedIn(lines, '4.7', /^- \[ \] \*\*Step 4: Prove that each refusal can fail\*\*$/, '- [ ] **Step 4: Notes**'), fails: [NAME.adminProof] },
  { what: "the bullet on a refused save is taken out of Task 3.6", plant: (lines) => edited(lines, [{ from: /^- \*\*A refused save\.\*\*/, to: '' }]), fails: [NAME.refusedSave] },
  { what: 'the double can no longer refuse a save', plant: (lines) => edited(lines, [{ from: /^export function refuseNextSave\(answer: Refusal\): void;$/, to: '' }]), fails: [NAME.refusedSave] },
  // With the two tests gone, Step 3's "five tests" is wrong as well: that check reads the count against the file.
  { what: 'the two tests of a refused save are taken out of Task 3.6', plant: (lines) => withoutTest(withoutTest(lines, T36.design), T36.wording), fails: [NAME.saveDesign, NAME.saveWording, NAME.refusedSave] },
  { what: "the test of Task 3.2 gives its context no href, as it was", plant: (lines) => edited(lines, [{ from: /ctx: \{ mode: 'export', href: \(target\) => target, photoSrc: \(\) => 'x'/, to: (line) => line.replace('href: (target) => target, ', '') }]), fails: [NAME.contexts] },
  { what: "the sweep harness of K.3 gives its context no href", plant: (lines) => edited(lines, [{ from: /ctx: \{ mode: 'preview', href: \(target: string\) => target,/, to: (line) => line.replace('href: (target: string) => target, ', '') }]), fails: [NAME.contexts] },
  { what: 'the row of 2.1 in the table of Stage 2 says its own preset file again', plant: (lines) => edited(lines, [{ from: /^\| 2\.1 \| The other nine themes, each with its default colour set \| 9 \| its own theme files, its own font source file and font folder\. The preset/, to: AS_IT_WAS.stage2Row }]), fails: [NAME.presets] },
  { what: 'D.5 says a theme has its own preset file where it does not exist yet again', plant: (lines) => edited(lines, [{ from: /^Each theme follows Sunlit's and Bold's shape exactly: one TypeScript file, one stylesheet and one or two font source files\. The preset/, to: (line) => line.replace('one stylesheet and one or two font source files. The preset of each theme is already there: Task 1.5 made all ten, one file each, in Appendix C.4, so a theme writes no preset file.', 'one stylesheet, one or two font source files, and its own preset file where it does not exist yet') }]), fails: [NAME.presets] },
  { what: 'Task 2.3 only modifies src/site/starters/types.ts again, and says nothing of Task 3.1', plant: (lines) => edited(lines, [{ from: /^- Create: `src\/site\/starters\/types\.ts` \(only when Task 3\.1/, to: AS_IT_WAS.starters }]), fails: [NAME.starters] },
  { what: "Task 1.5's Files line no longer lists src/site/tokens/presets/types.ts", plant: (lines) => edited(lines, [{ from: /^- Create: `src\/site\/tokens\/derive\.ts`, `src\/site\/tokens\/presets\/types\.ts`, /, to: (line) => line.replace('`src/site/tokens/presets/types.ts`, ', '') }]), fails: [NAME.task15] },
];

/** The checks that fail on a copy and not on the plan, by name and in a steady order. */
const newlyFailed = (copy: Audit): string[] => [...copy.failed.keys()].filter((name) => !BASE.failed.has(name)).sort();

describe('the same checks on copies of plan.md with one fault put back', () => {
  it('every check has a fault that makes it fail', () => {
    expect([...new Set(PLANTED.flatMap((one) => one.fails))].sort()).toEqual([...EVERY].sort());
  });

  for (const { what, plant, fails } of PLANTED) {
    it(`report only their own check when ${what}`, async () => {
      const copy = plant(PLAN);
      // The fault is in the copy, and nowhere else.
      expect(copy.join('\n'), 'So this fault cannot be planted: the copy is the plan.').not.toBe(PLAN.join('\n'));
      expect(newlyFailed(await audit(copy)), summary(BASE.read)).toEqual([...fails].sort());
    });
  }
});
