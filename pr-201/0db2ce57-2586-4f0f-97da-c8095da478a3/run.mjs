// A local probe for the layouts of one pull request. It is not the sweep: it reads the same page the sweep reads, through
// the same Vite server, and measures the same things, for the layouts it is given only. The sweep itself runs in CI.
//
//   node artifacts/probe/run.mjs offers-1 offers-2 ...
//
// For each layout, under every theme on the disk:
//   - how far the page scrolls sideways at the sweep's 13 widths, with the default, long, min and many wordings, and
//     with the default wording and the item in the middle asked to be highlighted (the sweep never draws that);
//   - the audit of the sweep at 390px and at 1280px (the sweep's own `audit`, read out of its file and compiled here);
//   - what a page with no script hides at 390px (the sweep's own `withoutScript`, read the same way);
//   - a picture of each wording at 390px and 1280px, and of the default one at 320px, under artifacts/probe/shots.
// The readings are written to artifacts/probe/report.txt and printed. The exit code is 1 when a reading is not clean.

import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const WANTED = process.argv.slice(2);
const SHOTS = join(ROOT, 'artifacts', 'probe', 'shots');
const SIZES = ['default', 'long', 'min', 'many'];

mkdirSync(SHOTS, { recursive: true });

// ---------- The two readings of the sweep that its file keeps to itself ----------

const spec = readFileSync(join(ROOT, 'tests', 'sweep', 'layouts.spec.ts'), 'utf8');
const between = (from, to) => {
  const start = spec.indexOf(from);
  const end = spec.indexOf(to, start);
  if (start === -1 || end === -1) throw new Error(`This probe cannot find "${from}" … "${to}" in tests/sweep/layouts.spec.ts.`);
  return spec.slice(start, end);
};
const compile = (name, text) => {
  const file = join(ROOT, 'artifacts', 'probe', `${name}.mjs`);
  // What a reading of the sweep takes from the top of its file: the builder of the audit, and the tags it asks of it.
  const head = [/import \{ AxeBuilder \} from '[^']+';/.exec(spec)?.[0] ?? '', /const TAGS = \[[^\]]*\];/.exec(spec)?.[0] ?? ''].join('\n');
  const out = ts.transpileModule(`${head}\n${text}\nexport { ${name} };\n`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  writeFileSync(file, out.outputText);
  return import(`file://${file.replaceAll('\\', '/')}`);
};

const { audit } = await compile('audit', between('function measureContrast', 'for (const key of LAYOUTS.keys()) {'));
const { withoutScript } = await compile('withoutScript', between('function withoutScript', 'const HIDDEN_WITHOUT_SCRIPT'));

/** What the sweep lets each layout hide with no script: its own list, read out of its file, so the probe holds a layout to what CI will. */
const HIDDEN = new Function(`${ts.transpileModule(between('const HIDDEN_WITHOUT_SCRIPT', 'for (const key of LAYOUTS.keys()) {'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\nreturn HIDDEN_WITHOUT_SCRIPT;`)();

// ---------- The library, through Vite ----------

const server = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' });
const load = (path) => server.ssrLoadModule(path);
const { LAYOUTS } = await load('/src/site/contract/catalog.ts');
const { THEMES, getTheme } = await load('/src/site/themes/index.ts');
const { WIDTHS, measure } = await load('/tests/sweep/sweep.ts');
const { renderBody } = await load('/src/site/generator/render.tsx');
const { buildFixtureContent } = await load('/src/site/spec/fixtures.ts');
const { buildPreviewStyles, rolesAsStyle } = await load('/src/site/generator/styles.ts');
const { resolveColourSet } = await load('/src/site/tokens/presets/index.ts');
const { iconSymbols } = await load('/src/site/icons/index.ts');

/** A stand-in photo the browser can draw, as the sweep's gallery draws one. */
const STAND_IN = (width) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

/** The wording a layout is drawn with. "highlight" is the default one with the item in the middle asked to be highlighted. */
const sizesOf = (mod) => {
  const sample = buildFixtureContent({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] }, 'default').sections[mod.meta.type];
  return sample && (Array.isArray(sample.items) || Array.isArray(sample.plans)) ? [...SIZES, 'highlight'] : SIZES;
};

/** The content of one wording, as the sweep's gallery builds it. */
function contentFor(mod, size) {
  const design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
  const content = buildFixtureContent(design, size === 'highlight' ? 'default' : size);
  if (size === 'highlight') {
    const list = content.sections[mod.meta.type].items ?? content.sections[mod.meta.type].plans;
    list[Math.floor((list.length - 1) / 2)].highlighted = true;
  }
  return content;
}

