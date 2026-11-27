import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { block, blocks, edited, readPlan, section, type Edit } from './plan-read';
import { RENDER_DOCUMENT } from './plan-reference-render-document';

/**
 * What Tasks 1.6, 1.8 and 1.15 put under `src/site/`, as the plan gives each, for a test to write into a folder
 * before the tasks are built. Issue #116: two tests of `main` read a real file under `src/site/` from the day it
 * exists, and each read it as the plan says its task makes it only when something put the file there.
 *
 * - **The library of Task 1.6**: the icons, the fonts and the Sunlit theme, each file the text of its block of the
 *   plan. Each of their three modules is built with `import.meta.glob`. Two things in that folder are made by
 *   scripts out of packages, so the plan gives no text for them: the drawings of the icons and the licence beside
 *   them. One drawing and a short notice stand in.
 * - **The file of Task 1.8**, `src/site/generator/render.tsx`. The plan gives its first part as the block of F.1 and
 *   the `PageSpec` of F.4. For `renderDocument` it gives a skeleton, which a builder finishes. So the file here is
 *   the reference of plan-reference-render-document.ts, which is that skeleton, with what F.4 says the real one uses
 *   and the reference leaves out: `iconSymbols` from `../icons` (F.4 says so), the files of the theme's two fonts,
 *   which the head loads first, and the roles of the colour set, which go on `<html>`. As Task 1.15 leaves it, the
 *   file also imports `appendLegalLinks` from `./legal/pages`, as F.1 says it does from then on.
 * - **The legal pages of Task 1.15**: the three files of N.1 and N.2 and the four texts of N.3.
 *
 * Nothing here is a file of the project. It is written into a scratch folder, and read there by a loader that stands
 * for Vite's. A section of the plan is found by its heading and a block by the line above it, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readPlan();

/** A file of a folder, written from its text. Its path. */
export function put(folder: string, path: string, text: string): string {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
  return join(folder, path);
}

/** The text of a block of the plan as a file: its lines, one after the other, ended by a newline. */
const text = (one: { body: string[] }): string => `${one.body.join('\n')}\n`;

/** Lines as the text one edit writes in the place of another: `edited` takes one string. */
const lines = (...many: string[]): string => many.join('\n');

/**
 * The block of the plan under `heading` whose line above names the file at `path` in backticks, as the text of that
 * file. It stops when there is not exactly one, so a file is never read out of another block.
 */
