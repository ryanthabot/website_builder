import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact-render-to-string';
import { ApiError, type DesignMessage, type DesignState } from '../../src/shared/api';
import { previewDocument } from '../../src/shared/preview/context';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { content, design, examples, saved, saveFault, step } from '../../src/builder/state';
import { ApproveDialog, NEED_BOTH, approveFailure, nextConfirmations } from '../../src/review/ApproveDialog';
import { EditPage, saveVersion, startEditing } from '../../src/review/EditPage';
import {
  NOT_FOUND_HEADING, ReviewPage, approvalLine, changedLine, dayMonth, editing, openFailure, openReview, review, reviewStatus, shownVersion,
} from '../../src/review/ReviewPage';
import { Thread, postable, sendFailure, sendMessage, withMention } from '../../src/review/Thread';
import { VersionsList, versionLabel } from '../../src/review/VersionsList';
import { all, decode, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The review page of Task 3.7 (the client's page at `/d/<token>`), as tests/e2e/review.spec.ts finds it, read from the
 * markup in Node, and what that spec cannot show on its own: every message and every note being text, the sentence for
 * an approval and for a change after it, what the page asks of the server and where the token of the private link goes.
 */

const TOKEN = 'TOKEN_nobody-can-guess_0123456789';
const AT = '2026-11-24T10:00:00.000Z';
/** A value with a quote and a tag in it, as a client or the owner may type one. */
const TYPED = '<b>Jo</b> & "friends"';
const SERVER = 'The server wrote this.';

const stateOf = (fields: { versions?: number; approved?: number | null; messages?: DesignMessage[]; note?: string } = {}): DesignState => {
  const design_ = blankDesign();
  const content_ = ruleExamples(design_);
  const count = fields.versions ?? 3;
  const version = (number: number) => ({ number, design: design_, content: content_, authorRole: number === 2 ? ('admin' as const) : ('client' as const), note: number === 2 ? (fields.note ?? 'A note from the owner') : null, createdAt: AT });
  const versions = Array.from({ length: count }, (_, at) => version(at + 1));
  return {
    ok: true,
    design: { id: 'design-1', status: 'new', currentVersion: count, approvedVersion: fields.approved ?? null, approvedAt: fields.approved ? AT : null, createdAt: AT, updatedAt: AT, submittedAt: AT, industry: null },
    versions,
    current: versions[count - 1]!,
    messages: fields.messages ?? [],
    photos: [],
  };
};
const message = (authorRole: 'client' | 'admin', body: string, sectionId: string | null = null): DesignMessage => ({ id: `m-${body.length}-${authorRole}`, authorRole, sectionId, versionNumber: null, body, createdAt: AT });

const page = (): Markup => parse(render(<ReviewPage token={TOKEN} />));
const heading = (root: Markup): string[] => all(root, (one) => one.name === 'h1').map((one) => text(one));
const button = (root: Markup, name: string): Markup | undefined => roles(root, 'button').find((one) => named(one) === name);
const buttons = (root: Markup): string[] => roles(root, 'button').map((one) => named(one));
const radios = (root: Markup, group: string): Record<string, boolean> =>
  Object.fromEntries(all(root, (one) => one.name === 'input' && one.attrs.type === 'radio' && one.attrs.name === group).map((one) => [named(one, root), 'checked' in one.attrs]));
const options = (root: Markup, control: Markup | undefined): string[] => (control ? all(control, (one) => one.name === 'option').map((one) => text(one)) : []);

/** Stands in for the network: every call is written down, and each answers as `answers` says, in turn. */
function network(...answers: { status: number; body: unknown }[]) {
  const calls: { path: string; init: RequestInit }[] = [];
  const fetch_ = vi.fn(async (path: string, init?: RequestInit) => {
    calls.push({ path: String(path), init: init ?? {} });
    const answer = answers[Math.min(calls.length - 1, answers.length - 1)]!;
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json', ...(answer.status === 429 ? { 'retry-after': '3600' } : {}) } });
  });
  vi.stubGlobal('fetch', fetch_);
  return calls;
}

beforeEach(() => {
  review.value = undefined;
  reviewStatus.value = 'loading';
  shownVersion.value = undefined;
  editing.value = false;
  design.value = blankDesign();
  content.value = ruleExamples(design.value);
  examples.value = content.value;
  saved.value = undefined;
  saveFault.value = undefined;
  step.value = 'start';
});

afterEach(() => vi.unstubAllGlobals());

describe('the review page, as tests/e2e/review.spec.ts finds it', () => {
  it('a link that does not work says so, shows no frame and asks for nothing', async () => {
    reviewStatus.value = 'not-found';
    const root = page();
    expect(heading(root)).toEqual([NOT_FOUND_HEADING]);
    expect(NOT_FOUND_HEADING).toBe('This link does not work');
    expect(all(root, (one) => one.name === 'iframe')).toHaveLength(0);
    expect(labelled(root, 'Write a message')).toHaveLength(0);
    // An address with no token in it is not a link at all: the server is not asked.
    const calls = network({ status: 404, body: { ok: false, error: 'not-found' } });
    await openReview('');
    expect(calls).toHaveLength(0);
    expect(reviewStatus.value).toBe('not-found');
    // A token the server does not know answers 404, and the page says the same.
    await openReview('nope');
    expect(calls.map((one) => one.path)).toEqual(['/api/designs/nope']);
    expect(reviewStatus.value).toBe('not-found');
    expect(review.value).toBeUndefined();
  });

  it('says so while the design is opening, and shows no frame', () => {
    const root = page();
    expect(roles(root, 'status').map((one) => text(one).trim()).join(' ')).toMatch(/opening/i);
    expect(all(root, (one) => one.name === 'iframe')).toHaveLength(0);
    expect(heading(root)).toEqual([]);
  });

  it('shows the demo, the conversation, the versions and the two ways forward', () => {
    review.value = stateOf();
    reviewStatus.value = 'ready';
    const root = page();
    expect(heading(root)).toEqual(['A design for your website']);
    const frame = all(root, (one) => one.name === 'iframe')[0]!;
    expect(frame.attrs).toMatchObject({ name: 'preview', 'data-preview-mode': 'view' });
    const box = labelled(root, 'Write a message', true);
    expect(box).toHaveLength(1);
    expect(box[0]!.name).toBe('textarea');
    expect(button(root, 'Send')).toBeDefined();
    expect(buttons(root)).toContain('Send');
    expect(buttons(root).filter((one) => one.startsWith('Send'))).toEqual(['Send']);
    const mention = labelled(root, 'Mention a section', true)[0]!;
    expect(mention.name).toBe('select');
    expect(options(root, mention)).toEqual(['Choose a section', 'Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
    expect(Object.keys(radios(root, 'r-version'))).toEqual(['Version 1', 'Version 2', 'Version 3 (current)']);
    expect(radios(root, 'r-version')['Version 3 (current)']).toBe(true);
    expect(Object.keys(radios(root, 'r-size'))).toEqual(['Desktop', 'Tablet', 'Phone']);
    expect(buttons(root)).toEqual(expect.arrayContaining(['Change the design', 'I approve version 3']));
  });

  it('carries no editor control of the builder into the page', () => {
    review.value = stateOf();
    reviewStatus.value = 'ready';
    const root = page();
    expect(roles(root, 'group').map((one) => named(one))).not.toContain('Hero section');
    expect(buttons(root)).not.toContain('Next layout');
  });

  it('once a version is approved, one line says when, and the button is gone', () => {
    review.value = stateOf({ approved: 3 });
    reviewStatus.value = 'ready';
    const root = page();
    expect(text(root).split('You approved version 3 on 24 November').length - 1).toBe(1);
    expect(roles(root, 'status').map((one) => text(one).trim())).toContain('You approved version 3 on 24 November');
    expect(buttons(root).some((one) => one.startsWith('I approve'))).toBe(false);
    expect(approvalLine(3, AT)).toBe('You approved version 3 on 24 November');
    expect(dayMonth('2026-11-28T23:30:00.000Z')).toBe('28 November');
  });

  it('a newer version says so, and offers the button for the version that is current', () => {
    review.value = stateOf({ versions: 4, approved: 3 });
    reviewStatus.value = 'ready';
    const root = page();
    expect(text(root)).toContain('Version 4 has changed since you approved version 3');
    expect(button(root, 'I approve version 4')).toBeDefined();
    expect(button(root, 'I approve version 3')).toBeUndefined();
    expect(changedLine(4, 3)).toBe('Version 4 has changed since you approved version 3');
  });

  it('choosing a version shows it in the demo', () => {
    review.value = stateOf({ versions: 4, approved: 3 });
    reviewStatus.value = 'ready';
    shownVersion.value = 2;
    const root = page();
    expect(radios(root, 'r-version')).toEqual({ 'Version 1': false, 'Version 2': true, 'Version 3 (approved)': false, 'Version 4 (current)': false });
    expect(roles(root, 'status').map((one) => text(one).trim())).toContain('Showing version 2');
    expect(versionLabel(2, 4, 3)).toBe('Version 2');
    expect(versionLabel(4, 4, 3)).toBe('Version 4 (current)');
    expect(versionLabel(3, 4, 3)).toBe('Version 3 (approved)');
  });

  it('shows the name of the business as text', () => {
    const state = stateOf();
    const withName = { ...state.current.content, site: { ...state.current.content.site, businessName: TYPED } };
    review.value = { ...state, current: { ...state.current, content: withName }, versions: state.versions.map((one) => ({ ...one, content: withName })) };
    reviewStatus.value = 'ready';
    const html = render(<ReviewPage token={TOKEN} />);
    // As preact-render-to-string writes it: "<" as an entity and the rest of the text as it was typed.
    expect(html).toContain('&lt;b>Jo&lt;/b> &amp; &quot;friends&quot;');
    expect(html).not.toContain('<b>Jo</b>');
    expect(parse(html).children.every((one) => all(one, (inner) => inner.name === 'b').length === 0)).toBe(true);
  });

  it('keeps the token of the private link out of its markup', () => {
    review.value = stateOf();
    reviewStatus.value = 'ready';
    const html = render(<ReviewPage token={TOKEN} />);
    expect(html).not.toContain(TOKEN);
    expect(html).not.toContain(TOKEN.slice(0, 12));
  });

  it('says one sentence of its own for any other way the server answered', () => {
    const opened = openFailure(new ApiError(500, SERVER));
    expect(opened).toMatch(/\.$/);
    expect(opened).not.toContain(SERVER);
    expect(opened).not.toContain(TOKEN);
    expect(openFailure(new TypeError('Failed to fetch'))).toBe(opened);
    expect(openFailure(new ApiError(401, 'not-signed-in'))).not.toContain('not-signed-in');
    expect(openFailure(new ApiError(429, 'too-many'))).toMatch(/minute/);
  });
});

describe('the conversation', () => {
  const thread = (messages: DesignMessage[]): Markup => parse(render(<Thread state={{ ...stateOf(), messages }} onSend={async () => undefined} />));

  it('lists every message oldest first, with who wrote it, when, and the section it points at', () => {
    const root = thread([message('admin', 'Here is your design.', null), message('client', TYPED, 'hero'), message('admin', 'All done.', 'contact')]);
    const items = all(root, (one) => one.name === 'li' && all(one, (inner) => inner.name === 'p').length > 0);
    expect(items.map((one) => all(one, (inner) => inner.name === 'time')[0]!.attrs.datetime)).toEqual([AT, AT, AT]);
    const said = text(root);
    expect(said.indexOf('Here is your design.')).toBeLessThan(said.indexOf(decode(TYPED)));
    expect(said).toContain('Website Creator');
    expect(said).toContain('About the Hero section');
    expect(said).toContain('About the Contact and booking section');
    expect(said).not.toContain('About the Header section');
  });

  it('shows a message as text, never as markup', () => {
    const root = thread([message('client', '<img src=x onerror=alert(1)>' + TYPED, 'hero')]);
    expect(all(root, (one) => one.name === 'img' || one.name === 'b')).toHaveLength(0);
    expect(all(root, (one) => one.attrs.onerror !== undefined)).toHaveLength(0);
    expect(text(root)).toContain('<img src=x onerror=alert(1)>' + TYPED);
  });

  it('shows the note on a version as text', () => {
    const root = parse(render(<VersionsList state={stateOf({ note: TYPED })} shown={3} onChoose={() => undefined} />));
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
    expect(text(root)).toContain(TYPED);
  });

  it('says so when there is nothing yet, and counts nothing twice', () => {
    const root = thread([]);
    expect(text(root)).toMatch(/no messages yet/i);
    expect(all(root, (one) => one.name === 'ol' || one.name === 'ul')).toHaveLength(0);
  });

  it('adds the name of a section to a message, and replaces the one added before', () => {
    expect(withMention('Could the photo move?', 'Hero', undefined)).toBe('About the Hero section: Could the photo move?');
    expect(withMention('About the Hero section: Could the photo move?', 'FAQ', 'About the Hero section: ')).toBe('About the FAQ section: Could the photo move?');
    // A name the visitor took out themselves is not looked for: the new one goes first all the same.
    expect(withMention('Could the photo move?', 'FAQ', 'About the Hero section: ')).toBe('About the FAQ section: Could the photo move?');
    expect(withMention('', 'Hero', undefined)).toBe('About the Hero section: ');
  });

  it('says why a message cannot be sent, and sends 1 to 4,000 characters', () => {
    expect(postable('   ')).toMatchObject({ ok: false });
    expect(postable('x'.repeat(4001))).toMatchObject({ ok: false });
    expect(postable('x'.repeat(4001)).ok).toBe(false);
    expect(postable('Hi')).toEqual({ ok: true, body: 'Hi' });
    expect(postable('  Hi there  ')).toEqual({ ok: true, body: 'Hi there' });
    for (const bad of [postable(''), postable('x'.repeat(4001))] as const) {
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.sentence).toMatch(/\.$/);
    }
  });

  it('sends a message through the plan\'s client, to this site only', async () => {
    const calls = network({ status: 201, body: { ok: true, id: 'm-1', createdAt: AT } });
    await sendMessage(TOKEN, 'Could the hero photo be on the left?', 'hero');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.path).toBe(`/api/designs/${TOKEN}/messages`);
    expect(calls[0]!.init).toEqual({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: 'Could the hero photo be on the left?', sectionId: 'hero' }) });
    expect(JSON.parse(String(calls[0]!.init.body))).not.toHaveProperty('turnstileToken');
  });

  it('says one sentence for a way the server answered, in the page\'s own words', () => {
    for (const error of [new ApiError(429, 'too-many'), new ApiError(404, 'not-found'), new ApiError(500, SERVER), new TypeError('Failed to fetch')]) {
      const said = sendFailure(error);
      expect(said).toMatch(/\.$/);
      expect(said).not.toContain(SERVER);
      expect(said).not.toContain(TOKEN);
    }
    expect(sendFailure(new ApiError(429, 'too-many'))).toMatch(/minute/);
    expect(sendFailure(new ApiError(404, 'not-found'))).toMatch(/no longer/i);
  });
});

