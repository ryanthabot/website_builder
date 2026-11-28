import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { consentBanner, heldScripts } from '../../src/site/consent/banner';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';
import type { Behaviour } from '../../src/site/contract/section';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { buildClientScript } from '../../src/site/generator/scripts';
import { renderBody } from '../../src/site/generator/render';
import { checkStructure } from '../../src/site/check/structure';
import { projectInput } from '../fixtures/input';
import { textOf } from '../helpers/project';

const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };

describe('the cookie banner', () => {
  it('names the tool and gives Accept and Reject the same markup apart from their names', () => {
    const html = consentBanner([cloudflare], { policyUrl: 'cookies/' });
    expect(html).toContain('Cloudflare Web Analytics');
    expect(html).toContain('href="cookies/"');
    expect(html).toMatch(/tabindex="-1" hidden>/);
    const buttons = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.replace(/accept/gi, 'x')).toBe(buttons[1]!.replace(/reject/gi, 'x'));
  });

  it('is open on the Cookie policy page, and needs no link to itself', () => {
    const html = consentBanner([cloudflare], { open: true });
    expect(html).toContain('data-consent-always');
    expect(html).not.toMatch(/tabindex="-1" hidden>/);
    expect(html).not.toContain('<a ');
  });

  it('holds a tool as a script the browser will not run', () => {
    const html = heldScripts([cloudflare]);
    expect(html).toContain('type="text/plain"');
    expect(html).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(html).toContain('data-cf-beacon="{&quot;token&quot;: &quot;abc123&quot;}"');
    expect(html).not.toContain('{{');
  });

  it('refuses a tool that is not on the list', () => {
    expect(() => heldScripts([{ ...cloudflare, id: 'ga4' }])).toThrow(/not a tool/);
  });
});

// ---------- Each rule of consent, proven to fail (issue #175, its rule 9) ----------
//
// vision.md: "Every check is proven to fail. Each check has a known-bad example that it must report." The plan's tests
// above and the sweep prove each rule of consent. A reading passes on nothing unless it is shown to report a fault, so
// every rule has a known-bad example here that the plan's tests do not have: the same reading runs on a good download,
// where it must say nothing, and on that download with the fault put in, where it must report. The faults are put in in
// memory. The rules whose known-bad needs a browser are at the end of `tests/sweep/consent.spec.ts`: rules 3, 5, 6
// and 10 there, on the page as a browser draws and runs it.

/** A reading: what is wrong with what it is given. Nothing wrong gives an empty list. */
type Reading<S> = (sample: S) => string[];
/** One rule of consent: a good sample, the same with each fault put in, and the reading that tells them apart. */
type Rule<S> = { rule: string; good: S; bad: S[]; read: Reading<S> };
/** A rule of any kind of sample, as the list reads it. A reading is only ever given its own rule's samples, so one kind stands in for all. */
type AnyRule = { rule: string; good: unknown; bad: unknown[]; read: Reading<unknown> };

/** What is wrong with a rule's known-bad examples: the reading reports the good sample, or says nothing of a bad one. */
function problemsOf({ rule, good, bad, read }: AnyRule): string[] {
  return [
    ...read(good).map((problem) => `${rule}: the reading reports the good sample: ${problem}`),
    ...bad.flatMap((sample, at) => (read(sample).length === 0 ? [`${rule}: the reading says nothing of its known-bad example ${at + 1}.`] : [])),
  ];
}
/** A rule of one kind of sample, as the list reads it. */
const asRule = <S>(rule: Rule<S>): AnyRule => ({ rule: rule.rule, good: rule.good, bad: rule.bad, read: rule.read as (sample: unknown) => string[] });

// ---------- The samples: a download held in memory ----------

type Download = ProjectFile[];
type Tool = { id: string; account: string };
/** Cloudflare's tool, as the sweep switches it on, and Plausible's, whose account is the site's own address. */
const TOOL: Tool = { id: 'cloudflare', account: 'abc123' };
const OTHER: Tool = { id: 'plausible', account: 'northside.example' };
/** Every page of a download: the home page and the four legal pages. */
const PAGES = ['public/index.html', 'public/privacy/index.html', 'public/terms/index.html', 'public/cookies/index.html', 'public/accessibility/index.html'];
/** A download with these tools on, and none when no tool is given. Each file is a copy, so that a fault can be put in without touching another sample. */
const download = async (...tools: Tool[]): Promise<Download> =>
  (await generateProject({ ...projectInput(), tools })).map((file) => ({ ...file, data: typeof file.data === 'string' ? file.data : file.data.slice() }));
