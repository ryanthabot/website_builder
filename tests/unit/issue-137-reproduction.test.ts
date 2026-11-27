import { chromium, type Browser } from '@playwright/test';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { blocks, edited, readPlan, section, testsOf, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue 137. The click handler of the consent script of Appendix M.3 stored the choice and then called
 * `location.reload()` on every click, a first choice included. M.3 gave one reason, which holds only when a tool runs
 * in the page already: a script that has run cannot be taken back. On a first choice no tool runs. Each is still a
 * script of `type="text/plain"`, and the script's own `load()` turns each into a real one where it stands.
 *
 * The banner sits over the bottom of the window on every page of a site with a tool switched on, beside the form. One
 * tap on either button threw the page away, with what the visitor had typed: measured in Chromium with the handler as
 * it was, the page was loaded once more and the message field came back empty, on "Accept" and on "Reject" alike.
 *
 * The review of #166 found a fault in the first fix, which loaded the page again only when a choice was stored when the
 * page opened. On the Cookie policy page the banner stays open: with nothing stored, "Accept" and then "Reject" wrote
 * the cookie and loaded the page again never, so the tool went on running under a banner that said nothing was. The
 * page now loads again when a tool runs in the page: `load()` sets `running`, and the handler reads that.
 *
 * `src/site/behaviours/consent.js` is written by Task 1.16, so the script is read from M.3 and run in Chromium on a
 * page built from M.1 and M.2, with the form of E.6. This file began as the reproduction of the issue, and stays as its
 * regression test. The plan is held to the fix three ways: the script is run; the bullets and the sweep of Task 1.16
 * are read as text; and each handler as it was, put back into the plan in memory, must be reported.
 * A section of the plan is found by its heading and a block by what it holds, never by line number.
 */

const PLAN = readPlan();

const appendix = (plan: Plan, heading: RegExp, is: (block: Block) => boolean): string => {
  const found = blocks(section(plan, heading)).find(is);
  if (!found) throw new Error(`plan.md gives no such block under ${heading}.`);
  return found.body.join('\n');
};
const is = (lang: string, first?: string): ((block: Block) => boolean) => (block) => block.lang === lang && (first === undefined || block.body[0]?.startsWith(first) === true);
const consentScript = (plan: Plan): string => appendix(plan, /^### M\.3 /, is('js'));
const bannerCode = (plan: Plan): string => appendix(plan, /^### M\.2 /, is('ts'));
const consentTools = (plan: Plan): string => appendix(plan, /^### M\.1 /, is('ts'));
/** The sweep of Task 1.16, `tests/sweep/consent.spec.ts`, which is the task's first block. */
const consentSweep = (plan: Plan): string => {
  const found = blocks(section(plan, /^### Task 1\.16: /)).find((block) => block.lang === 'ts' && block.body.some((line) => line.startsWith("const BANNER = ")));
  if (!found) throw new Error('plan.md gives no sweep of Task 1.16.');
  return found.body.join('\n');
};
/** The bullet under the block of M.3 that speaks of the reload. */
const bulletOf = (plan: Plan): string => section(plan, /^### M\.3 /).lines.find((line) => /^- \*\*The page loads again/.test(line)) ?? '';
/** The rule of Task 1.16 for the cookie, which speaks of the reload too. */
const ruleOf = (plan: Plan): string => section(plan, /^### Task 1\.16: /).lines.find((line) => line.startsWith('- **A choice is kept for a year**')) ?? '';

/** The handler of M.3 as it was before #137: the one line that loads the page again on every click, and nothing after it. */
const OLD_HANDLER: Edit[] = [{ from: /^ {4}if \(running\) \{ location\.reload\(\); return; \}$/, to: '    location.reload();\n  });', until: '});' }];
/** The handler of the first fix of #137, the previous head of #166: the page loaded again only when a choice was stored when the page opened. */
const PREVIOUS_HEAD: Edit[] = [{ from: /^ {4}if \(running\) \{ location\.reload\(\); return; \}$/, to: '    if (choice) { location.reload(); return; }' }];

/** TypeScript as JavaScript, with nothing else changed. */
const toJs = (source: string): string => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
/** Runs one block of the plan as the file it is. A module it imports that starts with a dot must be in `deps`. */
function run(source: string, deps: Record<string, unknown>): Record<string, unknown> {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', toJs(source))(module.exports, (id: string) => {
    if (!(id in deps)) throw new Error(`A block of the plan asks for ${id}, which is not given.`);
    return deps[id];
  });
  return module.exports;
}
/** M.2 as the plan writes it, run on M.1. */
const bannerModule = (plan: Plan): Record<string, unknown> => run(bannerCode(plan), { './tools': run(consentTools(plan), {}) });
type ActiveTool = { id: string; account: string };
/** The one tool of the page, switched on: Cloudflare's, as the sweep of Task 1.16 switches it on. */
const toolOf = (plan: Plan): ActiveTool[] => [{ ...(run(consentTools(plan), {}).CONSENT_TOOLS as Record<string, object>).cloudflare, account: 'abc123' } as ActiveTool];

/** A page of a site with one tool switched on: the banner right after the start of the body (M.3), the form of E.6, the held tool, the script. */
function pageOf(plan: Plan, always = false): string {
  const tools = toolOf(plan);
  const banner = bannerModule(plan);
  const consentBanner = banner.consentBanner as (tools: ActiveTool[], options?: Record<string, unknown>) => string;
  const heldScripts = banner.heldScripts as (tools: ActiveTool[]) => string;
  return [
    '<!doctype html>',
    '<html lang="en" class="js">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Enquiry</title>',
    '<style>[hidden] { display: none !important; }</style>',
    '</head>',
    '<body>',
    consentBanner(tools, always ? { open: true } : { policyUrl: 'cookies/' }),
    '<main id="main">',
    '  <form class="ui-form ui-form-card" data-inquiry novalidate action="/api/inquiry" method="post" data-email="you@yourbusiness.com" data-success-text="Thanks. We have your request.">',
    '    <div class="ui-field">',
    '      <label for="contact-name">Name</label>',
    '      <input id="contact-name" name="name" type="text" required autocomplete="name" maxlength="80" />',
    '    </div>',
    '    <div class="ui-field">',
    '      <label for="contact-message">Message</label>',
    '      <textarea id="contact-message" name="message" rows="3" maxlength="2000"></textarea>',
    '    </div>',
    '    <button type="submit" class="ui-btn ui-btn-primary">Send request</button>',
    '  </form>',
    '</main>',
    heldScripts(tools),
    `<script>${consentScript(plan)}</script>`,
    '</body>',
    '</html>',
  ].join('\n');
}

const SENTENCE = 'Please call me about a boiler that will not light. Mornings are best.';

/** What the page is after the clicks. */
type After = {
  /** How many times the page was loaded again from the first click on: 0 when it stayed, 1 when it was thrown away. */
  navigations: number;
  /** A mark put on the page's own `window` before the first click. It is gone when the page was loaded again. */
  mark: boolean | undefined;
  /** What the message field holds after the clicks. */
  typed: string | undefined;
  /** Whether the banner is closed after the clicks. */
  bannerHidden: boolean | undefined;
  /** What the banner says of the stored choice, on the Cookie policy page. */
  state: string | null | undefined;
  /** How many tools are still held, as scripts the browser will not run. */
  held: number;
  /** How many tools are real scripts, which the browser runs. */
  real: number;
  /** How often the page asked for the tool. */
  asked: number;
  /** The choice the page stored. */
  cookie: string | undefined;
};

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

/**
 * Opens the page at a phone width, with `stored` as the choice already in the cookie or with none, types a sentence in
 * the message field key by key, and clicks each of `buttons` in turn.
 */
async function choose(plan: Plan, stored: '' | 'accept' | 'reject', buttons: ('Accept' | 'Reject')[], always = false): Promise<After> {
  const html = pageOf(plan, always);
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  try {
    const page = await context.newPage();
    let asked = 0;
    await context.route('https://static.cloudflareinsights.com/**', (route) => {
      asked += 1;
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    await context.route('http://site.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    if (stored) await context.addCookies([{ name: 'consent', value: stored, url: 'http://site.test/' }]);
    let loads = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) loads += 1;
    });
    await page.goto('http://site.test/');
    const opened = loads;
    await page.locator('#contact-message').click();
    await page.keyboard.type(SENTENCE);
    await page.evaluate(() => {
      (window as unknown as { mark: boolean }).mark = true;
    });
    // A click waits for the navigation it starts, when it starts one, so the next click, and what is read below, find
    // the page as it is then.
    for (const button of buttons) await page.getByRole('button', { name: button }).click();
    await page.waitForLoadState('networkidle');
    const read = await page.evaluate(() => {
      const banner = document.querySelector<HTMLElement>('[data-consent]');
      return {
        mark: (window as unknown as { mark?: boolean }).mark,
        typed: document.querySelector<HTMLTextAreaElement>('#contact-message')?.value,
        bannerHidden: banner?.hidden === true,
        state: banner?.querySelector('[data-consent-state]')?.textContent,
        held: document.querySelectorAll('script[type="text/plain"][data-consent-tool]').length,
        real: document.querySelectorAll('script[src]:not([type="text/plain"])').length,
      };
    });
    return { navigations: loads - opened, ...read, asked, cookie: (await context.cookies()).find((one) => one.name === 'consent')?.value };
  } finally {
    await context.close();
  }
}

describe('the consent script of M.3, run in Chromium', () => {
  it('with no choice stored, "Accept" stores the choice and the page stays: the tool loads where it was held, the banner closes, and the sentence is still in the field', async () => {
    const got = await choose(PLAN, '', ['Accept']);
    expect(got.navigations, 'the page was loaded again by a first choice').toBe(0);
    expect(got.mark, 'what the page held before the click is gone').toBe(true);
    expect(got.typed).toBe(SENTENCE);
    expect(got.held).toBe(0);
    expect(got.real).toBe(1);
    expect(got.asked).toBe(1);
    expect(got.bannerHidden).toBe(true);
    expect(got.cookie).toBe('accept');
  });

  it('with no choice stored, "Reject" stores the choice and the page stays: nothing loads, the banner closes, and the sentence is still in the field', async () => {
    const got = await choose(PLAN, '', ['Reject']);
    expect(got.navigations, 'the page was loaded again by a first choice').toBe(0);
    expect(got.mark, 'what the page held before the click is gone').toBe(true);
    expect(got.typed).toBe(SENTENCE);
    expect(got.held).toBe(1);
    expect(got.real).toBe(0);
    expect(got.asked).toBe(0);
    expect(got.bannerHidden).toBe(true);
    expect(got.cookie).toBe('reject');
  });

  it('on the Cookie policy page, with a choice of "accept" already stored, a click loads the page again, and the banner says which choice is stored', async () => {
    const got = await choose(PLAN, 'accept', ['Reject'], true);
    expect(got.navigations).toBe(1);
    expect(got.bannerHidden).toBe(false);
    expect(got.state).toBe('You have rejected cookies. Nothing that counts visits is loaded.');
    // The tool was asked for by the first page, which had "accept" stored. The page after the click asks for nothing.
    expect(got.asked).toBe(1);
    expect(got.real).toBe(0);
    expect(got.cookie).toBe('reject');
  });

  it('on the Cookie policy page, with nothing stored, "Accept" and then "Reject" loads the page once more, and no tool is left running', async () => {
    const got = await choose(PLAN, '', ['Accept', 'Reject'], true);
    expect(got.navigations, 'a tool had run in the page, so the page is loaded again to take it back').toBe(1);
    expect(got.real, 'real scripts of the tool left in the page').toBe(0);
    expect(got.held).toBe(1);
    expect(got.asked).toBe(1);
    expect(got.state).toBe('You have rejected cookies. Nothing that counts visits is loaded.');
    expect(got.cookie).toBe('reject');
  });

  it('and "Reject" and then "Accept", with nothing stored, keeps the page: no tool had run, so "Accept" loads it where it was held', async () => {
    const got = await choose(PLAN, '', ['Reject', 'Accept'], true);
    expect(got.navigations).toBe(0);
    expect(got.real).toBe(1);
    expect(got.held).toBe(0);
    expect(got.asked).toBe(1);
    expect(got.state).toBe('You have accepted cookies.');
  });

  it('and with the handler of M.3 as it was before #137 put back, a first choice loads the page again on both buttons, and the sentence is gone', async () => {
    const before = edited(PLAN, OLD_HANDLER);
    const accept = await choose(before, '', ['Accept']);
    const reject = await choose(before, '', ['Reject']);
    expect(accept.navigations, 'a first "Accept"').toBe(1);
    expect(reject.navigations, 'a first "Reject"').toBe(1);
    expect([accept.mark, reject.mark]).toEqual([undefined, undefined]);
    expect([accept.typed, reject.typed]).toEqual(['', '']);
  });

  it('and on the handler of the previous head, which read the stored choice once, the new case fails: no page is loaded again, and the tool is left running', async () => {
    const got = await choose(edited(PLAN, PREVIOUS_HEAD), '', ['Accept', 'Reject'], true);
    expect(got.navigations).toBe(0);
    expect(got.real).toBe(1);
    expect(got.state).toBe('You have rejected cookies. Nothing that counts visits is loaded.');
  });
});

// ---------- The plan, read as text ----------

/**
 * What the plan says of the reload: the script of M.3, the bullet under it, the rule of Task 1.16 and its sweep. Each
 * says when the page loads again (only when a tool runs in the page) and when it does not (on a first choice).
 */
function saidOf(plan: Plan): string[] {
  const out: string[] = [];
  const lines = consentScript(plan).split('\n');
  const reloads = lines.filter((line) => line.includes('location.reload('));
  if (reloads.length !== 1 || !/^ {4}if \(running\) \{ location\.reload\(\); return; \}$/.test(reloads[0]!)) {
    out.push('M.3: the one line that loads the page again does not stand behind the tool that runs in the page (running), so a first choice throws the page away, or a tool that runs is left under a banner that says nothing is loaded.');
  }
  // load() is what makes a tool run in the page, so it is what sets the flag.
  const opens = lines.findIndex((line) => line === '  var load = function () {');
  const closes = lines.findIndex((line, at) => at > opens && line === '  };');
  if (!lines.includes('  var running = false;') || opens === -1 || !lines.slice(opens, closes).includes('    running = true;')) {
    out.push('M.3: load() does not set running, so the handler cannot know that a tool runs in the page.');
  }
  const bullet = bulletOf(plan);
  if (!/^- \*\*The page loads again only when a tool runs in the page\.\*\*/.test(bullet) || !bullet.includes('On a first choice no tool runs, so the page stays')) {
    out.push('M.3: the bullet under the block does not say that the page loads again only when a tool runs in the page, and that a first choice keeps the page.');
  }
  if (!ruleOf(plan).includes('The page loads again only when a tool runs in the page')) {
    out.push("Task 1.16: its rule for the cookie does not say that the page loads again only when a tool runs in the page, as the block of M.3 does.");
  }
  const spec = consentSweep(plan);
  if (!/function loadsFrom\([^)]*\)[^{]*\{[\s\S]*?page\.on\('framenavigated'/.test(spec)) out.push('Task 1.16, tests/sweep/consent.spec.ts: nothing counts the times the page is loaded.');
  const tests = testsOf({ lang: 'ts', body: spec.split('\n'), line: 0, before: '' });
  const sentenceStays = /inputValue\(\)\)\.toBe\(SENTENCE\);/;
  const held: [string, RegExp[]][] = [
    ['test(\'a first "Accept" keeps the page', [/expect\(loads\(\)\)\.toBe\(0\);/, /toHaveCount\(0\);/, /toBeHidden\(\);/, sentenceStays]],
    ['test(\'a first "Reject" keeps the page', [/expect\(loads\(\)\)\.toBe\(0\);/, /expect\(asked\(\)\)\.toBe\(0\);/, /toBeHidden\(\);/, sentenceStays]],
    ["test('on the Cookie policy page, with a choice already stored, a click loads the page again", [/await expect\.poll\(loads\)\.toBe\(1\);/]],
    ["test('on the Cookie policy page, with nothing stored, Accept and then Reject loads the page once more", [/expect\(loads\(\)\)\.toBe\(0\);/, /await expect\.poll\(loads\)\.toBe\(1\);/, /toHaveCount\(0\);/]],
  ];
  for (const [start, wants] of held) {
    const body = tests.find((test) => test.name.startsWith(start))?.lines.join('\n');
    if (body === undefined) {
      out.push(`Task 1.16, tests/sweep/consent.spec.ts: there is no test that starts with ${start}.`);
      continue;
    }
    for (const want of wants) {
      if (!want.test(body)) out.push(`Task 1.16, tests/sweep/consent.spec.ts: the test that starts with ${start} does not hold ${want}.`);
    }
  }
  return out;
}

describe('the plan says when the page loads again, and when it does not', () => {
  it('the block of M.3, the bullet under it, the rule of Task 1.16 and its sweep agree: only when a tool runs in the page', () => {
    expect(saidOf(PLAN)).toEqual([]);
  });

  it('and the handler as it was is reported, read as text', () => {
    const found = saidOf(edited(PLAN, OLD_HANDLER));
    expect(found.some((one) => one.startsWith('M.3: the one line that loads the page again'))).toBe(true);
  });

  it('and a load() that sets nothing is reported', () => {
    expect(saidOf(edited(PLAN, [{ from: /^ {4}running = true;$/, to: '' }]))).toEqual(['M.3: load() does not set running, so the handler cannot know that a tool runs in the page.']);
  });

  it('and the bullet as it was is reported', () => {
    const was = edited(PLAN, [{ from: 'The page loads again only when a tool runs in the page.', to: '- **The page loads again after a choice.** A script that has run cannot be taken back. A fresh page can only match the choice.' }]);
    expect(saidOf(was).some((one) => one.startsWith('M.3: the bullet under the block'))).toBe(true);
  });

  it('and the rule of Task 1.16 as it was, after the first fix, is reported', () => {
    const was = edited(PLAN, [{ from: 'The page loads again only when a tool runs in the page, so what runs matches the choice', to: (line) => line.replace('The page loads again only when a tool runs in the page, so what runs matches the choice', 'The page loads again only when a choice was already stored, so what runs matches the choice') }]);
    expect(saidOf(was)).toEqual(["Task 1.16: its rule for the cookie does not say that the page loads again only when a tool runs in the page, as the block of M.3 does."]);
  });

  it('and a sweep without the four tests is reported', () => {
    const next = "test('Accept and Reject are the same size and sit on the same line', async ({ page }) => {";
    const was = edited(PLAN, [{ from: /^test\('a first "Accept" keeps the page/, to: next, until: next }]);
    const found = saidOf(was);
    expect(found.filter((one) => one.includes('there is no test that starts with'))).toHaveLength(4);
  });
});