describe('the approve step', () => {
  it('starts with nothing ticked', () => {
    expect(nextConfirmations({ facts: true, photos: true, needBoth: true }, 'reset')).toEqual({ facts: false, photos: false, needBoth: false });
  });

  it('"Approve" without both boxes says both are needed, and ticking both takes that away', () => {
    const none = { facts: false, photos: false, needBoth: false };
    const pressed = nextConfirmations(none, 'approve');
    expect(pressed.needBoth).toBe(true);
    expect(NEED_BOTH).toMatch(/both/);
    const one = nextConfirmations({ ...pressed, facts: true }, 'approve');
    expect(one.needBoth).toBe(true);
    const both = nextConfirmations(nextConfirmations(one, 'photos'), 'approve');
    expect(both).toEqual({ facts: true, photos: true, needBoth: false });
    // The boxes are ticked one at a time, and can be cleared.
    expect(nextConfirmations({ facts: false, photos: false, needBoth: false }, 'facts')).toMatchObject({ facts: true });
    expect(nextConfirmations({ facts: true, photos: false, needBoth: false }, 'facts')).toMatchObject({ facts: false });
    expect(nextConfirmations({ facts: true, photos: true, needBoth: true }, 'facts')).toMatchObject({ facts: false, needBoth: true });
  });

  it('is a dialog that holds the two boxes, both unticked, and its own button', () => {
    const root = parse(render(<ApproveDialog open={false} version={3} busy={false} notice="" onClose={() => undefined} onApprove={() => undefined} />));
    const dialog = all(root, (one) => one.name === 'dialog')[0]!;
    expect('open' in dialog.attrs).toBe(false);
    expect(text(dialog)).toContain('Approve version 3');
    for (const label of ['The prices, hours and details are correct.', 'I may use these photos.']) {
      const box = labelled(dialog, label, true);
      expect(box).toHaveLength(1);
      expect(box[0]!.name).toBe('input');
      expect(box[0]!.attrs.type).toBe('checkbox');
      expect('checked' in box[0]!.attrs).toBe(false);
    }
    expect(roles(dialog, 'button').map((one) => named(one))).toEqual(['Approve', 'Cancel']);
    expect(roles(dialog, 'alert')).toHaveLength(0);
    // A refusal the server wrote is never in the dialog.
    expect(text(dialog)).not.toContain(SERVER);
  });

  it('says one sentence of its own for a version that is no longer current, and for any other answer', () => {
    expect(approveFailure(new ApiError(409, 'not-current', { message: SERVER }))).toMatch(/no longer the current one/);
    expect(approveFailure(new ApiError(400, 'not-confirmed', { message: SERVER }))).toMatch(/both/i);
    for (const error of [new ApiError(409, 'not-current'), new ApiError(429, 'too-many'), new ApiError(404, 'not-found'), new ApiError(500, SERVER), new TypeError('Failed to fetch')]) {
      const said = approveFailure(error);
      expect(said).toMatch(/\.$/);
      expect(said).not.toContain(SERVER);
      expect(said).not.toContain(TOKEN);
    }
  });
});

