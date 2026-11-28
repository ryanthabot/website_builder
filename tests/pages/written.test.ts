import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { SITE } from '../../content/site';
import { ROUTE_SCRIPT } from '../../scripts/home-plugin';
import { activeTools, content, forget, headersOf, notFoundPage } from '../../src/pages/build';

/**
 * Two of the files `npm run pages` writes stay in the tree, tracked, so that a fresh checkout holds them and `npm run
 * test` needs no build before it: public/404.html and public/_headers (issue #242, the project manager's decision).
 * The tree must hold what the build writes today. These readings are red when a change of the content, of a tool or of
 * the inline line was not followed by `npm run pages`, and they say so.
 */

const ROOT = process.cwd();
/** A file of the tree, with LF line endings. */
const tracked = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const RUN_PAGES = 'is not what `npm run pages` writes today. Run `npm run pages`, and commit what it wrote.';

describe('the two tracked files the pages build writes', () => {
  const { nav, legalLinks } = content();

  it('takes away what an earlier build wrote under public/ and this one does not, and never a tracked file', () => {
    // A post made a draft again, or deleted: its page must not stay in the tree to be served (the first review of PR #248 found two).
    const stale = 'public/zz-a-page-no-build-writes.test-only';
    const headers = tracked('public/_headers');
    writeFileSync(stale, 'stale');
    try {
      expect(() => forget([stale, 'public/_headers', 'public/404.html', join(tmpdir(), 'wc-never-touched', 'x')])).not.toThrow();
    } finally {
      rmSync(stale, { force: true });
    }
    expect(existsSync(stale)).toBe(false);
    expect(tracked('public/_headers')).toBe(headers);
  });

  it('public/_headers is what the build writes', () => {
    expect(tracked('public/_headers'), `public/_headers ${RUN_PAGES}`).toBe(headersOf(SITE));
  });

  it('public/404.html is what the build writes', () => {
    expect(tracked('public/404.html'), `public/404.html ${RUN_PAGES}`).toBe(notFoundPage(SITE, nav, legalLinks));
  });

  it('would be red: a tool switched on, or another inline line, writes another _headers than the tracked one', () => {
    const withTool = { ...SITE, tools: [{ id: 'plausible', account: 'example.com' }] };
    expect(activeTools(withTool).map((tool) => tool.scriptOrigin)).toEqual(['https://plausible.io']);
    const written = headersOf(withTool);
    expect(written).toContain(' https://plausible.io;');
    expect(written).not.toBe(tracked('public/_headers'));
    // The hash in the tracked file is the hash of the line the plugin writes, and of no other line.
    const hashOf = (line: string): string => `'sha256-${createHash('sha256').update(line).digest('base64')}'`;
    expect(tracked('public/_headers')).toContain(hashOf(ROUTE_SCRIPT));
    expect(tracked('public/_headers')).not.toContain(hashOf(`${ROUTE_SCRIPT};`));
  });
});

describe('the not-found page', () => {
  const { nav, legalLinks } = content();
  const page = notFoundPage(SITE, nav, legalLinks);

  it('has its heading and the way home, written from the root because the Worker answers it at any address', () => {
    expect(page).toContain('<h1 id="pg-title">Page not found</h1>');
    expect(page).toContain('<a class="ui-btn ui-btn-primary" href="/">Go to the home page</a>');
    // No link and no file of its own is relative, and it has no canonical address.
    expect(page).not.toMatch(/(?:href|src)="(?!\/|https?:|mailto:|#)/);
    expect(page).not.toContain('rel="canonical"');
    expect(page).toContain('<link rel="stylesheet" href="/pages.css" />');
  });

  it('always asks not to be listed, whatever launchReady says, and keeps the header and the footer', () => {
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(notFoundPage({ ...SITE, launchReady: true }, nav, legalLinks)).toContain('<meta name="robots" content="noindex" />');
    expect(page).toContain('class="pg-header"');
    expect(page).toContain('<footer class="pg-footer">');
  });
});
