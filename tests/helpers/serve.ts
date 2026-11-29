import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { LAYOUTS, THEMES, layoutDocument, sheetDocument, type ProjectFile } from '../sweep/sweep';

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2',
  webp: 'image/webp', jpg: 'image/jpeg', txt: 'text/plain; charset=utf-8', xml: 'application/xml',
};
const typeOf = (path: string): string => MIME[path.split('.').pop() ?? ''] ?? 'application/octet-stream';
const fromDisk = (path: string): Buffer | null => {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
};

/** Serves a generated project from memory at http://site.test. `transform` may change each HTML page, to plant a fault. */
export async function serveProject(page: Page, files: ProjectFile[], transform: (html: string) => string = (html) => html): Promise<void> {
  const table = new Map(files.map((file) => [file.path.replace(/^public\//, ''), file.data]));
  await page.route('http://site.test/**', (route) => {
    const asked = new URL(route.request().url()).pathname.replace(/^\//, '');
    // A path that ends in "/" is a page (Task 1.15): "/privacy/" is served as "privacy/index.html".
    const path = asked === '' || asked.endsWith('/') ? `${asked}index.html` : asked;
    const data = table.get(path) ?? fromDisk(join('public', path));
    if (data === undefined || data === null) return route.fulfill({ status: 404, body: 'Not found' });
    const body = typeof data === 'string' ? (path.endsWith('.html') ? transform(data) : data) : Buffer.from(data);
    return route.fulfill({ status: 200, contentType: typeOf(path), body });
  });
}

/** Serves one layout at http://site.test/<layout>/<theme>/<size>.html, at /<layout>/<theme>/<size>-sheet.html as the builder draws it, a sheet at /__sheet/<theme>/<type>, and the example photographs of the sheets at /__photo/<n>.jpg. */
export async function serveGallery(page: Page, transform: (html: string) => string = (html) => html): Promise<void> {
  await page.route('http://site.test/**', (route) => {
    const parts = new URL(route.request().url()).pathname.split('/').filter(Boolean);
    if (parts[0] === '__sheet' && parts[1] && parts[2]) {
      return route.fulfill({ contentType: MIME.html!, body: transform(sheetDocument(parts[1], parts[2])) });
    }
    // The example photographs of the sheets, under artifacts/ and never committed (issue #265).
    if (parts[0] === '__photo' && parts.length === 2 && /^\d+\.jpg$/.test(parts[1]!)) {
      const photo = fromDisk(join('artifacts', 'sheets-photos', parts[1]!));
      return photo ? route.fulfill({ status: 200, contentType: MIME.jpg!, body: photo }) : route.fulfill({ status: 404, body: 'Not found' });
    }
    const disk = fromDisk(join('public', ...parts));
    if (disk) return route.fulfill({ status: 200, contentType: typeOf(parts.at(-1) ?? ''), body: disk });
    if (parts.length === 3 && parts[0] && parts[1] && parts[2] && LAYOUTS.has(parts[0]) && THEMES.some((one) => one.id === parts[1])) {
      const size = parts[2].replace(/\.html$/, '');
      // The sheet's look of a page (issue #314): "<size>-sheet.html" is the layout as the builder draws it, with the marks of what is empty.
      const sheet = /-sheet$/.test(size);
      return route.fulfill({ contentType: MIME.html!, body: transform(layoutDocument(parts[0], parts[1], size.replace(/-sheet$/, '') as never, sheet ? 'sheet' : 'alone')) });
    }
    return route.fulfill({ status: 404, body: 'Not found' });
  });
}