/** The page of one layout, as `layoutDocument` of the sweep writes it, with the wording asked for. */
function pageFor(key, themeId, size) {
  const mod = LAYOUTS.get(key);
  const theme = getTheme(themeId);
  const design = { v: 1, theme: themeId, colours: { preset: theme.colours.preset }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
  const body = renderBody({
    design,
    content: contentFor(mod, size),
    mode: 'preview',
    ctx: { mode: 'preview', href: (target) => target, photoSrc: (_id, _shape, width) => STAND_IN(width), placeholderSrc: (_shape, width) => STAND_IN(width) },
  });
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]))];
  const roles = rolesAsStyle(resolveColourSet(design.colours, theme.base).roles);
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId}" style="${roles}">`,
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${key} on ${themeId}</title><style>${buildPreviewStyles().join('\n')}</style></head>`,
    `<body><svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${iconSymbols(icons)}</svg>`,
    body,
    '</body></html>',
  ].join('\n');
}

const layouts = (WANTED.length > 0 ? WANTED : [...LAYOUTS.keys()]).filter((key) => LAYOUTS.has(key));
const themes = THEMES.map((theme) => theme.id);
const lines = [];
/** Written to the report and printed: something that is not clean. */
const say = (text) => { lines.push(text); console.log(text); };
/** Written to the report alone: a reading that is clean. */
const note = (text) => { lines.push(text); };

const MIME = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', txt: 'text/plain; charset=utf-8', xml: 'application/xml' };

/** The page of one layout at http://site.test/, with the files of public/ answered from the disk, as `serveGallery` does. */
async function serve(page, html) {
  await page.route('http://site.test/**', async (route) => {
    const parts = new URL(route.request().url()).pathname.split('/').filter(Boolean);
    let disk = null;
    try { disk = readFileSync(join(ROOT, 'public', ...parts)); } catch { disk = null; }
    if (disk) return route.fulfill({ status: 200, contentType: MIME[parts.at(-1)?.split('.').pop()] ?? 'application/octet-stream', body: disk });
    return route.fulfill({ contentType: MIME.html, body: html });
  });
}

/** The widths a wording is pictured at: the two of the audit for every wording, and 320px for the default one. */
const widthOf = (size) => (size === 'default' ? [320, 390, 1280] : [390, 1280]);

const browser = await chromium.launch();
let faults = 0;
try {
  for (const key of layouts) {
    for (const theme of themes) {
      const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
      const page = await context.newPage();
      for (const size of sizesOf(LAYOUTS.get(key))) {
        const html = pageFor(key, theme, size);
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await serve(page, html);
        const url = `http://site.test/${key}/${theme}/${size}.html`;

        // Sideways scroll, at every width.
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const reading = await page.evaluate(measure);
          if (reading.overflow !== 0) {
            faults += 1;
            say(`SIDEWAYS SCROLL  ${key} on ${theme}, ${size} wording, ${width}px: ${reading.overflow}px; ${reading.offenders.join(', ')}`);
          }
        }
        for (const width of widthOf(size)) {
          await page.setViewportSize({ width, height: 800 });
          await page.screenshot({ path: join(SHOTS, `${key}-${theme}-${size}-${width}.png`), fullPage: true });
        }

        // The audit, as the sweep runs it, on every wording.
        for (const width of [390, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          const { found, measured } = await audit(page);
          for (const one of found) {
            faults += 1;
            say(`AUDIT  ${key} on ${theme}, ${size} wording, ${width}px: ${one}`);
          }
          note(`audit  ${key} on ${theme}, ${size} wording, ${width}px: ${found.length} found, ${measured.length} measured`);
        }
      }

      // What a page with no script hides, with the default wording.
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await serve(page, pageFor(key, theme, 'default'));
      await page.setViewportSize({ width: 390, height: 800 });
      await page.goto(`http://site.test/${key}/${theme}/default.html`);
      const read = await page.evaluate(withoutScript, 'body');
      note(`no script  ${key} on ${theme} at 390px: hides ${JSON.stringify(read.hidden)}; unreached ${JSON.stringify(read.unreached)}; scripts ${read.scripts}`);
      // What the sweep holds each layout to: nothing hidden, unless its list says so.
      const allowed = HIDDEN[key] ?? [];
      if (JSON.stringify(read.hidden) !== JSON.stringify(allowed) || read.unreached.length > 0) {
        faults += 1;
        say(`HIDDEN WITH NO SCRIPT  ${key} on ${theme} at 390px: hides ${JSON.stringify(read.hidden)}, and the sweep allows ${JSON.stringify(allowed)}; unreached ${JSON.stringify(read.unreached)}`);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}

say('');
say(`${layouts.length} layouts on ${themes.length} themes: ${faults} fault(s).`);
writeFileSync(join(ROOT, 'artifacts', 'probe', 'report.txt'), `${lines.join('\n')}\n`);
process.exitCode = faults > 0 ? 1 : 0;