const text = (files: Download, path: string): string => textOf(files.find((file) => file.path === path)!.data);
/** A download with one file changed. */
const withFile = (files: Download, path: string, change: (text: string) => string): Download =>
  files.map((file) => (file.path === path ? { ...file, data: change(text(files, path)) } : file));
/** A download with one of its legal pages changed. */
const withPage = (files: Download, slug: string, change: (html: string) => string): Download => withFile(files, `public/${slug}/index.html`, change);

const home = await download(TOOL);
const both = await download(TOOL, OTHER);
const off = await download();

// ---------- The readings ----------

/** Rule 1. Every page holds each tool on the list as a script the browser will not run, and the structure check reports no tool that would run. */
const eachToolHeld = (ids: string[]): Reading<Download> => (files) => [
  ...PAGES.flatMap((path) => ids.flatMap((id) => (text(files, path).includes(`<script type="text/plain" data-consent-tool="${id}"`) ? [] : [`${path} does not hold ${id} as a script the browser will not run.`]))),
  ...checkStructure(files).errors.filter((issue) => issue.code === 'TOOL_NOT_HELD').map((issue) => `${issue.path}: ${issue.code}: ${issue.detail}`),
];

/** Rule 2. A site with no tool holds no banner and no held tool on any page, and its script holds neither the consent interaction nor a line that writes a cookie. */
const noConsent: Reading<Download> = (files) => [
  ...PAGES.flatMap((path) => (text(files, path).includes('data-consent') ? [`${path} holds the banner or a held tool.`] : [])),
  ...(text(files, 'public/script.js').includes('data-consent') ? ['public/script.js holds the consent interaction.'] : []),
  ...(text(files, 'public/script.js').includes('document.cookie') ? ['public/script.js writes a cookie.'] : []),
];

/** The opening tag of a page's banner, or an empty string when the page has none. */
const bannerTag = (html: string): string => /<div class="ui-consent"[^>]*>/.exec(html)?.[0] ?? '';

/** Rule 3. A banner that is not the Cookie policy page's is closed when the page opens: hidden, and out of the tab order. */
const closedUntilOpened: Reading<string> = (html) => (/ tabindex="-1" hidden>$/.test(bannerTag(html)) ? [] : ['the banner is open when the page opens, or is in the tab order.']);

/** Rule 4. The Cookie policy page's banner is kept open, is not hidden, and carries the two things it says of a stored choice. */
const keptOpen: Reading<string> = (html) => {
  const tag = bannerTag(html);
  return [
    ...(/\sdata-consent-always(\s|>)/.test(tag) ? [] : ['the banner is not kept open.']),
    ...(/\shidden(\s|>)/.test(tag) ? ['the banner is hidden.'] : []),
    ...(/\sdata-accepted="[^"]+" data-rejected="[^"]+"/.test(tag) ? [] : ['the banner does not carry what it says of a stored choice.']),
  ];
};

/** Rule 5. Accept and Reject have the same markup apart from their names. */
const sameMarkup: Reading<string> = (html) => {
  const buttons = [...html.matchAll(/<button[^>]*>[^<]+<\/button>/g)].map((m) => m[0]);
  return buttons.length === 2 && buttons[0]!.replace(/accept/gi, 'x') === buttons[1]!.replace(/reject/gi, 'x') ? [] : ['Accept and Reject differ in more than their names.'];
};

/** Rule 6. The choice is kept for a year, and the one line that stores it stands in the click on the banner. */
const yearAndClick: Reading<string> = (script) => {
  const ages = [...script.matchAll(/Max-Age=(\d+)/g)].map((m) => Number(m[1]));
  const lines = script.split('\n');
  const stores = lines.flatMap((line, at) => (/^\s*document\.cookie\s*=/.test(line) ? [at] : []));
  const listens = lines.findIndex((line) => line.includes("banner.addEventListener('click'"));
  return [
    ...(ages.length === 1 && ages[0] === 31_536_000 ? [] : [`the choice is stored for ${ages.join(', ') || 'no'} second(s); a year is 31,536,000.`]),
    ...(stores.length === 1 && listens !== -1 && stores[0]! > listens ? [] : ['a choice is stored somewhere else than in the click on the banner.']),
  ];
};

