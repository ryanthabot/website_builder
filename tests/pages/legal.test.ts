import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';
import { cookieTable, cookieTableHtml } from '../../src/pages/cookies';
import { LEGAL_POINTS } from '../../src/pages/legal';
import { type PageInput, renderPage } from '../../src/pages/render';
import { SERVER_COOKIES } from '../../src/shared/cookies';
import { SITE } from '../../../content/site';

const PAGES = ['privacy', 'terms', 'service-agreement', 'cookies', 'accessibility'];
const legal = (name: string) => readFileSync(`content/legal/${name}.md`, 'utf8');
const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };
const blanks = (folder: string) => spawnSync(process.execPath, ['scripts/check-blanks.mjs', folder], { encoding: 'utf8' });

describe("the owner's legal pages", () => {
  it('has the five pages, each with a title, a description and the day it was last changed', () => {
    for (const name of PAGES) {
      const text = legal(name);
      expect(text, name).toMatch(/^title: .{10,70}$/m);
      expect(text, name).toMatch(/^updated: \d{4}-\d{2}-\d{2}$/m);
      expect(text, name).toMatch(/^description: .{70,160}$/m);
    }
  });

  it('names every point of its checklist, and only those', () => {
    expect(Object.keys(LEGAL_POINTS).sort()).toEqual(PAGES);
    for (const name of PAGES) {
      const covered = /<!-- covers: ([\s\S]*?) -->/.exec(legal(name))?.[1].split(',').map((point) => point.trim()) ?? [];
      expect(covered, name).toEqual(LEGAL_POINTS[name as keyof typeof LEGAL_POINTS]);
    }
  });

  it('uses only details that content/site.ts has', () => {
    for (const name of PAGES) {
      for (const [, token] of legal(name).matchAll(/\{\{(\w+)\}\}/g)) expect(Object.keys(SITE), `${name}: ${token}`).toContain(token!);
    }
  });

  it('the blank check lists every blank, and fails while one remains', () => {
    expect(blanks('tests/fixtures/legal/clean').status).toBe(0);
    const dirty = blanks('tests/fixtures/legal/with-blanks');
    expect(dirty.status).toBe(1);
    expect(dirty.stdout).toContain('2 blanks');
  });

  it('writes the cookie table from the two lists, so it cannot drift', () => {
    const names = (tools: PageInput['tools']) => cookieTableHtml(cookieTable({ tools })).match(/<code>([^<]+)<\/code>/g)!.map((cell) => cell.slice(6, -7));
    expect(names([])).toEqual(['wc_session']);
    expect(names([cloudflare])).toEqual(['consent', 'wc_session']);
    expect(SERVER_COOKIES.map((cookie) => cookie.name)).toEqual(['wc_session']);
  });

  it('puts the cookie banner on a page only when a tool is on, and keeps it open on the Cookie policy page', () => {
    const page = (path: string, tools: PageInput['tools']) =>
      renderPage({ site: SITE, path, title: 'Privacy policy', description: 'How this website handles what you type into it, who carries it, and how to ask for it to be removed.', body: '<p>Text.</p>', tools });
    expect(page('privacy/', [])).not.toContain('data-consent');
    expect(page('privacy/', [cloudflare])).toContain(' data-consent role="region"');
    expect(page('privacy/', [cloudflare])).toMatch(/tabindex="-1" hidden>/);
    expect(page('cookies/', [cloudflare])).toContain('data-consent-always');
  });
});
