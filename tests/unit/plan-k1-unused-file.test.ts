import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput, TEST_WEBP } from '../fixtures/input';
import { edited, readPlan, section, table, type Plan } from './plan-read';

/**
 * Issue #160. K.1's row for `UNUSED_FILE` read: "A file under `public/` that nothing refers to, other than `_headers`,
 * `robots.txt`, `sitemap.xml`, `favicon.svg` and the pages themselves, which the next two rows cover". Two faults:
 *
 * 1. The generator (G.2) ships a licence beside each font, `public/fonts/<id>/LICENSE`, as vision.md asks ("fonts with
 *    their licences"), and no page, stylesheet or script names it. So a structure check written as the row said
 *    reported two `UNUSED_FILE` errors on every generated site, and Task 1.12's test "reports nothing structural on an
 *    untouched generated site" could pass only by leaving the row or by taking the licence out of the download.
 * 2. "which the next two rows cover": the next two rows are `HTML_TAG_NOT_CLOSED` and `DUPLICATE_ID`, which cover no page.
 *
 * The issue was read, not run. Here the generator is run, and a site it makes is read against the row.
 *
 * What the row says now: the licence beside a font under `public/fonts/` is kept, like the four files of the host, and
 * a file is used when a page, a stylesheet or a script of the site names it. The row always read every file under
 * `public/`. The plan's own stand-in for the structure check read four extensions in two folders, as the kit's script
 * does, so a stray file of any other name under `public/` was never reported. It now reads the row.
 *
 * A section of the plan is found by its heading, never by line number. The stand-in is the file the plan's own test
 * writes as `src/site/check/structure.ts`, run here as the file it stands in for. What follows the readings proves the
 * reading of the row can fail: the row as it was on `main` (097ac96) is put into a scratch copy of the plan. The
 * stand-in's readings hold each other up: one that reported nothing would leave the stray files unreported, and one
 * that reported everything would report the two licences. Neither the plan nor a file is touched.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const CODE = 'UNUSED_FILE';
const K1_ROWS = /^\| Code \| Kind \| What it looks for \| The kit's check sees it too \|/;
/** The row as the issue read it on `main` (097ac96). */
const AS_ON_MAIN =
  '| `UNUSED_FILE` | error | A file under `public/` that nothing refers to, other than `_headers`, `robots.txt`, `sitemap.xml`, `favicon.svg` and the pages themselves, which the next two rows cover | yes |';
/** The files of the host that no page names, and the download needs. */
const KEPT = ['_headers', 'robots.txt', 'sitemap.xml', 'favicon.svg'];
/** The row after #160 and before #137: a file was named by a relative address alone, as far as the row said. */
const AS_BEFORE_137 =
  '| `UNUSED_FILE` | error | A file under `public/` that no page, stylesheet or script of the download names, other than `_headers`, `robots.txt`, `sitemap.xml`, `favicon.svg`, the `LICENSE` beside a font (`public/fonts/<id>/LICENSE`, which every download ships) and the pages themselves | yes |';
/** A licence beside a font: the file the generator writes beside each of the theme's fonts (G.2). */
const LICENCE = /^public\/fonts\/[^/]+\/LICENSE$/;

