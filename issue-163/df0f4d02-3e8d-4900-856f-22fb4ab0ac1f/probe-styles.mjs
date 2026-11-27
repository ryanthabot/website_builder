// A probe: does the layout page of K.3 (`layoutDocument`) hold every rule of the styles it is given?
// `buildPreviewStyles()` is a list, and `${list}` joins its parts with a comma. In a stylesheet a comma before a rule
// puts that comma into the rule's selector, and the rule is dropped. This counts the rules the browser keeps in the
// plan's page, and the rules it keeps when the same parts are joined with a line break.
// Usage: node artifacts/task-1-13/probe-styles.mjs
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const vite = await createServer({ root: process.cwd(), configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { layoutDocument } = await vite.ssrLoadModule('/tests/sweep/sweep.ts');
const { buildPreviewStyles } = await vite.ssrLoadModule('/src/site/generator/styles.ts');
const pieces = buildPreviewStyles();
const joined = pieces.join('\n');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
let keptOfThePlan = 0;
let keptJoined = 0;
let lost = [];
for (const key of ['header-1', 'hero-1', 'faq-1', 'faq-2', 'contact-1', 'footer-1']) {
  const html = layoutDocument(key, 'sunlit', 'default');
  const commas = (/<style>([\s\S]*?)<\/style>/.exec(html)?.[1]?.match(/\},/g) ?? []).length;
  await page.setContent(html, { waitUntil: 'load' });
  const read = await page.evaluate((text) => {
    const whole = [...(() => {
      const probe = document.createElement('style');
      probe.textContent = text;
      document.head.append(probe);
      const rules = [...probe.sheet.cssRules].map((rule) => rule.cssText);
      probe.remove();
      return rules;
    })()];
    const ofThePage = [...document.querySelector('style').sheet.cssRules].map((rule) => rule.cssText);
    const style = getComputedStyle(document.body);
    return {
      ofThePage: ofThePage.map((rule) => rule.slice(0, 110)),
      missing: whole.filter((rule) => !ofThePage.includes(rule)).map((rule) => rule.slice(0, 110)),
      rules: ofThePage.length,
      whole: whole.length,
      boxSizing: style.boxSizing,
      themeTokens: getComputedStyle(document.documentElement).getPropertyValue('--space-section').trim(),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  }, joined);
  keptOfThePlan = read.rules;
  keptJoined = read.whole;
  lost = read.missing;
  console.log(`${key}: ${commas} commas in the page's <style>; the browser keeps ${read.rules} rules of ${read.whole}; body box-sizing ${read.boxSizing}; --space-section "${read.themeTokens}"; scrollWidth ${read.scrollWidth} of ${read.clientWidth}`);
}
console.log(`\nThe plan's page keeps ${keptOfThePlan} rules. The same parts joined with a line break keep ${keptJoined}. Lost (${lost.length}):`);
for (const rule of lost) console.log(`  ${rule}`);
await browser.close();
await vite.close();