/** Rule 7. The security policy allows a script to come from, and a request to go to, exactly the servers of the tools that are on. The page's own inline script is left out of the count. */
const policyOf = (tools: { scriptOrigin: string; connectOrigin?: string }[]): Reading<Download> => (files) => {
  const allowed = (name: string): string[] => (new RegExp(`${name} ([^;]+);`).exec(text(files, 'public/_headers'))?.[1] ?? '').trim().split(/\s+/).filter((source) => !source.startsWith("'sha256-"));
  const want = (origins: (string | undefined)[]): string => ["'self'", ...new Set(origins.filter((origin): origin is string => Boolean(origin)))].join(' ');
  return [
    ...(allowed('script-src').join(' ') === want(tools.map((tool) => tool.scriptOrigin)) ? [] : [`script-src allows ${allowed('script-src').join(' ')}.`]),
    ...(allowed('connect-src').join(' ') === want(tools.map((tool) => tool.connectOrigin)) ? [] : [`connect-src allows ${allowed('connect-src').join(' ')}.`]),
  ];
};

/** Rule 8. What the builder previews: the page as `renderBody` draws it in the preview, and the script of the interactions its layouts name. The preview is given no tool, and it has no way to take one. */
function preview(input: ReturnType<typeof projectInput>): { body: string; script: string; behaviours: Behaviour[] } {
  const behaviours = [...new Set(input.design.sections.flatMap((section) => [...LAYOUTS.get(`${section.type}-${section.layout}`)!.meta.behaviours]))];
  const ctx = { mode: 'preview' as const, href: (target: string) => target, photoSrc: () => '', placeholderSrc: () => '' };
  return { body: renderBody({ design: input.design, content: input.content, examples: input.examples, mode: 'preview', ctx }), script: buildClientScript(behaviours), behaviours };
}
/** Neither the page nor the script of a preview holds the banner, a held tool or the consent interaction. */
const noConsentInPreview: Reading<{ body: string; script: string }> = ({ body, script }) => [
  ...(/data-consent|type="text\/plain"/.test(body) ? ['the previewed page holds the banner or a held tool.'] : []),
  ...(script.includes('data-consent') ? ['the previewed script holds the consent interaction.'] : []),
];

/** Rule 9. Every rule has a known-bad example that its reading reports. A rule whose reading reports its good sample, or says nothing of a known-bad, is reported here by name. */
const everyRuleProven: Reading<AnyRule[]> = (rules) => rules.flatMap((one) => problemsOf(one));

/** Rule 10. The files of this task hold no key. A Cloudflare token is 32 hexadecimal characters, and the account a test gives is one of its two own. */
const OF_THIS_TASK = ['src/site/consent/tools.ts', 'src/site/consent/banner.ts', 'src/site/behaviours/consent.js', 'tests/sweep/consent.spec.ts', 'tests/unit/consent.test.ts'];
const ACCOUNTS = ['abc123', 'northside.example'];
// The second pattern is joined from two strings, so that this file's own text is not read as an account.
const ACCOUNT = new RegExp(['account', ": '([^']+)'"].join(''), 'g');
const noKey: Reading<Record<string, string>> = (files) =>
  Object.entries(files).flatMap(([path, source]) => [
    ...(/\b[0-9a-f]{32}\b/i.test(source) ? [`${path} holds 32 hexadecimal characters in a row, which is the shape of a token.`] : []),
    ...[...source.matchAll(ACCOUNT)].map((m) => m[1]!).flatMap((account) => (ACCOUNTS.includes(account) ? [] : [`${path} gives the account "${account}", which is not one of the test's own.`])),
  ]);

// ---------- The ten rules, each with its known-bad examples ----------

const page = text(home, 'public/index.html');
const policy = text(home, 'public/cookies/index.html');
const script = text(home, 'public/script.js');
const banner = consentBanner([cloudflare], { policyUrl: 'cookies/' });
const shown = preview(projectInput());
/** Plausible's held script on the Cookie policy page, made one the browser would run. */
const unheld = withPage(both, 'cookies', (html) => html.replace('<script type="text/plain" data-consent-tool="plausible"', '<script data-consent-tool="plausible"'));