/** The rows of K.1's table of a plan for the code, each as its cells. It stops when there is not exactly one. */
function rowOf(plan: Plan): string[] {
  const mine = table(section(plan, /^### K\.1 /), K1_ROWS).filter((row) => row[0] === `\`${CODE}\``);
  if (mine.length !== 1) throw new Error(`K.1 of this plan has ${mine.length} rows for ${CODE}, and it has one.`);
  return mine[0]!;
}

const show = (value: string | undefined): string => (value === undefined ? 'nothing' : `"${value}"`);

/** What is wrong with the row, as the issue says it. Nothing wrong gives an empty list. */
function rowProblems(row: string[]): string[] {
  const [, kind, what, kit] = row;
  const said = what ?? '';
  const wrong: string[] = [];
  if (kind !== 'error') wrong.push(`The row makes it ${show(kind)}, and it is an error: the generator wrote something wrong.`);
  if (kit !== 'yes') wrong.push(`The row says of the kit's check ${show(kit)}, and the kit's check reports a file that is never used.`);
  if (!said.startsWith('A file under `public/`')) wrong.push(`The row does not read every file under \`public/\`: ${show(what)}`);
  for (const kept of KEPT) if (!said.includes(`\`${kept}\``)) wrong.push(`The row no longer keeps \`${kept}\`, which no page names and the download needs.`);
  if (!said.includes('the pages themselves')) wrong.push('The row no longer keeps the pages.');
  if (!said.includes('the `LICENSE` beside a font (`public/fonts/<id>/LICENSE`')) {
    wrong.push('The row does not keep the licence beside a font, so it reports `public/fonts/<id>/LICENSE`, which the generator ships and nothing names.');
  }
  if (/next two rows/.test(said)) wrong.push('The row says the next two rows cover the pages, and they are `HTML_TAG_NOT_CLOSED` and `DUPLICATE_ID`, which cover no page.');
  if (!said.includes('no page, stylesheet or script')) wrong.push('The row does not say what refers to a file: a page, a stylesheet or a script.');
  if (!said.includes("an absolute address on the site's own domain") || !said.includes('`public/og.jpg`')) {
    wrong.push(
      "The row does not say that an absolute address on the site's own domain names a file, so the check reports `public/og.jpg`, which from Task 1.15 the home page names only that way, by its `og:image`.",
    );
  }
  return wrong;
}

// ---------- The plan's stand-in for the structure check, run as the file it stands in for ----------

type Issue = { code: string; detail: string };

/** `tests/unit/plan-tasks-1-11-stand-ins/structure.ts.txt` as JavaScript. Its one import at run time is Node's. */
function standIn(): (files: ProjectFile[]) => { errors: Issue[] } {
  const source = readFileSync(join(ROOT, 'tests', 'unit', 'plan-tasks-1-11-stand-ins', 'structure.ts.txt'), 'utf8').replaceAll('\r\n', '\n');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', js)(module.exports, (id: string) => {
    if (id !== 'node:crypto') throw new Error(`The stand-in asks for "${id}", and this run has nothing to give it.`);
    return { createHash };
  });
  const check = module.exports['checkStructure'];
  if (typeof check !== 'function') throw new Error('The stand-in exports no checkStructure.');
  return check as (files: ProjectFile[]) => { errors: Issue[] };
}
const check = standIn();

const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data));
/** What the stand-in reports for the code on a site: one line of detail a report. */
const reported = (files: ProjectFile[]): string[] => check(files).errors.filter((one) => one.code === CODE).map((one) => one.detail);

describe('K.1: the row for UNUSED_FILE', () => {
  it('keeps the licence beside a font, reads every file under public/, and no longer says the next two rows cover the pages', () => {
    expect(rowProblems(rowOf(PLAN))).toEqual([]);
  });

  it('the reading reports the row as it was on main, put into a scratch copy of the plan', () => {
    expect(rowProblems(rowOf(edited(PLAN, [{ from: /^\| `UNUSED_FILE` \|/, to: AS_ON_MAIN }])))).toEqual([
      'The row does not keep the licence beside a font, so it reports `public/fonts/<id>/LICENSE`, which the generator ships and nothing names.',
      'The row says the next two rows cover the pages, and they are `HTML_TAG_NOT_CLOSED` and `DUPLICATE_ID`, which cover no page.',
      'The row does not say what refers to a file: a page, a stylesheet or a script.',
      "The row does not say that an absolute address on the site's own domain names a file, so the check reports `public/og.jpg`, which from Task 1.15 the home page names only that way, by its `og:image`.",
    ]);
  });

  it('and reports the row as it was just before #137, which said nothing of an absolute address on the site\'s own domain', () => {
    const own = "an absolute address on the site's own domain";
    const before = edited(PLAN, [{ from: /^\| `UNUSED_FILE` \|/, to: AS_BEFORE_137 }]);
    expect(rowOf(before)[2]).not.toContain(own);
    expect(rowProblems(rowOf(before))).toEqual([
      "The row does not say that an absolute address on the site's own domain names a file, so the check reports `public/og.jpg`, which from Task 1.15 the home page names only that way, by its `og:image`.",
    ]);
  });
});

