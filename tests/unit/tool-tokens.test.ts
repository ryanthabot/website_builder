import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast } from '../../src/site/tokens/colour';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { getTheme } from '../../src/site/themes';

/**
 * The tool's own tokens (issue #234): defined once, in `src/builder/tool/tokens.css`; every rule of the tool uses one
 * of them and writes no colour of its own; and nothing under the builder takes a role of the site, a class of the
 * site's parts, or a font of a theme for a control. The site it edits stands in its frame, and the review page keeps
 * the kit's look: neither is the tool.
 */

const ROOT = process.cwd();
const TOOL = join(ROOT, 'src', 'builder', 'tool');
const tokensCss = readFileSync(join(TOOL, 'tokens.css'), 'utf8');
const toolCss = readFileSync(join(TOOL, 'tool.css'), 'utf8');

/** Every file of the builder, by path from the root of the project. */
function sources(folder: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (at: string): void => {
    for (const entry of readdirSync(join(ROOT, at), { withFileTypes: true })) {
      const path = `${at}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (/\.(tsx?|css)$/.test(entry.name)) out[path] = readFileSync(join(ROOT, path), 'utf8');
    }
  };
  walk(folder);
  return out;
}

const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const used = (text: string): string[] => [...text.matchAll(/var\((--[a-z0-9-]+)/g)].map((one) => one[1]!);
/** A colour written raw: a hex, or one of the colour functions. */
const RAW = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\boklch\(|\bcolor\(/i;

/** The tokens of the tool, by name, as the value they are given. */
const tokens = Object.fromEntries([...withoutComments(tokensCss).matchAll(/(--b-[a-z0-9-]+):\s*([^;]+);/g)].map((one) => [one[1]!, one[2]!.trim()]));
const TOKENS = Object.keys(tokens);

/**
 * What is wrong with a stylesheet of the tool, when nothing is wrong an empty list: a variable that is not one of its
 * tokens, or a colour written raw. The tokens themselves are where the colours are written.
 */
function stylesheetFaults(css: string): string[] {
  const text = withoutComments(css);
  return [...new Set(used(text).filter((one) => !TOKENS.includes(one)).map((one) => `var(${one}) is not a token of the tool`)), ...(RAW.test(text) ? ['a colour is written raw'] : [])];
}

/**
 * What is wrong with what a component of the builder draws, when nothing is wrong an empty list: a role of the site
 * taken for a colour or a size, or a class of the site's parts on a control. The one stylesheet in the builder that is
 * not the tool's is left out by name: the shell of the pages that keep the kit's look (`SHELL_CSS`, for the review page).
 */
function sourceFaults(path: string, source: string): string[] {
  const text = path === 'src/builder/app.tsx' ? source.replace(/const SHELL_CSS = `[\s\S]*?`;/, '') : source;
  const wrong: string[] = used(text).filter((one) => !one.startsWith('--b-')).map((one) => `var(${one}) is a role of the site`);
  for (const part of ['ui-btn', 'ui-field']) if (text.includes(`"${part}`) || text.includes(`${part} `) || text.includes(` ${part}`)) wrong.push(`a control takes the class "${part}" of the site`);
  return [...new Set(wrong)];
}

describe('the tokens of the tool', () => {
  it('are defined once, in tokens.css, and each colour of the tool is one of them', () => {
    expect(TOKENS.length).toBeGreaterThan(10);
    for (const name of ['--b-surface', '--b-ink', '--b-line', '--b-accent']) expect(TOKENS, name).toContain(name);
    // The stylesheet of the tool names only tokens, and writes no colour: the known-bad is the same line with a role of the site.
    expect(stylesheetFaults(toolCss)).toEqual([]);
    expect(stylesheetFaults('.b-x{color:var(--action)}')).toEqual(['var(--action) is not a token of the tool']);
    expect(stylesheetFaults('.b-x{color:#ffffff}')).toEqual(['a colour is written raw']);
    // And no other file of the tool writes one.
    const others = readdirSync(TOOL).filter((one) => one.endsWith('.css') && one !== 'tokens.css');
    expect(others).toEqual(['tool.css']);
  });

  it('are used by nothing under the builder that is not the tool: a control never takes a role of the site, or a class of its parts', () => {
    const files = sources('src/builder');
    expect(Object.keys(files).length).toBeGreaterThan(20);
    for (const [path, source] of Object.entries(files)) expect(sourceFaults(path, source), path).toEqual([]);
    // Known-bad: a control on the site's action colour, and one in the class of the site's button.
    expect(sourceFaults('src/builder/x.tsx', 'const css = `.b-x{color:var(--action)}`;')).toEqual(['var(--action) is a role of the site']);
    expect(sourceFaults('src/builder/x.tsx', '<button class="ui-btn ui-btn-primary">Go</button>')).toEqual(['a control takes the class "ui-btn" of the site']);
  });

  it('give every text 4.5:1 and every edge of a control 3:1, on what it stands on', () => {
    const pairs: [string, string, number][] = [
      ['--b-ink', '--b-surface', 4.5],
      ['--b-ink-2', '--b-surface', 4.5],
      ['--b-ink', '--b-wash', 4.5],
      ['--b-ink-2', '--b-wash', 4.5],
      ['--b-ink-2', '--b-canvas', 4.5],
      ['--b-on-accent', '--b-accent', 4.5],
      ['--b-on-accent', '--b-accent-hover', 4.5],
      // The chosen segment of the preview width.
      ['--b-surface', '--b-ink', 4.5],
      ['--b-error', '--b-surface', 4.5],
      ['--b-link', '--b-surface', 4.5],
      ['--b-link', '--b-wash', 4.5],
      ['--b-edge', '--b-surface', 3],
      ['--b-edge', '--b-wash', 3],
      ['--b-focus', '--b-surface', 3],
    ];
    for (const [text, on, least] of pairs) {
      expect(contrast(tokens[text]!, tokens[on]!), `${text} on ${on}`).toBeGreaterThanOrEqual(least);
    }
  });

  it("is the tool's own: none of its colours is a role of the kit's own colour set, the site the builder starts from", () => {
    const { roles } = resolveColourSet({ preset: 'teal-sun' }, getTheme('sunlit')!.base);
    const site = Object.values(roles).map((one) => one.toLowerCase());
    for (const name of ['--b-ink', '--b-ink-2', '--b-edge', '--b-accent', '--b-accent-hover', '--b-error', '--b-link']) expect(site, name).not.toContain(tokens[name]!.toLowerCase());
  });
});
