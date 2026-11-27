import { chromium, type Browser } from '@playwright/test';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { blocks, readPlan, section, type Block, type Plan } from './plan-read';

/**
 * Issue 137. The click handler of the consent script of Appendix M.3 stored the choice and then called
 * `location.reload()` on every click, a first choice included. M.3 gave one reason, which holds only when a choice was
 * already stored: a script that has run cannot be taken back. On a first choice no tool has run. Each is still a script
 * of `type="text/plain"`, and the script's own `load()` turns each into a real one where it stands.
 *
 * The banner sits over the bottom of the window on every page of a site with a tool switched on, beside the form. One
 * tap on either button threw the page away, with what the visitor had typed: measured in Chromium with the handler as
 * it was, the page was loaded once more and the message field came back empty, on "Accept" and on "Reject" alike.
 *
 * `src/site/behaviours/consent.js` is written by Task 1.16, so the script is read from M.3 and run in Chromium on a
 * page built from M.1 and M.2, with the form of E.6. This file began as the reproduction of the issue, and stays as its
 * regression test. A section of the plan is found by its heading and a block by what it holds, never by line number.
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

/** What the page is after a click on one of the two buttons. */
type After = {
  /** How many times the page was loaded again from the click on: 0 when it stayed, 1 when it was thrown away. */
  navigations: number;
  /** A mark put on the page's own `window` before the click. It is gone when the page was loaded again. */
  mark: boolean | undefined;
  /** What the message field holds after the click. */
  typed: string | undefined;
  /** Whether the banner is closed after the click. */
  bannerHidden: boolean | undefined;
  /** What the banner says of the stored choice, on the Cookie policy page. */
  state: string | null | undefined;
  /** How many tools are still held, as scripts the browser will not run. */
  held: number;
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
 * the message field key by key, and clicks `button`.
 */
async function choose(plan: Plan, stored: '' | 'accept' | 'reject', button: 'Accept' | 'Reject', always = false): Promise<After> {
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
    // A click waits for the navigation it starts, when it starts one, so what is read below is the page as it is then.
    await page.getByRole('button', { name: button }).click();
    await page.waitForLoadState('networkidle');
    const read = await page.evaluate(() => {
      const banner = document.querySelector<HTMLElement>('[data-consent]');
      return {
        mark: (window as unknown as { mark?: boolean }).mark,
        typed: document.querySelector<HTMLTextAreaElement>('#contact-message')?.value,
        bannerHidden: banner?.hidden === true,
        state: banner?.querySelector('[data-consent-state]')?.textContent,
        held: document.querySelectorAll('script[type="text/plain"][data-consent-tool]').length,
      };
    });
    return { navigations: loads - opened, ...read, asked, cookie: (await context.cookies()).find((one) => one.name === 'consent')?.value };
  } finally {
    await context.close();
  }
}

describe('the consent script of M.3, run in Chromium', () => {
  it('with no choice stored, "Accept" stores the choice and the page stays: the tool loads where it was held, the banner closes, and the sentence is still in the field', async () => {
    const got = await choose(PLAN, '', 'Accept');
    expect(got.navigations, 'the page was loaded again by a first choice').toBe(0);
    expect(got.mark, 'what the page held before the click is gone').toBe(true);
    expect(got.typed).toBe(SENTENCE);
    expect(got.held).toBe(0);
    expect(got.asked).toBe(1);
    expect(got.bannerHidden).toBe(true);
    expect(got.cookie).toBe('accept');
  });

  it('with no choice stored, "Reject" stores the choice and the page stays: nothing loads, the banner closes, and the sentence is still in the field', async () => {
    const got = await choose(PLAN, '', 'Reject');
    expect(got.navigations, 'the page was loaded again by a first choice').toBe(0);
    expect(got.mark, 'what the page held before the click is gone').toBe(true);
    expect(got.typed).toBe(SENTENCE);
    expect(got.held).toBe(1);
    expect(got.asked).toBe(0);
    expect(got.bannerHidden).toBe(true);
    expect(got.cookie).toBe('reject');
  });

  it('on the Cookie policy page, with a choice already stored, a click loads the page again, and the banner says which choice is stored', async () => {
    const got = await choose(PLAN, 'accept', 'Reject', true);
    expect(got.navigations).toBe(1);
    expect(got.bannerHidden).toBe(false);
    expect(got.state).toBe('You have rejected cookies. Nothing that counts visits is loaded.');
    // The tool was asked for by the first page, which had "accept" stored. The page after the click asks for nothing.
    expect(got.asked).toBe(1);
    expect(got.cookie).toBe('reject');
  });
});
