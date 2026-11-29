// Runs Lighthouse, on a phone and a slow connection, on three public pages: the home page, a blog post and a legal page
// (the vision, "Search and speed"). It fails under the scores the vision sets (issue #302).
// Start `npm run preview` first, then run:   npm run check:lighthouse
// Or give a live address:                     npm run check:lighthouse -- https://example.workers.dev
// The browser is one already on the machine, given as --chrome=<path> or in CHROME_PATH: the one that
// `npx playwright install chromium` installed is enough, and nothing else is downloaded. Without it, an installed Chrome is looked for.
//
// For tests/unit/lighthouse.test.ts, which runs this script as a tool and runs no Lighthouse:
//   node scripts/lighthouse.mjs pages    reads the site's sitemap on its input, prints the pages a run would read, as JSON
//   node scripts/lighthouse.mjs floors   prints the four floors, as JSON
//   node scripts/lighthouse.mjs judge    reads on its input what a run read, as JSON; prints the report, and ends as a run ends

/** Where the script reads when no address is given: the port `npm run preview` answers on. (O.9 said 8788.) */
const PREVIEW = 'http://localhost:4173';

/** The floors the vision sets: performance 95 or higher, and 100 for the other three. */
const FLOORS = { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 };

/** The blog posts of a sitemap, in its order: every address under /blog/ but the list itself. */
const postsIn = (sitemap) =>
  [...sitemap.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)].map((one) => new URL(one[1]).pathname).filter((path) => path.startsWith('/blog/') && path !== '/blog/');

/**
 * The pages a run reads for a sitemap, and what it cannot. The blog post is the first the site's sitemap lists, so a run needs no
 * build of its own and reads a live address the same way. The two example posts are drafts, and a draft is built only with
 * BLOG_DRAFTS=1: a preview of a build without it has no post, and that is reported as not run, never as passed.
 */
function plan(sitemap) {
  const post = postsIn(sitemap)[0];
  return {
    pages: ['/', ...(post ? [post] : []), '/privacy/'],
    notRun: post ? [] : ['no post is in the sitemap, so no blog post was read. The two example posts are drafts, and a draft is built only with BLOG_DRAFTS=1.'],
  };
}

/**
 * The line under a page's own for a score under its floor, or nothing when the score is on its floor. It names the audits that keep
 * the score there. One of them is no fault while the site is not launched: `is-crawlable` fails on every public page until
 * `launchReady` is true in content/site.ts (plan.md 5.5), which is by design, so the owner is not sent looking for a fault that is none.
 */
function under(read, category) {
  if (!(read.scores[category] < FLOORS[category])) return undefined;
  const failed = read.failed?.[category] ?? [];
  const audits = failed.length === 0 ? '' : failed.length === 1 ? `: the audit that fails is ${failed[0]}` : `: the audits that fail are ${failed.join(', ')}`;
  const byDesign =
    category === 'seo' && failed.length === 1 && failed[0] === 'is-crawlable'
      ? '. That is by design while launchReady is false in content/site.ts (plan.md 5.5): every public page asks not to be listed until it is true. It is no fault while that is so; once it is true, it is one'
      : '';
  return `  ${read.path}: ${category} ${read.scores[category]} is under its floor of ${FLOORS[category]}${audits}${byDesign}.`;
}

/** Prints what a run read: one line per page, and one under it for each score under its floor. Returns whether anything is under a floor or was not read. */
function report(read) {
  let failed = false;
  for (const one of read) {
    if (one.notRun) {
      console.log(`${one.path}: NOT RUN: ${one.notRun}`);
      failed = true;
      continue;
    }
    const scores = Object.fromEntries(Object.keys(FLOORS).map((key) => [key, Math.round(one.scores[key])]));
    console.log(`${one.path}: ${Object.entries(scores).map(([key, score]) => `${key} ${score}`).join(', ')}`);
    for (const category of Object.keys(FLOORS)) {
      const line = under({ ...one, scores }, category);
      if (line) console.log(line);
      failed = failed || line !== undefined;
    }
  }
  return failed;
}

/** What the script was given on its input, read whole. */
const stdin = async () => {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
};

/** The run itself: Lighthouse on each page, in the browser given, then the report. */
async function run(base, chromePath) {
  const sitemap = await fetch(`${base}/sitemap.xml`);
  if (!sitemap.ok) throw new Error(`The sitemap was not read at ${base}/sitemap.xml (it answered ${sitemap.status}). Start \`npm run preview\` first, or give a live address.`);
  const { pages, notRun } = plan(await sitemap.text());
  // Both are loaded here and not at the top, so the three commands for the test load neither.
  const { default: lighthouse } = await import('lighthouse');
  // The installed chrome-launcher (1.2.3) names it `launch`, as its README does; O.9 wrote `chromeLaunch`.
  const { launch: chromeLaunch } = await import('chrome-launcher');
  const chrome = await chromeLaunch({ chromePath, chromeFlags: ['--headless=new'] });
  const read = [];
  try {
    for (const path of pages) {
      const result = await lighthouse(base + path, { output: 'json', onlyCategories: Object.keys(FLOORS), port: chrome.port });
      const { categories, audits } = result.lhr;
      read.push({
        path,
        scores: Object.fromEntries(Object.keys(FLOORS).map((key) => [key, Math.round(categories[key].score * 100)])),
        // The audits that keep each score under 100: those of the category that count for it (their weight is over 0) and that fail.
        failed: Object.fromEntries(
          Object.keys(FLOORS).map((key) => [
            key,
            (categories[key].auditRefs ?? []).filter((ref) => ref.weight > 0 && audits[ref.id]?.score !== null && audits[ref.id].score < 1).map((ref) => ref.id),
          ]),
        ),
      });
    }
  } finally {
    await chrome.kill();
  }
  read.push(...notRun.map((why) => ({ path: 'the blog post', notRun: why })));
  return read;
}

const args = process.argv.slice(2);
const command = args[0] && !/^(https?:\/\/|--)/.test(args[0]) ? args[0] : undefined;
const base = (args.find((one) => /^https?:\/\//.test(one)) ?? PREVIEW).replace(/\/$/, '');
const chromePath = args.find((one) => one.startsWith('--chrome='))?.slice('--chrome='.length) || process.env.CHROME_PATH || undefined;

if (command === 'floors') {
  console.log(JSON.stringify(FLOORS));
} else if (command === 'pages') {
  console.log(JSON.stringify(plan(await stdin())));
} else if (command === 'judge') {
  process.exitCode = report(JSON.parse(await stdin())) ? 1 : 0;
} else if (command === undefined) {
  try {
    process.exitCode = report(await run(base, chromePath)) ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
} else {
  console.error(`"${command}" is not a command of this script. Its commands are pages, floors and judge, or an address to read.`);
  process.exitCode = 2;
}