describe('the row and the plan’s stand-in for the structure check, on a site the generator makes', () => {
  it('ships a licence beside each font, and no page, stylesheet or script names it: the issue’s reading', async () => {
    const files = await generateProject(projectInput());
    const licences = files.filter((file) => LICENCE.test(file.path)).map((file) => file.path).sort();
    const fonts = files.filter((file) => /^public\/fonts\/[^/]+\/[^/]+\.woff2$/.test(file.path)).map((file) => file.path.replace(/[^/]+$/, 'LICENSE'));
    expect(licences.length).toBeGreaterThan(0);
    expect(licences).toEqual([...new Set(fonts)].sort());
    const namers = files.filter((file) => /^public\/.*\.(html|css|js)$/.test(file.path) && text(file.data).includes('LICENSE')).map((file) => file.path);
    expect(namers).toEqual([]);
  });

  it('reports no UNUSED_FILE on an untouched site', async () => {
    expect(reported(await generateProject(projectInput()))).toEqual([]);
  });

  it('reports a stray file of any name under public/, as the row always meant to', async () => {
    for (const stray of ['public/images/stray.txt', 'public/notes/readme.md', 'public/extra/thing.json', 'public/pricing.js']) {
      const files = [...(await generateProject(projectInput())), { path: stray, data: 'x' }];
      expect(reported(files), stray).toHaveLength(1);
      expect(reported(files)[0], stray).toContain(stray.slice('public/'.length));
    }
  });

  it('reports a file named LICENSE that has no font beside it', async () => {
    for (const stray of ['public/LICENSE', 'public/fonts/stray/LICENSE']) {
      const files = [...(await generateProject(projectInput())), { path: stray, data: 'x' }];
      expect(reported(files), stray).toHaveLength(1);
      expect(reported(files)[0], stray).toContain(stray.slice('public/'.length));
    }
  });

  it('reports no UNUSED_FILE on a site with its preview picture, which the home page names by an absolute address of the site\'s own domain alone (#137)', async () => {
    const files = await generateProject({ ...projectInput(), ogImage: TEST_WEBP });
    expect(files.some((file) => file.path === 'public/og.jpg')).toBe(true);
    const home = files.find((file) => file.path === 'public/index.html')!;
    expect(text(home.data)).toContain('<link rel="canonical" href="https://northside.example/');
    expect(text(home.data)).toContain('<meta property="og:image" content="https://northside.example/og.jpg"');
    // No stylesheet or script names the picture by a relative address, and no page but the pages of the download:
    // the absolute address alone names it. Since Task 1.15 every legal page names it too (N.2), not the home page alone.
    const pages = files.filter((one) => /^public\/.*\.html$/.test(one.path)).map((one) => one.path);
    expect(pages.length).toBeGreaterThan(1);
    const namers = files.filter((file) => /^public\/.*\.(html|css|js)$/.test(file.path) && text(file.data).includes('og.jpg'));
    expect(namers.map((file) => file.path)).toEqual(pages);
    expect(reported(files)).toEqual([]);
  });

  it('and an absolute address of another host names no file: with only another site addressing the picture, it is reported', async () => {
    // The address is put on every page of the download, since every page names the picture (Task 1.15).
    const files = (await generateProject({ ...projectInput(), ogImage: TEST_WEBP })).map((file) =>
      file.path.endsWith('.html') ? { ...file, data: text(file.data).replaceAll('https://northside.example/og.jpg', 'https://elsewhere.example/og.jpg') } : file,
    );
    expect(reported(files)).toHaveLength(1);
    expect(reported(files)[0]).toContain('og.jpg');
  });
});
