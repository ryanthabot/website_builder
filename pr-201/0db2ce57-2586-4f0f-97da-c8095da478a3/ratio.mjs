// What a page draws for the photos of a layout: the shape each asks for (the width and height it names) and the box it
// is drawn in, so the two can be compared.   node artifacts/probe/ratio.mjs offers-1
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [layout = 'offers-1', theme = 'sunlit'] = process.argv.slice(2);
const server = await createServer({ root: process.cwd(), configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { layoutDocument } = await server.ssrLoadModule('/tests/sweep/sweep.ts');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.route('http://site.test/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: layoutDocument(layout, theme, 'default') }));
  await page.goto(`http://site.test/${layout}/${theme}/default.html`);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const read = await page.evaluate(() =>
      [...document.querySelectorAll('img.ui-photo')].map((img) => {
        const box = img.getBoundingClientRect();
        const asked = Number(img.getAttribute('width')) / Number(img.getAttribute('height'));
        const drawn = box.width / box.height;
        return `${img.className}: asks ${img.getAttribute('width')} by ${img.getAttribute('height')} (${asked.toFixed(4)}), drawn ${box.width.toFixed(1)} by ${box.height.toFixed(1)} (${drawn.toFixed(4)}), ratio ${getComputedStyle(img).aspectRatio}`;
      }),
    );
    console.log(`${width}px: ${read.join(' | ')}`);
  }
} finally {
  await browser.close();
  await server.close();
}