export function asThePlanGives(heading: RegExp, path: string): string {
  const found = blocks(section(PLAN, heading)).filter((one) => one.before.includes(`\`${path}\``));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} blocks under ${heading} for ${path}, and this reads one.`);
  return text(found[0]!);
}

// ---------- The library of Task 1.6 ----------

const TASK_1_6 = /^### Task 1\.6: /;
const D_2 = /^### D\.2 /;

/** The files of Task 1.6 that are the text of a block of the plan, each with the heading its block is under. */
const LIBRARY: [heading: RegExp, path: string][] = [
  [TASK_1_6, 'src/site/fonts/sources/fraunces.json'],
  [TASK_1_6, 'src/site/fonts/sources/inter.json'],
  [TASK_1_6, 'src/site/icons/index.ts'],
  [D_2, 'src/site/themes/tokens.ts'],
  [D_2, 'src/site/themes/types.ts'],
  [D_2, 'src/site/themes/index.ts'],
  [D_2, 'src/site/themes/sunlit.ts'],
  [D_2, 'src/site/themes/styles/sunlit.css'],
  [D_2, 'src/site/fonts/index.ts'],
];

/**
 * A drawing of one icon, as scripts/build-icons.mjs writes one: only the inside of its <svg>. The script copies the
 * drawings out of a package, so the plan gives none. This one is made up, and is never drawn.
 */
const DRAWING = '<circle cx="12" cy="12" r="10" />\n';

/** The notice of the licence of the icons, which Task 1.6 copies out of the same package. A stand-in. */
const LICENCE = 'The licence of the icons, which Task 1.6 copies beside their drawings.\n';

/** What the library reads and the repository already has, the spec of Task 1.4 and the tokens of Task 1.5: a scratch folder takes them from the repository. */
const ON_DISK = ['src/site/spec', 'src/site/tokens'] as const;

/** The library of Task 1.6 as the plan gives it, and the two stand-ins: each file and its text. */
export function libraryFiles(): [path: string, text: string][] {
  return [
    ...LIBRARY.map(([heading, path]): [string, string] => [path, asThePlanGives(heading, path)]),
    ['src/site/icons/LICENSE', LICENCE],
    ['src/site/icons/symbols/phone.svg', DRAWING],
  ];
}

/** Writes the library of Task 1.6 into `folder`: the icons, the fonts and the Sunlit theme as the plan gives them, and beside them the spec and the tokens the library reads. */
export function writeLibrary(folder: string): void {
  for (const path of ON_DISK) cpSync(join(ROOT, path), join(folder, path), { recursive: true });
  for (const [path, text] of libraryFiles()) put(folder, path, text);
}

// ---------- The legal pages of Task 1.15 ----------

const N_1 = /^### N\.1 /;
const N_2 = /^### N\.2 /;
const N_3 = /^### N\.3 /;

/** Where Task 1.15 puts its files. */
const LEGAL = 'src/site/generator/legal';

/** The four texts of N.3, each as its line above names it. */
const TEXTS = ['privacy', 'terms', 'cookies', 'accessibility'];

/** The legal pages of Task 1.15 as the plan gives them: the three files of N.1 and N.2, and the four texts of N.3, each file and its text. */
export function legalPageFiles(): [path: string, text: string][] {
  return [
    [`${LEGAL}/index.ts`, asThePlanGives(N_1, `${LEGAL}/index.ts`)],
    [`${LEGAL}/fields.ts`, asThePlanGives(N_1, `${LEGAL}/fields.ts`)],
    [`${LEGAL}/pages.ts`, asThePlanGives(N_2, `${LEGAL}/pages.ts`)],
    ...TEXTS.map((name): [string, string] => [`${LEGAL}/${name}.html`, asThePlanGives(N_3, `${name}.html`)]),
  ];
}

/** Writes the legal pages of Task 1.15 into `folder`: the three files of N.1 and N.2, and the four texts of N.3. */
export function writeLegalPages(folder: string): void {
  for (const [path, text] of legalPageFiles()) put(folder, path, text);
}

// ---------- The file of Task 1.8, as Task 1.15 leaves it ----------

/** Whether the file is as Task 1.8 makes it, or as Task 1.15 leaves it, when it imports the legal pages. */
export type Step = '1.8' | '1.15';

/** What F.4 says `renderDocument` uses from the library, and the reference leaves out: each as the plan names the import. */
const IMPORTS = [
  "import { iconSymbols } from '../icons';",
  "import { FONTS } from '../fonts';",
  "import { getTheme } from '../themes';",
  "import { COLOUR_ROLES } from '../tokens/roles';",
  "import { resolveColourSet } from '../tokens/presets';",
];

/** What Task 1.15 adds to the imports of the file, as F.1 says it does. */
const LEGAL_LINKS = "import { appendLegalLinks } from './legal/pages';";

/** The last line of the imports of F.1, after which the file's other imports stand. */
const LAST_IMPORT = "import { BandContext } from '../parts';";

/** The import Task 1.15 adds to the file (F.1). */
const LEGAL_IMPORT: Edit = { from: LAST_IMPORT, to: (line: string) => lines(line, LEGAL_LINKS) };

/** What Task 1.15 changes in `renderBody` (F.1): the footer is given its legal links first, and is rendered from what that returns. */
const LEGAL_BODY: Edit = {
  from: 'export function renderBody(input: RenderInput): string {',
  to: lines(
    'export function renderBody(given: RenderInput): string {',
    '  const input = { ...given, content: appendLegalLinks(given.design, given.content, given.ctx.href) };',
  ),
};

/** The reference as Task 1.15 leaves the file, and nothing more: what F.1 says Task 1.15 adds to it. */
export const WITH_LEGAL_LINKS: Edit[] = [LEGAL_IMPORT, LEGAL_BODY];

/**
 * What `renderDocument` gains over the reference, as F.4 says the real one is. Each edit lands on one line of the
 * reference, and what it writes is code in the style of the reference: no template literal.
 */
const OF_F4: Edit[] = [
  {
    from: '  const name = input.content.site.businessName;',
    to: lines(
      '  const name = input.content.site.businessName;',
      '  // The theme of the design and the roles of its colour set, which F.4 writes on <html> as inline custom properties.',
      '  const theme = getTheme(input.design.theme);',
      `  if (!theme) throw new Error('"' + input.design.theme + '" is not a theme.');`,
      '  const { roles } = resolveColourSet(input.design.colours, theme.base);',
    ),
  },
  {
    from: `    '<html lang="en" data-theme="' + input.design.theme + '">',`,
    to: `    '<html lang="en" data-theme="' + input.design.theme + '" style="' + COLOUR_ROLES.map((role) => '--' + role + ':' + roles[role]).join(';') + '">',`,
  },
  {
    from: /^const tag = /,
    to: lines(
      `const tag = (attribute: string, value: string): string => '  <meta ' + attribute + ' content="' + value + '" />';`,
      '',
      "/** The files of the theme's two fonts, which the page loads first (F.4), each in the folder of its font, as G.1 ships it. A font the library does not hold is left out. */",
      'const fontFiles = (theme: { fonts: { display: string; body: string } }): string[] =>',
      '  [...new Set([theme.fonts.display, theme.fonts.body])].flatMap((id) => {',
      '    const font = FONTS[id];',
      '    return font ? [id + "/" + font.file] : [];',
      '  });',
    ),
  },
  {
    from: `    ...page.styles.map((href) => '  <link rel="stylesheet" href="' + href + '" />'),`,
    to: lines(
      `    ...fontFiles(theme).map((file) => '  <link rel="preload" href="fonts/' + file + '" as="font" type="font/woff2" crossorigin />'),`,
      `    ...page.styles.map((href) => '  <link rel="stylesheet" href="' + href + '" />'),`,
    ),
  },
  {
    from: `    '<body>',`,
    to: lines(
      `    '<body>',`,
      `    '  <!-- Lucide icons, ISC licence: ' + page.iconNotice + ' -->',`,
      `    '  <svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' + iconSymbols(page.icons) + '</svg>',`,
      `    '  <a class="ui-skip-link" href="#main">Skip to content</a>',`,
    ),
  },
];

/**
 * The file of Task 1.8, `src/site/generator/render.tsx`: the block of F.1, the `PageSpec` of F.4, and the reference's
 * `renderDocument` with what F.4 says the real one uses from the library. As Task 1.15 leaves it, it also imports the
 * legal pages and gives the footer its links first (F.1).
 */
export function renderFile(step: Step): string {
  const f1 = block(PLAN, /^### F\.1 /, /^`src\/site\/generator\/render\.tsx`:/);
  const spec = blocks(section(PLAN, /^### F\.4 /)).find((one) => one.lang === 'ts' && one.body[0] === 'export interface PageSpec {');
  if (!spec) throw new Error('plan.md gives no PageSpec under Appendix F.4.');
  const imports = step === '1.15' ? [...IMPORTS, LEGAL_LINKS] : IMPORTS;
  const head = edited(f1.body, [
    { from: LAST_IMPORT, to: (line: string) => lines(line, ...imports) },
    ...(step === '1.15' ? [LEGAL_BODY] : []),
  ]);
  const renderDocument = edited(RENDER_DOCUMENT.split('\n'), OF_F4);
  return [...head, '', ...spec.body, ...renderDocument].join('\n');
}
