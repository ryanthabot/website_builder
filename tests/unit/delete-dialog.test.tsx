import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import type { AdminDesign } from '../../src/admin/api';
import { SummaryPanel } from '../../src/admin/SummaryPanel';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { ApiError, type DesignState } from '../../src/shared/api';
import { DELETE, DELETE_QUESTION, DeleteDialog, KEEP_IT } from '../../src/shared/DeleteDialog';
import { DELETED_HEADING, ReviewPage, WHAT_GOES, deleteFailure, review, reviewStatus, shownVersion, editing } from '../../src/review/ReviewPage';
import { seed } from '../fixtures/seed';
import { all, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * Task 4.13. The question "Delete this design?" and the two pages that ask it, read from the markup in Node, as
 * tests/e2e/erase.spec.ts finds them in a browser. What that spec alone can show is read here from the source and the
 * markup: that the question is a dialog of the page and never the browser's own, that its controls are real buttons of
 * the tool, and that nothing of the question is on a page that has not asked.
 */

const TOKEN = 'TOKEN_nobody-can-guess_0123456789';
const AT = '2026-11-28T14:05:00.000Z';
const noop = (): void => undefined;

type Props = Parameters<typeof DeleteDialog>[0];
const asked = (over: Partial<Props> = {}): Markup => parse(render(<DeleteDialog open what={WHAT_GOES} busy={false} notice="" onClose={noop} onConfirm={noop} {...over} />));
const dialogs = (root: Markup): Markup[] => all(root, (one) => one.name === 'dialog');
const control = (root: Markup, name: string): Markup | undefined => roles(root, 'button').find((one) => named(one) === name);
const names = (root: Markup): string[] => roles(root, 'button').map((one) => named(one));

const stateOf = (): DesignState => {
  const design = blankDesign();
  const content = ruleExamples(design);
  const versions = [1, 2].map((number) => ({ number, design, content, authorRole: 'client' as const, note: null, createdAt: AT }));
  return {
    ok: true,
    design: { id: 'design-1', status: 'new', currentVersion: 2, approvedVersion: null, approvedAt: null, createdAt: AT, updatedAt: AT, submittedAt: AT, industry: null },
    versions,
    current: versions[1]!,
    messages: [],
    photos: [],
  };
};

const seeded = seed('default');
const version = (number: number): AdminDesign['versions'][number] => ({ number, design: structuredClone(seeded.design), content: structuredClone(seeded.content), authorRole: 'client', note: null, createdAt: AT });
const STATE: AdminDesign = {
  ok: true,
  design: { id: 'd1', status: 'new', currentVersion: 2, approvedVersion: null, approvedAt: null, createdAt: AT, updatedAt: AT, submittedAt: AT, industry: 'food', paidStatus: 'unpaid', downloadCount: 0, downloadedVersion: null, downloadedAt: null },
  contact: { name: 'Jo Smith', email: 'jo@example.com', agreedAt: AT, marketingOptIn: false },
  versions: [version(1), version(2)],
  current: version(2),
  messages: [],
  photos: [],
  token: TOKEN,
};

beforeEach(() => {
  review.value = undefined;
  reviewStatus.value = 'loading';
  shownVersion.value = undefined;
  editing.value = false;
});

describe('the question "Delete this design?"', () => {
  it('is asked in a dialog of the page, named by the question, and says what will be gone', () => {
    const root = asked();
    const found = dialogs(root);
    expect(found).toHaveLength(1);
    const dialog = found[0]!;
    expect(DELETE_QUESTION).toBe('Delete this design?');
    // The focus comes to the dialog itself when it opens: nothing is pressed by the key that opened it.
    expect(dialog.attrs.tabindex).toBe('-1');
    const heading = all(dialog, (one) => one.name === 'h2')[0]!;
    expect(dialog.attrs['aria-labelledby']).toBe(heading.attrs.id);
    expect(text(heading)).toBe(DELETE_QUESTION);
    expect(WHAT_GOES).toContain('cannot be undone');
    for (const word of ['versions', 'messages', 'photos']) expect(WHAT_GOES.toLowerCase()).toContain(word);
    expect(text(dialog)).toContain(WHAT_GOES);
  });

  it('has two real buttons of the tool: "Keep it" first and quiet, "Delete" the main one, and no link', () => {
    const dialog = dialogs(asked())[0]!;
    expect(names(dialog)).toEqual([KEEP_IT, DELETE]);
    for (const name of [KEEP_IT, DELETE]) {
      const button = control(dialog, name)!;
      expect(button.name).toBe('button');
      expect(button.attrs.type).toBe('button');
      expect(String(button.attrs.class).startsWith('ui-btn ')).toBe(true);
      expect(button.attrs.disabled).toBeUndefined();
    }
    expect(control(dialog, KEEP_IT)!.attrs.class).not.toContain('ui-btn-primary');
    expect(control(dialog, DELETE)!.attrs.class).toContain('ui-btn-primary');
    // A link would take the page somewhere, or ask the server by itself.
    expect(all(dialog, (one) => one.name === 'a')).toEqual([]);
    expect(all(dialog, (one) => one.name === 'form')).toEqual([]);
    // While the server is asked, neither can be pressed again.
    const busy = dialogs(asked({ busy: true }))[0]!;
    expect(roles(busy, 'button')).toHaveLength(2);
    for (const button of roles(busy, 'button')) expect(button.attrs.disabled).toBeDefined();
  });

  it('says a failure in the dialog, as an alert and in the page’s own words', () => {
    const dialog = dialogs(asked({ notice: 'We could not reach the server.' }))[0]!;
    const said = roles(dialog, 'alert');
    expect(said).toHaveLength(1);
    expect(text(said[0]!)).toBe('We could not reach the server.');
    expect(names(dialog)).toEqual([KEEP_IT, DELETE]);
  });

  it('gives "Keep it" an edge on every page, and puts the controls at the end of the line only where the page asks', () => {
    // A theme may draw the secondary button with no border at all: the dialog's own rule keeps "Keep it" visibly a control.
    const source = readFileSync(join(process.cwd(), 'src/shared/DeleteDialog.tsx'), 'utf8');
    expect(source).toContain('.x-dialog-actions .ui-btn-secondary{border:var(--border-w) var(--border-style) var(--input-border);background:var(--surface)}');
    const actions = (root: Markup): string | undefined => all(dialogs(root)[0]!, (one) => (one.attrs.class ?? '').startsWith('x-dialog-actions'))[0]?.attrs.class;
    expect(actions(asked())).toBe('x-dialog-actions');
    expect(actions(asked({ atEnd: true }))).toBe('x-dialog-actions x-dialog-actions-end');
    expect(source).toContain('.x-dialog-actions-end{justify-content:flex-end}');
  });

  it('is nowhere on a page that has not asked: the dialog is there, and holds nothing', () => {
    const root = asked({ open: false });
    const dialog = dialogs(root)[0]!;
    expect(names(root)).toEqual([]);
    expect(text(dialog)).toBe('');
    expect(all(dialog, (one) => one.name === 'h2')).toEqual([]);
  });

  it('is never the browser’s own question: nothing under src calls confirm()', () => {
    // The code is read without its comments, which may well name what the page never does.
    const code = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const walk = (at: string): string[] =>
      readdirSync(join(process.cwd(), at), { withFileTypes: true }).flatMap((entry) => {
        const path = `${at}/${entry.name}`;
        if (entry.isDirectory()) return walk(path);
        return /\.(ts|tsx)$/.test(entry.name) && /\bconfirm\(/.test(code(readFileSync(join(process.cwd(), path), 'utf8'))) ? [path] : [];
      });
    expect(walk('src')).toEqual([]);
    // The reading is not blind.
    expect(/\bconfirm\(/.test(code('const ask = () => window.confirm("Delete?");'))).toBe(true);
    expect(/\bconfirm\(/.test(code('/** never the browser`s own confirm() */\nconst ask = () => dialog.showModal();'))).toBe(false);
  });

  it('opens itself as a modal dialog, stops Escape itself, and gives the focus back', () => {
    const source = readFileSync(join(process.cwd(), 'src/shared/DeleteDialog.tsx'), 'utf8');
    for (const line of ['dialog.showModal();', 'event.preventDefault();', '.focus();']) expect(source, line).toContain(line);
  });
});

describe('"Delete this design" on the client’s review page', () => {
  it('is a quiet button under the list of versions, and the page has not asked', () => {
    review.value = stateOf();
    reviewStatus.value = 'ready';
    const root = parse(render(<ReviewPage token={TOKEN} />));
    const button = control(root, 'Delete this design')!;
    expect(button).toBeDefined();
    expect(button.attrs.type).toBe('button');
    expect(button.attrs.class).toBe('ui-btn ui-btn-secondary');
    // Under the versions: after them in the page.
    const order = all(root, (one) => one.attrs.class === 'r-versions' || (one.name === 'button' && named(one) === 'Delete this design'));
    expect(order.map((one) => one.name)).toEqual(['fieldset', 'button']);
    // The page's first dialog is the approve step's; the question of the delete is the last, and it holds nothing.
    expect(dialogs(root)).toHaveLength(2);
    expect(names(dialogs(root).at(-1)!)).toEqual([]);
  });

  it('says "Your design is deleted" once the design is gone, and offers only the way to a new one', () => {
    reviewStatus.value = 'deleted';
    const root = parse(render(<ReviewPage token={TOKEN} />));
    expect(all(root, (one) => one.name === 'h1').map((one) => text(one))).toEqual([DELETED_HEADING]);
    expect(DELETED_HEADING).toBe('Your design is deleted');
    expect(all(root, (one) => one.name === 'iframe')).toHaveLength(0);
    expect(names(root)).toEqual([]);
    expect(all(root, (one) => one.name === 'a').map((one) => text(one))).toEqual(['Start a new design']);
    expect(all(root, (one) => 'href' in one.attrs)[0]!.attrs.href).toBe('/');
  });
});

describe('one sentence for a way the server answered other than well', () => {
  it('is decided by the code, and never repeats what a server wrote', () => {
    const SERVER = 'SQLITE_ERROR: designs.token_hash';
    expect(deleteFailure(new ApiError(429, 'too-many', { said: SERVER }))).toMatch(/too many requests.*wait a minute/);
    expect(deleteFailure(new ApiError(500, 'server-error', { said: SERVER }))).toMatch(/could not delete.*try again/);
    expect(deleteFailure(new ApiError(403, 'cross-origin', { said: SERVER }))).not.toContain(SERVER);
    expect(deleteFailure(new Error(SERVER))).toMatch(/could not reach the server.*nothing was deleted/);
    for (const failure of [new ApiError(500, 'server-error', { said: SERVER }), new Error(SERVER)]) expect(deleteFailure(failure)).not.toContain('SQLITE');
  });
});

describe('the Summary tab of the page for one design', () => {
  const summary = (): Markup => parse(render(<SummaryPanel state={STATE} id="d1" shown={2} toLookAt={0} onChoose={noop} />));
  const links = (root: Markup): Markup => all(root, (one) => one.name === 'nav')[0]!;

  it('keeps the export, and says beside it why an export is read before it is handed over', () => {
    const nav = links(summary());
    const exported = all(nav, (one) => one.name === 'a').find((one) => named(one) === 'Export everything stored')!;
    expect(exported.attrs).toMatchObject({ href: '/api/admin/designs/d1/export', download: '' });
    const beside = all(nav, (one) => one.name === 'p');
    expect(beside).toHaveLength(1);
    // A team note may say what was not meant for the client: the owner reads an export before handing it over.
    expect(text(beside[0]!)).toContain('not meant for the client');
    expect(text(beside[0]!).toLowerCase()).toContain('before you hand it over');
  });

  it('offers "Delete this design" as a button that asks, where the link that did nothing stood', () => {
    const nav = links(summary());
    const button = all(nav, (one) => one.name === 'button').find((one) => named(one) === 'Delete this design')!;
    expect(button).toBeDefined();
    expect(button.attrs.type).toBe('button');
    expect(button.attrs['aria-disabled']).toBeUndefined();
    expect(button.attrs.title).toBeUndefined();
    expect(button.attrs.class).not.toContain('ui-btn-primary');
    expect(all(nav, (one) => one.name === 'a').map((one) => named(one))).toEqual(['Export everything stored']);
    // The tab has not asked; its question puts the controls at the end of the line, as the panel's other question does.
    const question = dialogs(summary())[0]!;
    expect(names(question)).toEqual([]);
    expect(all(question, (one) => (one.attrs.class ?? '').startsWith('x-dialog-actions'))).toEqual([]);
  });
});