const RULES: AnyRule[] = [
  // Plausible sets no cookie, and it waits for a yes on the Cookie policy page too.
  asRule({ rule: 'rule 1', good: both, bad: [unheld], read: eachToolHeld(['cloudflare', 'plausible']) }),
  asRule({ rule: 'rule 2', good: off, bad: [home], read: noConsent }),
  asRule({ rule: 'rule 3', good: page, bad: [page.replace(' tabindex="-1" hidden>', '>')], read: closedUntilOpened }),
  // The home page's banner, closed and with a link to the policy, put in place of the open one.
  asRule({ rule: 'rule 4', good: policy, bad: [policy.replace(bannerTag(policy), bannerTag(page))], read: keptOpen }),
  asRule({ rule: 'rule 5', good: banner, bad: [banner.replace('class="ui-consent-reject"', 'class="ui-consent-reject ui-consent-small"')], read: sameMarkup }),
  // A choice kept for a day, and one stored when the page opens.
  asRule({ rule: 'rule 6', good: script, bad: [script.replace('Max-Age=31536000', 'Max-Age=86400'), script.replace('  var choice = read();', "  document.cookie = 'consent=accept; Max-Age=31536000; Path=/';\n  var choice = read();")], read: yearAndClick }),
  // The server of a tool that is off, allowed in the policy of a download that switched on the other one.
  asRule({ rule: 'rule 7', good: home, bad: [withFile(home, 'public/_headers', (headers) => headers.replace("connect-src 'self'", "connect-src 'self' https://plausible.io"))], read: policyOf([CONSENT_TOOLS.cloudflare!]) }),
  // The consent interaction asked for in the script of a preview.
  asRule({ rule: 'rule 8', good: shown, bad: [{ ...shown, script: buildClientScript([...shown.behaviours, 'consent']) }], read: noConsentInPreview }),
];
// Rule 9 is the list itself. Its known-bad is a list in which one rule's known-bad is its good sample, so nothing proves that rule.
const firstEight: AnyRule[] = [...RULES];
RULES.push(asRule({ rule: 'rule 9', good: firstEight, bad: [firstEight.map((one, at) => (at === 4 ? { ...one, bad: [one.good] } : one))], read: everyRuleProven }));
RULES.push(asRule({ rule: 'rule 10', good: Object.fromEntries(OF_THIS_TASK.map((path) => [path, readFileSync(join(process.cwd(), path), 'utf8')])), bad: [{ 'planted.ts': ['account', `: '${'0123456789abcdef'.repeat(2)}'`].join('') }], read: noKey }));

describe('each rule of consent is proven to fail (issue #175, rule 9)', () => {
  it.each(RULES)('$rule: its reading says nothing of a good download and reports each known-bad', (rule) => {
    expect(problemsOf(rule)).toEqual([]);
  });

  it('names ten rules, and rule 9 among them', () => {
    expect(RULES.map((one) => one.rule)).toEqual(['rule 1', 'rule 2', 'rule 3', 'rule 4', 'rule 5', 'rule 6', 'rule 7', 'rule 8', 'rule 9', 'rule 10']);
  });

  it('rule 1: the fault is one the structure check names, on the page it was put in, and a download with both tools on has no error', () => {
    expect(checkStructure(unheld).errors.map((issue) => [issue.code, issue.path])).toContainEqual(['TOOL_NOT_HELD', 'public/cookies/index.html']);
    expect(checkStructure(both).errors).toEqual([]);
  });

  it('rule 2: the fixture of a download names no tool, and a download with no tool sets no cookie', () => {
    expect(Object.hasOwn(projectInput(), 'tools')).toBe(false);
    expect(text(off, 'public/cookies/index.html')).toContain('sets no cookies');
  });

  it('rule 7: with two tools on, their servers and no others; with none, the policy allows the site alone', () => {
    expect(policyOf([CONSENT_TOOLS.cloudflare!, CONSENT_TOOLS.plausible!])(both)).toEqual([]);
    expect(policyOf([])(off)).toEqual([]);
    console.log(`With one tool on: ${(text(home, 'public/_headers').match(/script-src [^;]+;|connect-src [^;]+;/g) ?? []).join(' ')}`);
    console.log(`With two tools on: ${(text(both, 'public/_headers').match(/script-src [^;]+;|connect-src [^;]+;/g) ?? []).join(' ')}`);
    console.log(`With no tool on: ${(text(off, 'public/_headers').match(/script-src [^;]+;|connect-src [^;]+;/g) ?? []).join(' ')}`);
  });

  it('rule 8: the layouts of the design name no consent interaction, so the preview never asks for it', () => {
    expect(shown.behaviours).not.toContain('consent');
  });
});
