import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cssCrop } from '../../src/admin/download/renditions';
import { DownloadRefused, buildDownload, downloadFileName, handoffOf, neededMasters, siteIdProblem, slugOf, toolsOf, type Place } from '../../src/admin/download/build';
import { UnsafePath, safePath, zipFolder } from '../../src/shared/zip';
import type { AdminDesign } from '../../src/admin/api';
// The fixture is imported with the photo first: a line the plan holds once already, in Task 1.11, cannot be repeated in a block (tests/unit/plan-task-order.test.ts reads it as one).
import { TEST_WEBP, projectInput } from '../fixtures/input';

/*
 * Task 4.11, the download. The two tests of `cssCrop` are the plan's. The others read what issue #246 asks a test to read of
 * the download: the names of the zip's entries, the shape of a Site ID, the file's name, and that a photo is written without
 * the metadata of its master (that one in tests/e2e/admin-download.spec.ts, which needs a browser's canvas).
 */

describe('cssCrop', () => {
  it('leaves no margin on a photo with the same shape', () => {
    expect(cssCrop(800, 1000, 640, 800, { x: 50, y: 50 })).toEqual({ x: 0, y: 0, width: 800, height: 1000 });
  });

  it('crops the long side around the focus point, the way object-fit does', () => {
    expect(cssCrop(1600, 1000, 800, 1000, { x: 25, y: 50 })).toEqual({ x: 200, y: 0, width: 800, height: 1000 });
    expect(cssCrop(1600, 1000, 800, 1000, { x: 0, y: 50 })).toEqual({ x: 0, y: 0, width: 800, height: 1000 });
    expect(cssCrop(1600, 1000, 800, 1000, { x: 100, y: 50 })).toEqual({ x: 800, y: 0, width: 800, height: 1000 });
    expect(cssCrop(800, 1600, 800, 400, { x: 50, y: 30 })).toEqual({ x: 0, y: 360, width: 800, height: 400 });
  });

  it('never leaves the photo, with a focus the visitor dragged past the edge or a photo of odd pixels', () => {
    for (const x of [-50, 0, 33.3, 50, 100, 400]) {
      for (const y of [-50, 0, 66.6, 50, 100, 400]) {
        const box = cssCrop(1601, 1001, 800, 1000, { x, y });
        expect(box.x, `x ${x}`).toBeGreaterThanOrEqual(0);
        expect(box.y, `y ${y}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `x ${x}`).toBeLessThanOrEqual(1601);
        expect(box.y + box.height, `y ${y}`).toBeLessThanOrEqual(1001);
        // The box is the shape it was asked for, to within the pixel that rounding moves.
        expect(Math.abs(box.width / box.height - 0.8), `x ${x}, y ${y}`).toBeLessThan(0.01);
      }
    }
  });

  it('refuses a photo or a box with no size', () => {
    expect(() => cssCrop(0, 100, 10, 10, { x: 50, y: 50 })).toThrow(/above zero/);
    expect(() => cssCrop(100, 100, 10, 0, { x: 50, y: 50 })).toThrow(/above zero/);
  });
});

describe('the name of the folder and of the file', () => {
  it('comes from the business name as letters, digits and hyphens, and nothing else', () => {
    expect(slugOf('Northside Café')).toBe('northside-cafe');
    expect(slugOf('  Jo & Sons -- Café / Bakery  ')).toBe('jo-sons-cafe-bakery');
    expect(slugOf('../../etc/passwd')).toBe('etc-passwd');
    expect(slugOf('<script>alert(1)</script>')).toBe('script-alert-1-script');
    expect(slugOf('A'.repeat(100))).toHaveLength(63);
    expect(slugOf('A'.repeat(100))).toMatch(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/);
  });

  it('is a word of the tool when the name holds none of those, and never a dot or a slash', () => {
    expect(slugOf('***')).toBe('website');
    expect(slugOf('')).toBe('website');
    expect(slugOf('中文')).toBe('website');
    expect(slugOf('-_-')).toBe('website');
  });

  it('is <slug>-website-<date>.zip, and a shape of nothing else', () => {
    expect(downloadFileName('northside-home-services', new Date(2026, 10, 28))).toBe('northside-home-services-website-2026-11-28.zip');
    expect(downloadFileName('jo-sons', new Date(2026, 0, 5))).toMatch(/^jo-sons-website-\d{4}-\d{2}-\d{2}\.zip$/);
    // The date is the owner's own calendar, not the server's.
    expect(downloadFileName('a', new Date(2026, 11, 31, 23, 59))).toBe('a-website-2026-12-31.zip');
    expect(() => downloadFileName('../a', new Date())).toThrow(DownloadRefused);
    expect(() => downloadFileName('A B', new Date())).toThrow(DownloadRefused);
  });
});

describe('a Site ID', () => {
  it('is letters, digits, a hyphen, an underscore or a dot, and at most 64 of them', () => {
    // A dot, because the ID Plausible gives is the site's domain (the review of PR #252).
    for (const good of ['abc123', 'A'.repeat(64), 'a-b_C-9', 'x', 'northside-cafe.example.com', 'abc.def']) expect(siteIdProblem(good), good).toBe('');
    for (const bad of ['', '  ', 'A'.repeat(65), 'northside-cafe.example.com'.padEnd(65, 'x'), 'a b', 'abc;def', 'abc(def)', 'abc"<script>', "it's", 'abc/def', 'id\\x', 'ünïcode', 'abc\n']) {
      expect(siteIdProblem(bad), JSON.stringify(bad)).not.toBe('');
    }
  });

  it('is refused before a tool reaches a file, and then it is written as text', async () => {
    const input = { ...projectInput(), photos: [], domain: '' };
    const { design, content, handoff } = input;
    expect(() => toolsOf([{ id: 'cloudflare', account: 'abc"></script><script>alert(1)</script>' }])).toThrow(DownloadRefused);
    expect(toolsOf([{ id: 'cloudflare', account: 'abc123' }])).toEqual([{ id: 'cloudflare', account: 'abc123' }]);
    expect(toolsOf(undefined)).toEqual([]);
    await expect(buildDownload({ design, content, examples: input.examples, photos: [], slug: input.slug, domain: '', handoff, tools: [{ id: 'plausible', account: 'x"><script>' }] }, nodePlace)).rejects.toThrow(DownloadRefused);
    await expect(buildDownload({ design, content, examples: input.examples, photos: [], slug: input.slug, domain: '', handoff, tools: [{ id: 'not-a-tool', account: 'abc123' }] }, nodePlace)).rejects.toThrow(DownloadRefused);
    // The same file, with a Site ID of the shape: it stands in an attribute of its own, as it was typed.
    const zip = await buildDownload({ design, content, examples: input.examples, photos: [], slug: input.slug, domain: '', handoff, tools: [{ id: 'cloudflare', account: 'abc_123-X' }] }, nodePlace);
    const home = text(unzipSync(zip)['northside-home-services-site/public/index.html']!);
    expect(home).toContain('data-consent-tool="cloudflare"');
    expect(home).toContain('data-cf-beacon="{&quot;token&quot;: &quot;abc_123-X&quot;}"');
    expect(home).toContain('data-consent');
    expect(home).not.toContain('<script>alert(1)');
  });
});

describe('the names of the zip', () => {
  const files = [
    { path: 'wrangler.jsonc', data: 'x' },
    { path: 'public/index.html', data: new Uint8Array([1, 2]) },
  ];

  it('are one folder, and the paths of the project under it', () => {
    const names = Object.keys(unzipSync(zipFolder(files, 'northside-home-services-site'))).sort();
    expect(names).toEqual(['northside-home-services-site/public/index.html', 'northside-home-services-site/wrangler.jsonc']);
  });

  it('refuse a path that leaves the folder, or that a name of a photo or a client could have made', () => {
    expect(safePath('public/images/p-1-card-480.webp')).toBe(true);
    expect(safePath('src/index.js')).toBe(true);
    for (const bad of ['../x', 'public/../../x', '/etc/passwd', 'public//x', 'public/./x', 'public\\..\\x', 'C:/x', 'public/x\0y', '', 'public/..', '..']) {
      expect(safePath(bad), JSON.stringify(bad)).toBe(false);
      expect(() => zipFolder([{ path: bad, data: 'x' }], 'a-site'), JSON.stringify(bad)).toThrow(UnsafePath);
    }
    for (const bad of ['', 'A Site', '../a', 'a/b', 'a_site', '-a', 'a-', 'a'.repeat(64)]) {
      expect(() => zipFolder(files, bad), JSON.stringify(bad)).toThrow(UnsafePath);
    }
  });

  it('refuse two files of one path', () => {
    expect(() => zipFolder([...files, { path: 'wrangler.jsonc', data: 'y' }], 'a-site')).toThrow(/same path/);
  });
});

/** What a browser does for the download, standing in Node: each call is kept, and the bytes are the fixture's. */
const cuts: { shapeId: string; width: number; focus: { x: number; y: number } | undefined }[] = [];
const nodePlace: Place = {
  cut: async (_bytes, shape, focus, width) => {
    cuts.push({ shapeId: shape.id, width, focus });
    return new Uint8Array([0xff, width % 256]);
  },
  picture: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
  read: async (path) => new Uint8Array(readFileSync(path)),
};
const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

const STATE: AdminDesign = {
  ok: true,
  design: { id: 'd1', status: 'approved', currentVersion: 2, approvedVersion: 2, approvedAt: '2026-11-28T10:00:00.000Z', createdAt: '2026-11-28T09:00:00.000Z', updatedAt: '2026-11-28T09:30:00.000Z', submittedAt: '2026-11-28T09:10:00.000Z', industry: 'food', paidStatus: 'paid', downloadCount: 1, downloadedVersion: null, downloadedAt: null },
  contact: { name: 'Jo Smith', email: 'jo@example.com', phone: '+44 20 7946 0000', businessName: 'Northside Home Services', town: 'Northside', about: 'A café by the park.', agreedAt: '2026-11-28T09:10:00.000Z', marketingOptIn: false },
  versions: [],
  current: { number: 2, design: projectInput().design, content: projectInput().content, authorRole: 'admin', note: 'Try this.', createdAt: '2026-11-28T09:30:00.000Z' },
  messages: [
    { id: 'm1', authorRole: 'client', sectionId: null, versionNumber: 1, body: 'Can the photo be on the left?', createdAt: '2026-11-28T09:20:00.000Z', visibility: 'client' },
    { id: 'm2', authorRole: 'admin', sectionId: null, versionNumber: 2, body: 'Quote the usual price.', createdAt: '2026-11-28T09:25:00.000Z', visibility: 'internal' },
    { id: 'm3', authorRole: 'admin', sectionId: null, versionNumber: 2, body: 'We suggested a change: Try this.', createdAt: '2026-11-28T09:30:00.000Z', visibility: 'client' },
  ],
  photos: [
    { id: 'p-photo-0', kind: 'master', width: 1, height: 1, bytes: 30, createdAt: '2026-11-28T09:00:00.000Z' },
    { id: 'p-photo-0', kind: 'thumb', width: 1, height: 1, bytes: 30, createdAt: '2026-11-28T09:00:00.000Z' },
    { id: 'p-logo-0', kind: 'thumb', width: 1, height: 1, bytes: 30, createdAt: '2026-11-28T09:00:00.000Z' },
    { id: '../escape', kind: 'master', width: 1, height: 1, bytes: 30, createdAt: '2026-11-28T09:00:00.000Z' },
    { id: 'never-used', kind: 'master', width: 1, height: 1, bytes: 30, createdAt: '2026-11-28T09:00:00.000Z' },
  ],
  token: null,
};

describe('buildDownload', () => {
  it('ships the project under one folder, <slug>-site/, and the files the owner needs', async () => {
    const input = projectInput();
    const zip = await buildDownload({ design: input.design, content: input.content, examples: input.examples, photos: [], slug: input.slug, domain: '', handoff: input.handoff }, nodePlace);
    const files = unzipSync(zip);
    const names = Object.keys(files);
    expect(names.length).toBeGreaterThan(14);
    for (const name of names) {
      expect(name).toMatch(/^northside-home-services-site\//);
      expect(name).not.toContain('..');
      expect(safePath(name.replace(/^northside-home-services-site\//, '')), name).toBe(true);
    }
    const under = names.map((name) => name.replace(/^northside-home-services-site\//, '')).sort();
    for (const wanted of ['wrangler.jsonc', 'README.md', 'SETUP-GUIDE.md', 'HANDOFF.md', 'check-site.mjs', 'site.config.js', 'public/index.html', 'public/privacy/index.html', 'public/terms/index.html', 'public/cookies/index.html', 'public/accessibility/index.html', 'src/index.js', 'src/inquiry.js', 'src/emails.js', 'public/og.jpg', '.gitignore']) {
      expect(under, wanted).toContain(wanted);
    }
    // Each font the theme uses comes with its licence.
    expect(under.filter((name) => /^public\/fonts\/[^/]+\/LICENSE$/.test(name)).length).toBeGreaterThanOrEqual(2);
    expect(text(files['northside-home-services-site/public/index.html'])).toContain('<h1');
    // No master was given, so every photo is the placeholder, and the site says its address is not set.
    expect(under).toContain('public/images/placeholder-hero-tall-1280.webp');
    expect(text(files['northside-home-services-site/site.config.js'])).toContain('// SAMPLE: not set. Type the site’s final address');
  });

  it('cuts a master only for the shapes and widths the design uses, and writes the picture of a link preview', async () => {
    const input = projectInput();
    cuts.length = 0;
    const files = unzipSync(
      await buildDownload({ design: input.design, content: input.content, examples: input.examples, photos: [{ id: 'p-photo-0', data: TEST_WEBP }], slug: input.slug, domain: '', handoff: input.handoff }, nodePlace),
    );
    expect(cuts.map((one) => `${one.shapeId}-${one.width}`).sort()).toEqual(['hero-phone-640', 'hero-phone-750', 'hero-phone-960', 'hero-tall-1280', 'hero-tall-640', 'hero-tall-960']);
    for (const [shapeId, width] of [['hero-phone', 640], ['hero-phone', 750], ['hero-phone', 960], ['hero-tall', 640], ['hero-tall', 960], ['hero-tall', 1280]] as const) {
      expect(files[`northside-home-services-site/public/images/p-photo-0-${shapeId}-${width}.webp`]).toEqual(new Uint8Array([0xff, width % 256]));
    }
    // The logo has no master on the server: its placeholder is shipped, and nothing is cut for it.
    expect(cuts.filter((one) => one.shapeId === 'avatar')).toEqual([]);
    expect(Object.keys(files)).toContain('northside-home-services-site/public/images/placeholder-avatar-160.webp');
    expect(files['northside-home-services-site/public/og.jpg']).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
  });

  it('lets nothing of a photo or a client reach a path', async () => {
    const input = projectInput();
    // A client typed this into the wording: it is not an id the server would hold, and it names a path.
    input.content.site = { ...input.content.site, logo: { photoId: '../../escape/owned', alt: 'A logo' } };
    cuts.length = 0;
    const files = unzipSync(
      await buildDownload({ design: input.design, content: input.content, examples: input.examples, photos: [{ id: '../../escape', data: TEST_WEBP }, { id: 'p-photo-0', data: TEST_WEBP }], slug: slugOf('../Northside Café'), domain: '', handoff: input.handoff }, nodePlace),
    );
    for (const name of Object.keys(files)) {
      expect(name).not.toContain('..');
      expect(name).not.toContain('escape');
      expect(name).not.toContain('owned');
      expect(name.startsWith('/')).toBe(false);
    }
    // The logo is a placeholder, and the hero's master is the only photo cut.
    expect(Object.keys(files)).toContain('northside-cafe-site/public/images/placeholder-avatar-160.webp');
    expect(Object.keys(files)).toContain('northside-cafe-site/public/images/p-photo-0-hero-tall-1280.webp');
    expect(cuts.map((one) => `${one.shapeId}-${one.width}`).sort()).toEqual(['hero-phone-640', 'hero-phone-750', 'hero-phone-960', 'hero-tall-1280', 'hero-tall-640', 'hero-tall-960']);
  });

  it('refuses a slug of another shape before anything is written', async () => {
    const input = projectInput();
    await expect(buildDownload({ design: input.design, content: input.content, examples: input.examples, photos: [], slug: '../northside', domain: '', handoff: input.handoff }, nodePlace)).rejects.toThrow(DownloadRefused);
  });
});

describe('what the page gives the download', () => {
  it('the masters a version needs: the ones the server holds, that the wording names, with an id of the server’s shape', () => {
    expect(neededMasters(STATE, STATE.current.content).sort()).toEqual(['p-photo-0']);
  });

  it('a handoff with the conversation the client may see, and never a note of the team', () => {
    const handoff = handoffOf(STATE, STATE.current, '7');
    expect(handoff).toEqual({
      libraryVersion: '7',
      createdAt: '2026-11-28T09:30:00.000Z',
      version: 2,
      approvedAt: '2026-11-28T10:00:00.000Z',
      contact: { name: 'Jo Smith', email: 'jo@example.com', phone: '+44 20 7946 0000', businessName: 'Northside Home Services', town: 'Northside', about: 'A café by the park.' },
      conversation: [
        { author: 'client', body: 'Can the photo be on the left?', createdAt: '2026-11-28T09:20:00.000Z' },
        { author: 'admin', body: 'We suggested a change: Try this.', createdAt: '2026-11-28T09:30:00.000Z' },
      ],
    });
    expect(JSON.stringify(handoff)).not.toContain('Quote the usual price');
    // A version the client did not approve carries no time of approval.
    expect(handoffOf({ ...STATE, design: { ...STATE.design, approvedVersion: 1 } }, STATE.current, '7').approvedAt).toBeNull();
    // Whatever else the server holds about the contact stays on the server.
    expect(handoffOf({ ...STATE, contact: { ...STATE.contact, extra: 'x' } }, STATE.current, '7').contact).not.toHaveProperty('extra');
  });
});