describe('"Change the design"', () => {
  const edit = (): Markup => parse(render(<EditPage token={TOKEN} current={3} draft={false} onDone={() => undefined} />));

  it('opens the builder steps on the version that is current, and keeps the token out of the builder\'s state', () => {
    const state = stateOf();
    startEditing(state);
    expect(design.value).toEqual(state.current.design);
    expect(content.value).toEqual(state.current.content);
    expect(examples.value).toBeUndefined();
    expect(step.value).toBe('design');
    expect(saved.value).toBeUndefined();
    // The step heading is the name of the step in the bar, placed by the route (`headingLevel` of ToolBar), which reads
    // the root of the document.
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    const root = edit();
    expect(all(root, (one) => one.name === 'h1').map((one) => text(one))).toEqual(['Design']);
    expect(buttons(root)).toContain('Back to the review');
    expect(text(root)).toContain('Saving makes version 4.');
    expect(all(root, (one) => one.name === 'iframe')).toHaveLength(1);
    expect(text(root)).not.toContain(TOKEN);
  });

  it('on a draft, says that saving keeps the version', () => {
    startEditing(stateOf());
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    const root = parse(render(<EditPage token={TOKEN} current={1} draft onDone={() => undefined} />));
    expect(text(root)).toContain('Saving keeps it as version 1.');
  });

  it('the step after the wording offers the save, not a send', () => {
    startEditing(stateOf());
    step.value = 'review';
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    const root = edit();
    expect(button(root, 'Save as a new version')).toBeDefined();
    expect(all(root, (one) => one.name === 'h1').map((one) => text(one))).toEqual(['Save your changes']);
    for (const name of ['Send my design', 'Save and get a link', 'I approve version 3']) expect(button(root, name)).toBeUndefined();
    expect(labelled(root, 'Your name')).toHaveLength(0);
  });

  it('saving sends the design and the wording once, to this site only', async () => {
    startEditing(stateOf());
    const calls = network({ status: 200, body: { ok: true, version: 4 } });
    expect(await saveVersion(TOKEN)).toEqual({ ok: true, version: 4 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.path).toBe(`/api/designs/${TOKEN}`);
    expect(calls[0]!.init.method).toBe('PUT');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ design: design.value, content: content.value });
  });

  it('a save the server refused for its design is shown as the builder shows it, and nothing is saved', async () => {
    startEditing(stateOf({ versions: 4 }));
    step.value = 'review';
    const calls = network({ status: 400, body: { ok: false, error: 'invalid-design', errors: [{ code: 'UNKNOWN_THEME', path: 'theme', message: SERVER }] } });
    expect(await saveVersion(TOKEN)).toEqual({ ok: false, refused: true });
    expect(calls).toHaveLength(1);
    expect(saveFault.value?.errors[0]?.path).toBe('theme');
    expect(step.value).toBe('design');
  });

  it('a save the server refused for its wording is shown on the wording step', async () => {
    startEditing(stateOf({ versions: 4 }));
    step.value = 'review';
    network({ status: 400, body: { ok: false, error: 'invalid-content', issues: [{ sectionId: 'site', path: 'businessName', code: 'BAD_FORMAT', message: SERVER }] } });
    expect(await saveVersion(TOKEN)).toEqual({ ok: false, refused: true });
    expect(step.value).toBe('wording');
  });

  it('says one sentence of its own for any other answer, and nothing is saved again by itself', async () => {
    startEditing(stateOf({ versions: 4 }));
    const answers = [
      [{ status: 404, body: { ok: false, error: 'not-found', message: SERVER } }, /no longer/i],
      [{ status: 429, body: { ok: false, error: 'too-many', message: SERVER } }, /minute/],
      [{ status: 500, body: { ok: false, error: 'unknown', message: SERVER } }, /could not save/i],
      [null, /connection/],
    ] as const;
    for (const [answer, looks] of answers) {
      const calls = answer ? network(answer) : [];
      if (!answer) vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
      const result = await saveVersion(TOKEN);
      expect(result.ok).toBe(false);
      expect(calls.length).toBeLessThanOrEqual(1);
      if (!result.ok && 'sentence' in result) {
        expect(result.sentence).toMatch(looks);
        expect(result.sentence).not.toContain(SERVER);
        expect(result.sentence).not.toContain(TOKEN);
      }
      expect(saveFault.value).toBeUndefined();
    }
  });
});

