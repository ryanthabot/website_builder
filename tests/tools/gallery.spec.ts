import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Design = typeof import('../../src/site/spec/design');
type Sweep = typeof import('../sweep/sweep');

// The gallery gets the library through Vite, as every test in Playwright does (K.3).
const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');
const { layoutDocument, sheetDocument } = await library<Sweep>('/tests/sweep/sweep.ts');

const OUT = 'gallery-out';
const SIZES = ['default', 'long', 'min', 'many'] as const;
/** The section types that have a layout, in the order of the design format: a sheet is written for each. */
const TYPES_WITH_LAYOUTS = SECTION_TYPES.filter((type) => [...LAYOUTS.keys()].some((key) => key.startsWith(`${type}-`)));

/** Every file under a folder, as "header-1/sunlit/default.html". */
function filesUnder(folder: string, prefix = ''): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );
}
const link = (file: string, text: string): string => `<li><a href="${file}">${text}</a></li>`;

// Task 1.13. The gallery: one page per layout, theme and wording, one sheet per theme and section type, and an index
// a person can open. The pages are the pages the sweep reads (K.3), so what a person sees is what the sweep measured.
test('gallery: every layout page and every sheet page, and an index that links to them', async () => {
  const layouts: string[] = [];
  const sheets: string[] = [];
  // What an earlier run left is taken away first, so that the folder holds this library and nothing else.
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  // A page asks for the fonts of its theme at /fonts/<id>/<file>. They are put here, so that a server on this folder answers.
  cpSync(join('public', 'fonts'), join(OUT, 'fonts'), { recursive: true });
  // A sheet's page names the example photographs of the sheets at __photo/<n>.jpg, beside its own folder (issue #265). They are under artifacts/, and never committed.
  if (existsSync('artifacts/sheets-photos')) cpSync('artifacts/sheets-photos', join(OUT, '__photo'), { recursive: true });

  for (const key of LAYOUTS.keys()) {
    for (const theme of THEMES) {
      mkdirSync(join(OUT, key, theme.id), { recursive: true });
      for (const size of SIZES) {
        const file = `${key}/${theme.id}/${size}.html`;
        writeFileSync(join(OUT, file), layoutDocument(key, theme.id, size));
        layouts.push(file);
      }
    }
  }
  // A section type that has no layout yet has no sheet (K.3).
  for (const theme of THEMES) {
    mkdirSync(join(OUT, '__sheet', theme.id), { recursive: true });
    for (const type of TYPES_WITH_LAYOUTS) {
      const file = `__sheet/${theme.id}/${type}.html`;
      writeFileSync(join(OUT, file), sheetDocument(theme.id, type));
      sheets.push(file);
    }
  }

  expect(layouts).toHaveLength(LAYOUTS.size * THEMES.length * SIZES.length);
  expect(sheets).toHaveLength(THEMES.length * TYPES_WITH_LAYOUTS.length);
  // Every page was written whole: none is empty.
  for (const file of [...layouts, ...sheets]) expect(readFileSync(join(OUT, file), 'utf8').length, file).toBeGreaterThan(500);

  const ofTheme = (key: string): string =>
    THEMES.map((theme) => `<li>${theme.name}<ul>${SIZES.map((size) => link(`${key}/${theme.id}/${size}.html`, size)).join('')}</ul></li>`).join('');
  writeFileSync(
    join(OUT, 'index.html'),
    [
      '<!doctype html>',
      '<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
      `<title>Gallery: ${LAYOUTS.size} layouts on ${THEMES.length} themes</title></head>`,
      '<body>',
      '<h1>Gallery</h1>',
      `<p>${LAYOUTS.size} layouts, each on ${THEMES.length} themes and with ${SIZES.length} wordings (${SIZES.join(', ')}).</p>`,
      '<p>These are the pages the layout sweep measures. A page asks for the fonts of its theme, which are in this folder under <code>fonts/</code>: a browser opened on the folder directly does not load them. Serve the folder and open the address it gives.</p>',
      `<h2>Sheets</h2><p>One page per theme and section type, with every layout of the type in a column, each in a frame as tall as the layout, at the width of the window. Each layout stands on the example page, with a photograph in every photo slot where the folder holds one.</p><ul>${sheets.map((file) => link(file, file.replace('__sheet/', '').replace('.html', ''))).join('')}</ul>`,
      `<h2>Layouts</h2><ul>${[...LAYOUTS.keys()].map((key) => `<li>${key}: ${LAYOUTS.get(key)!.meta.name}<ul>${ofTheme(key)}</ul></li>`).join('')}</ul>`,
      '</body></html>',
    ].join('\n'),
  );

  // What the folder holds in the end: the index, every layout page, every sheet and the fonts of the themes, and each link of the index leads to a file.
  const written = filesUnder(OUT);
  expect(written).toContain('index.html');
  expect(written.filter((file) => file.startsWith('fonts/')).length).toBeGreaterThan(0);
  for (const file of [...layouts, ...sheets]) expect(written, file).toContain(file);
  const index = readFileSync(join(OUT, 'index.html'), 'utf8');
  const targets = [...index.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
  expect(targets).toHaveLength(layouts.length + sheets.length);
  expect(targets.every((target) => written.includes(target))).toBe(true);
  console.log(`Gallery: ${layouts.length} layout pages (${LAYOUTS.size} layouts on ${THEMES.length} themes, ${SIZES.length} wordings) and ${sheets.length} sheets in ${OUT}, and an index.`);
});
