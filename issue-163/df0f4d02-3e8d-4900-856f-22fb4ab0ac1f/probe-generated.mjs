// A probe: is the failure of footer-1 the layout's, and not the harness's? Each of the 24 pages (six layouts, four
// wordings, one theme) is written the way a download writes it: `renderDocument`, and the styles `buildExportStyles`
// gives in a styles.css of their own, the fonts from public/fonts. Then `measure` of K.3 at the 13 widths of K.3.
// Usage: node artifacts/task-1-13/probe-generated.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const vite = await createServer({ root: process.cwd(), configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { LAYOUTS } = await vite.ssrLoadModule('/src/site/contract/catalog.ts');
const { getTheme, THEMES } = await vite.ssrLoadModule('/src/site/themes/index.ts');
const { renderDocument } = await vite.ssrLoadModule('/src/site/generator/render.tsx');
const { buildExportStyles } = await vite.ssrLoadModule('/src/site/generator/styles.ts');
const { buildFixtureContent } = await vite.ssrLoadModule('/src/site/spec/fixtures.ts');
const { WIDTHS, measure } = await vite.ssrLoadModule('/tests/sweep/sweep.ts');
const { iconSymbols } = await vite.ssrLoadModule('/src/site/icons/index.ts');
const notice = readFileSync('src/site/icons/LICENSE', 'utf8').replace(/\s+/g, ' ').trim();
const MIME = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' };
const STAND_IN = (width) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

const browser = await chromium.launch();
let runs = 0;
let fails = 0;
let fonts = 0;
for (const key of LAYOUTS.keys()) {
  const mod = LAYOUTS.get(key);
  for (const theme of THEMES) {
    for (const size of ['default', 'long', 'min', 'many']) {
      const design = { v: 1, theme: theme.id, colours: { preset: theme.colours.preset }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
      const input = { design, content: buildFixtureContent(design, size), mode: 'export', ctx: { mode: 'export', href: (target) => target, photoSrc: (_id, shape, width) => STAND_IN(width), placeholderSrc: (shape, width) => STAND_IN(width) } };
      const body = renderDocument(input, { title: `${key} on ${theme.id}`, description: '', url: 'https://example.test/', themeColor: '#ffffff', styles: ['styles.css'], iconNotice: notice, icons: [...new Set([...renderDocument(input, { title: 'x', description: '', url: '', themeColor: '#fff', styles: [], iconNotice: notice, icons: [], inlineScript: '' }).matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]))], inlineScript: '' });
      const css = buildExportStyles(design, theme.id).join('\n');
      const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
      await page.route('http://site.test/**', (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/' || path === '/index.html') return route.fulfill({ status: 200, contentType: MIME.html, body });
        if (path === '/styles.css') return route.fulfill({ status: 200, contentType: MIME.css, body: css });
        if (path.startsWith('/fonts/')) {
          try {
            return route.fulfill({ status: 200, contentType: MIME.woff2, body: readFileSync(join('public', path)) });
          } catch {
            return route.fulfill({ status: 404, body: 'Not found' });
          }
        }
        return route.fulfill({ status: 404, body: 'Not found' });
      });
      const failed = [];
      await page.goto('http://site.test/');
      fonts += await page.evaluate(() => [...document.fonts].filter((face) => face.status === 'loaded').length);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const result = await page.evaluate(measure);
        runs += 1;
        if (result.overflow !== 0) failed.push({ width, ...result });
      }
      if (failed.length) {
        fails += 1;
        console.log(`FAIL ${key} on ${theme.id}, ${size}`);
        for (const one of failed) console.log(`  ${one.width}px: overflow ${one.overflow}px; ${one.offenders.join(', ')}`);
      }
      await page.close();
    }
  }
}
console.log(`\n${runs} readings on generated pages, ${fails} pages with a failure (of ${LAYOUTS.size * THEMES.length * 4}); ${fonts} font faces loaded in all.`);
await browser.close();
await vite.close();