describe('what the page keeps of a private link', () => {
  const ROOT = process.cwd();
  /** Every source file under a folder of the project, and of its folders below, by path from the root: TypeScript, and the scripts of a client site. */
  const sources = (folder: string): Record<string, string> => {
    const out: Record<string, string> = {};
    const walk = (at: string): void => {
      for (const entry of readdirSync(join(ROOT, at), { withFileTypes: true })) {
        const path = `${at}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.(tsx?|[cm]?js)$/.test(entry.name)) out[path] = readFileSync(join(ROOT, path), 'utf8');
      }
    };
    walk(folder);
    return out;
  };

  it('nothing under src/review writes a log, a store, a request of its own or a message to another window', () => {
    const files = sources('src/review');
    expect(Object.keys(files).map((path) => path.slice('src/review/'.length)).sort()).toEqual(['ApproveDialog.tsx', 'EditPage.tsx', 'ReviewPage.tsx', 'Thread.tsx', 'VersionsList.tsx']);
    for (const [name, source] of Object.entries(files)) {
      for (const forbidden of ['console.', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', '.postMessage(', 'fetch(', 'dangerouslySetInnerHTML', 'innerHTML']) {
        expect(source, `${name} holds "${forbidden}"`).not.toContain(forbidden);
      }
      // The only imports across the folder's edge: the library, the builder's steps and state, and the plan's client.
      expect([...source.matchAll(/from '\.\.\/shared\/(api|preview\/[\w]+)'/g)].map((one) => one[1])).not.toContain('turnstile');
    }
  });

  it('no page of the builder or of the review site sends a message to the preview frame', () => {
    // The whole of src/, folder by folder: the builder, the review page, what they share, the library and its scripts.
    const files = sources('src');
    const folders = [...new Set(Object.keys(files).map((path) => path.split('/').slice(0, 2).join('/')))];
    for (const folder of ['src/builder', 'src/review', 'src/shared', 'src/site', 'src/server']) expect(folders, `the walk reaches ${folder}`).toContain(folder);
    expect(Object.keys(files).length).toBeGreaterThan(100);
    for (const [name, source] of Object.entries(files)) {
      expect(source, `${name} sends a message to a window`).not.toContain('.postMessage(');
    }
  });

  it('the first document of the frame holds no script element and no token', () => {
    const design_ = blankDesign();
    const document = previewDocument({ design: design_, content: ruleExamples(design_) });
    // The frame runs no script (Task 3.8): what the client site's script does at its start is done by the page.
    expect(document.includes('<script')).toBe(false);
    expect(document.includes(TOKEN)).toBe(false);
    expect(document.includes(TOKEN.slice(0, 12))).toBe(false);
  });
});
