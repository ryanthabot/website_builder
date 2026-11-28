import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { ApiError, saveDesign, uploadPhoto } from '../../src/shared/api';
import { writeAt, FieldEditor, FormContext, type FieldFault, type FormScope } from '../../src/builder/content/FieldEditor';
import PhotoPicker from '../../src/builder/content/PhotoPicker';
import { newItem } from '../../src/builder/content/ListEditor';
import { dropPhoto, keepPhoto } from '../../src/builder/photos/store';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { ContentStep } from '../../src/builder/pages/ContentStep';
import { DesignStep } from '../../src/builder/pages/DesignStep';
import { PrivateLink, SavedPage } from '../../src/builder/pages/SavedPage';
import { FAULT_ALERT, NO_BOT_CHECK, UNTICKED, SendStep, privateLink, refusalOf, sampleLine, sendSwitch, sentenceFor, forgetRemoved } from '../../src/builder/pages/SendStep';
import { readyToReview } from '../../src/builder/pages/PhotosStep';
import {
  FAULT_MESSAGE, agreed, config, contact, content, design, examples, forgetChangedFaults, marketingOptIn, placeOf, refuse, saved, saveFault, sent, step, contentMessage,
  designMessage,
} from '../../src/builder/state';
import { sampleMarks } from '../../src/site/spec/samples';
import type { DesignError } from '../../src/site/spec/design';
import type { ContentIssue } from '../../src/site/spec/validate';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { all, decode, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The save step of Task 3.6 as tests/e2e/send.spec.ts finds it, read from the markup in Node, and what that spec
 * cannot show on its own: one sentence for every way the server can refuse, a refusal's words being the page's own
 * and never a server's, where each message stands and when it is forgotten, what a private link is, that a list item
 * starts with its defaults, and the bot check's token being had once and kept nowhere.
 */

const KEY = { libraryVersion: 'test', turnstileSiteKey: 'test-site-key', maxPhotos: 30 };
/** A value with a quote and a tag in it, as a visitor may type one. */
const TYPED = '<b>Jo</b> & "friends"';
const SERVER = 'The server wrote this.';

const patched = (current: typeof content.value, where: string, value: unknown): typeof content.value =>
  where.startsWith('site.') ? (writeAt(current, where, value) as typeof current) : { ...current, sections: writeAt(current.sections, where, value) as typeof current.sections };

const page = (): Markup => parse(render(<SendStep />));
const button = (root: Markup, name: string): Markup | undefined => roles(root, 'button').find((one) => named(one) === name);
/** The headings of a page, by level one to six: the reader gives an `h2` no role of its own. */
const headings = (root: Markup): string[] => all(root, (one) => /^h[1-6]$/.test(one.name)).map((one) => named(one));
const named_ = (root: Markup, name: string): Markup | undefined => all(root, (one) => text(one).trim() === name && one.children.every((child) => !text(child).trim()))[0];
const said = (root: Markup, words: string): number => text(root).split(words).length - 1;

beforeEach(() => {
  design.value = blankDesign();
  content.value = ruleExamples(design.value);
  examples.value = content.value;
  config.value = KEY;
  saved.value = undefined;
  sent.value = false;
  saveFault.value = undefined;
  marketingOptIn.value = false;
  agreed.value = false;
  contact.value = { name: '', email: '', phone: '' };
});

describe('the save step, as tests/e2e/send.spec.ts finds it', () => {
  it('has the way to save, the three fields and the two boxes, and the bar will not send until the box is ticked', () => {
    const html = render(<SendStep />);
    const root = parse(html);
    expect('disabled' in button(root, 'Save and get a link')!.attrs).toBe(false);
    // "Send my design" is the bar's action (issue #234): it exists once, and the step publishes how it stands.
    expect(button(root, 'Send my design')).toBeUndefined();
    expect(sendSwitch('', KEY.turnstileSiteKey, false)).toEqual({ label: 'Send my design', disabled: true, describedBy: 'b-send-why' });
    expect(labelled(root, 'Your name', true)[0]!.attrs.value).toBe('');
    expect(labelled(root, 'Your email', true)[0]!.attrs.type).toBe('email');
    expect(labelled(root, 'Your phone')).toHaveLength(1);
    expect(labelled(root, 'Your phone')[0]!.name).toBe('input');
    expect('checked' in labelled(root, 'You may email me news and offers', true)[0]!.attrs).toBe(false);
    // The box for the terms holds two links, so its name is read from mixed content: it is held to the markup as a browser reads it.
    const terms = all(root, (one) => one.name === 'label').find((label) => all(label, (one) => one.name === 'a').length === 2)!;
    expect('checked' in terms.children.find((one) => one.name === 'input')!.attrs).toBe(false);
    expect(html).toContain(
      '<span>I have read the <a href="/privacy/" target="_blank" rel="noopener noreferrer">Privacy policy</a> and the <a href="/terms/" target="_blank" rel="noopener noreferrer">Terms of use</a>.</span>',
    );
    expect(text(root)).toContain(UNTICKED);
    expect(text(root)).not.toContain('switched off');
  });

  it('lets it send once the box is ticked', () => {
    agreed.value = true;
    expect(sendSwitch('', KEY.turnstileSiteKey, true)).toEqual({ label: 'Send my design', disabled: false, describedBy: undefined });
    expect(sendSwitch('send', KEY.turnstileSiteKey, true)).toEqual({ label: 'Sending…', disabled: true, describedBy: undefined });
  });

  it('switches sending and saving off while no bot-check key is configured, and says so once', () => {
    config.value = { ...KEY, turnstileSiteKey: '' };
    agreed.value = true;
    const root = page();
    expect(sendSwitch('', '', true).disabled).toBe(true);
    expect('disabled' in button(root, 'Save and get a link')!.attrs).toBe(true);
    expect(said(root, 'switched off')).toBe(1);
    expect(text(root)).toContain(NO_BOT_CHECK);
    expect(text(root)).not.toContain(UNTICKED);
  });

  it('and the same until the server has answered, so that nothing is sent on a guess', () => {
    config.value = undefined;
    const root = page();
    expect(sendSwitch('', '', true).disabled).toBe(true);
    expect('disabled' in button(root, 'Save and get a link')!.attrs).toBe(true);
    expect(said(root, 'switched off')).toBe(1);
  });

  it('leads to the two pages in a new tab', () => {
    const root = page();
    const link = (name: string): Markup => all(root, (one) => one.name === 'a' && text(one) === name)[0]!;
    expect(link('Privacy policy').attrs).toMatchObject({ href: '/privacy/', target: '_blank' });
    expect(link('Terms of use').attrs).toMatchObject({ href: '/terms/', target: '_blank' });
    expect(link('Privacy policy').attrs.rel).toContain('noopener');
  });

  it('says how many lines still show the example wording', () => {
    const still = sampleMarks(content.value, examples.value!, design.value).length;
    expect(still).toBeGreaterThan(0);
    expect(text(page())).toContain(sampleLine(still));
  });

  it('in one sentence, for one line and for more', () => {
    expect(sampleLine(12)).toBe('12 lines still show our example wording. Keep them and we will go over them with you, or go back and change them.');
    expect(sampleLine(1)).toBe('1 line still shows our example wording. Keep it and we will go over it with you, or go back and change it.');
  });

  it('shows the private link once the design is saved, with a way to copy it', () => {
    saved.value = { id: 'design-1', token: 'a-token_nobody-can-guess' };
    const root = page();
    const [link] = labelled(root, 'Your private link', true);
    expect(link!.name).toBe('input');
    expect('readonly' in link!.attrs).toBe(true);
    expect(link!.attrs.value).toBe('/d/a-token_nobody-can-guess');
    expect(roles(root, 'button').map((one) => named(one))).toContain('Copy link');
  });

  it('shows the page that says the design is sent, and no way to send it again', () => {
    sent.value = true;
    saved.value = { id: 'design-1', token: 'a-token_nobody-can-guess' };
    const root = page();
    expect(headings(root)).toEqual(['Design sent']);
    expect(button(root, 'Send my design')).toBeUndefined();
    expect(button(root, 'Save and get a link')).toBeUndefined();
    expect(labelled(root, 'Your private link', true)).toHaveLength(1);
  });

  it('keeps what the visitor typed as text', () => {
    contact.value = { name: TYPED, email: '', phone: '' };
    const root = page();
    const written = labelled(root, 'Your name', true)[0]!.attrs.value!;
    expect(written).not.toContain('<');
    expect(decode(written)).toBe(TYPED);
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
  });
});

describe('the private link', () => {
  it('is the site\'s own address, then /d/, then the token', () => {
    expect(privateLink('https://example.com', 'a-b_C')).toBe('https://example.com/d/a-b_C');
  });

  it('is on the sent page too', () => {
    saved.value = { id: 'design-1', token: 'a-token_nobody-can-guess' };
    const root = parse(render(<SavedPage />));
    expect(headings(root)).toEqual(['Design sent']);
    expect(labelled(root, 'Your private link', true)[0]!.attrs.value).toBe('/d/a-token_nobody-can-guess');
    expect(roles(parse(render(<PrivateLink />)), 'button').map((one) => named(one))).toEqual(['Copy link']);
  });
});

describe('one sentence for each way the server can refuse', () => {
  const refused = (status: number, code: string): ApiError => new ApiError(status, code, { ok: false, error: code, message: SERVER, token: 'SECRET-TOKEN' });
  const cases: [unknown, 'save' | 'send' | 'photo', RegExp][] = [
    [refused(429, 'too-many'), 'save', /minute/],
    [refused(413, 'too-large'), 'photo', /photo/],
    [refused(413, 'too-large'), 'save', /too large/],
    [refused(409, 'too-many'), 'photo', /most photos/],
    [refused(415, 'wrong-type'), 'photo', /photo/],
    [refused(404, 'not-found'), 'save', /no longer/],
    [refused(403, 'bot'), 'save', /robot/],
    [refused(403, 'bot'), 'send', /robot/],
    [refused(403, 'cross-origin'), 'save', /own page/],
    [refused(400, 'invalid-json'), 'save', /try again/],
    [refused(400, 'not-agreed'), 'send', /Tick the box/],
    [refused(500, 'unknown'), 'save', /could not/],
    [new TypeError('Failed to fetch'), 'save', /connection/],
    [new TypeError('Failed to fetch'), 'send', /connection/],
  ];

  it.each(cases)('%# is said in one sentence, with the code\'s own words', (error, doing, words) => {
    const sentence = sentenceFor(error, doing);
    expect(sentence).toMatch(words);
    expect(sentence).toMatch(/^[A-Z]/);
    expect(sentence.endsWith('.')).toBe(true);
    expect(sentence.slice(0, -1).includes('.')).toBe(false);
  });

  it.each(cases)('%# never shows what the server wrote, nor a token', (error, doing) => {
    const sentence = sentenceFor(error, doing);
    expect(sentence).not.toContain(SERVER);
    expect(sentence).not.toContain('SECRET-TOKEN');
  });

  it('says nothing was lost, where nothing was', () => {
    expect(sentenceFor(refused(500, 'unknown'), 'save')).toContain('nothing you typed is lost');
    expect(sentenceFor(new TypeError('Failed to fetch'), 'send')).toContain('nothing you typed is lost');
  });

  it('a refusal of the design or of the wording is not a sentence but a message at each place', () => {
    expect(refusalOf(refused(400, 'invalid-design'))).toBeUndefined();
    const errors: DesignError[] = [{ code: 'UNKNOWN_THEME', path: 'theme', message: SERVER }];
    const issues: ContentIssue[] = [{ sectionId: 'site', path: 'phone', code: 'EXAMPLE_FACT', message: SERVER }];
    expect(refusalOf(new ApiError(400, 'invalid-design', { ok: false, error: 'invalid-design', errors }))).toEqual({ errors, issues: [], doing: 'save' });
    expect(refusalOf(new ApiError(400, 'invalid-content', { ok: false, error: 'invalid-content', issues }))).toEqual({ errors: [], issues, doing: 'save' });
    expect(refusalOf(new ApiError(400, 'wording-incomplete', { ok: false, error: 'wording-incomplete', issues }))).toEqual({ errors: [], issues, doing: 'send' });
    expect(refusalOf(new TypeError('Failed to fetch'))).toBeUndefined();
  });
});

// The photo store of the whole service takes so much a day (PR #218). When the day has spent it, a photo is refused
// with 429 `too-many` and `Retry-After`: the seconds to the next day in UTC. That is the only 429 the server sends the
// header with, so it is how the page tells the day's budget from the limit of a minute (issue #226, rule 6).
describe('a day of the photo store that is spent: 429 with Retry-After', () => {
  const TOKEN = 'a-token_nobody-can-guess';
  const answer = (status: number, headers: Record<string, string> = {}): void => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'too-many', message: SERVER }), { status, headers: { 'content-type': 'application/json', ...headers } })));
  };

  afterEach(() => vi.unstubAllGlobals());

  it('is told from the limit of a minute by Retry-After, which the client keeps as a number of seconds', async () => {
    answer(429, { 'retry-after': '3600' });
    const spent = (await uploadPhoto(TOKEN, 'photo-1', 'thumb', new Blob(), 320, 240).catch((error: unknown) => error)) as ApiError;
    expect(spent).toBeInstanceOf(ApiError);
    expect([spent.status, spent.code, spent.retryAfter]).toEqual([429, 'too-many', 3600]);
    answer(429);
    const limited = (await uploadPhoto(TOKEN, 'photo-1', 'thumb', new Blob(), 320, 240).catch((error: unknown) => error)) as ApiError;
    expect([limited.status, limited.code, limited.retryAfter]).toEqual([429, 'too-many', undefined]);
    // A save and a send are answered on the same way: the header is read wherever the server may send it.
    answer(429, { 'retry-after': '59' });
    const saved = (await saveDesign(TOKEN, { design: design.value, content: content.value }).catch((error: unknown) => error)) as ApiError;
    expect(saved.retryAfter).toBe(59);
    // A header that is no number keeps nothing.
    answer(429, { 'retry-after': 'soon' });
    const odd = (await saveDesign(TOKEN, { design: design.value, content: content.value }).catch((error: unknown) => error)) as ApiError;
    expect(odd.retryAfter).toBeUndefined();
  });

  it('says that no more photos can go today, in one sentence of the page\'s own', () => {
    const spent = new ApiError(429, 'too-many', { ok: false, error: 'too-many', message: SERVER, 'retry-after': '3600' });
    spent.retryAfter = 3600;
    const sentence = sentenceFor(spent, 'photo');
    expect(sentence).toMatch(/tomorrow/);
    expect(sentence).toMatch(/^[A-Z]/);
    expect(sentence.endsWith('.')).toBe(true);
    expect(sentence.slice(0, -1).includes('.')).toBe(false);
    expect(sentence).not.toContain(SERVER);
    expect(sentence).not.toContain(TOKEN);
    // A 429 with no Retry-After is the limit of a minute, as before. A save is never the day's budget: that refuses a photo alone.
    expect(sentenceFor(new ApiError(429, 'too-many'), 'photo')).toMatch(/minute/);
    expect(sentenceFor(spent, 'save')).toMatch(/minute/);
    expect(sentenceFor(spent, 'send')).toMatch(/minute/);
  });
});

// A design the server removed: an unsent draft is deleted after its days (Task 4.2), and the browser's own copy was kept
// as long. The next save answers 404. The page forgets its token, keeps every word, and the same button then saves the
// design as a new one (issue #226, rule 6). That last step is held in a browser, by tests/e2e/phone.spec.ts.
describe('a design the server no longer holds', () => {
  const TOKEN = 'a-token_nobody-can-guess';
  const KEPT = { id: 'design-1', token: TOKEN };

  it('is forgotten with its token, and nothing else changes: every word stays where it was typed', () => {
    saved.value = KEPT;
    contact.value = { name: 'Jo', email: 'jo@example.com', phone: '' };
    const [wording, page, typed] = [content.value, design.value, contact.value];
    expect(forgetRemoved(new ApiError(404, 'not-found', { message: SERVER }))).toBe(true);
    expect(saved.value).toBeUndefined();
    expect(content.value).toBe(wording);
    expect(design.value).toBe(page);
    expect(contact.value).toBe(typed);
    // And what the page says is one sentence of its own, which tells what to do next.
    const sentence = sentenceFor(new ApiError(404, 'not-found'), 'save');
    expect(sentence).toBe('This design is no longer on our server, so press the same button to save it again as a new one: nothing you typed is lost.');
    expect(sentence).not.toContain(TOKEN);
    expect(sentence).not.toContain(SERVER);
  });

  it('is told from any other answer, and from a 404 on a design that was never saved', () => {
    saved.value = KEPT;
    for (const error of [new ApiError(500, 'unknown'), new ApiError(401, 'not-signed-in'), new ApiError(429, 'too-many'), new ApiError(413, 'too-large'), new TypeError('Failed to fetch')]) {
      expect(forgetRemoved(error), String((error as Error).message)).toBe(false);
      expect(saved.value).toEqual(KEPT);
    }
    saved.value = undefined;
    expect(forgetRemoved(new ApiError(404, 'not-found'))).toBe(false);
    expect(saved.value).toBeUndefined();
  });
});

describe('the words at a place are the page\'s own', () => {
  it('what its own check says of that place, and where that says nothing, one sentence', () => {
    expect(designMessage('theme')).toBe(FAULT_MESSAGE);
    // A phone number is not needed: of a place with nothing in it the check says nothing.
    expect(contentMessage('site', 'phone')).toBe(FAULT_MESSAGE);
    // And where the check says something, it is the visitor's own missing answer.
    expect(contentMessage('site', 'businessName')).toBe('Business name is needed.');
    content.value = patched(content.value, 'site.phone', 'Your phone number');
    content.value = patched(content.value, 'site.email', 'not-an-address');
    expect(contentMessage('site', 'phone')).toBe('Phone still shows the hint. Type the real one, or leave it empty.');
    expect(contentMessage('site', 'email')).toBe('Email is one email address.');
  });

  it('a section\'s place is its number, whatever follows', () => {
    expect(placeOf('sections.2.layout')).toBe('sections.2');
    expect(placeOf('sections.7')).toBe('sections.7');
    expect(placeOf('theme')).toBe('theme');
    expect(placeOf('colours.preset')).toBe('colours');
  });
});

describe('a save refused for its wording', () => {
  const issues: ContentIssue[] = [
    { sectionId: 'site', path: 'phone', code: 'EXAMPLE_FACT', message: SERVER },
    { sectionId: 'site', path: 'email', code: 'BAD_FORMAT', message: SERVER },
  ];

  beforeEach(() => {
    content.value = patched(patched(content.value, 'site.phone', 'Your phone number'), 'site.email', 'not-an-address');
    refuse({ errors: [], issues, doing: 'save' });
  });

  it('shows the wording step, with one line at the top and each issue at its field, and never the server\'s words', () => {
    expect(step.value).toBe('wording');
    const root = parse(render(<ContentStep />));
    const alerts = roles(root, 'alert');
    expect(alerts).toHaveLength(1);
    expect(text(alerts[0]!)).toBe(FAULT_ALERT.save);
    const fields: [string, string, string][] = [['Phone', 'phone', 'Phone still shows the hint. Type the real one, or leave it empty.'], ['Email', 'email', 'Email is one email address.']];
    for (const [label, path, message] of fields) {
      const field = labelled(root, label, true)[0]!;
      expect(field.attrs['aria-invalid']).toBe('true');
      expect(field.attrs['aria-describedby']).toContain(`b-fault-f-site-${path}`);
      expect(text(named_(root, message)!)).toBe(message);
    }
    expect(text(root)).not.toContain(SERVER);
    expect(labelled(root, 'Business name', true)[0]!.attrs['aria-invalid']).toBeUndefined();
  });

  it('forgets a message once its place has changed, and the whole refusal when nothing is left', () => {
    content.value = patched(content.value, 'site.phone', '');
    forgetChangedFaults();
    expect(saveFault.value!.issues).toEqual([issues[1]]);
    content.value = patched(content.value, 'site.email', 'jo@example.com');
    forgetChangedFaults();
    expect(saveFault.value).toBeUndefined();
  });
});

describe('a save refused for its design', () => {
  const errors: DesignError[] = [
    { code: 'UNKNOWN_THEME', path: 'theme', message: SERVER },
    { code: 'BAD_LAYOUT', path: 'sections.2.layout', message: SERVER },
  ];

  beforeEach(() => refuse({ errors, issues: [], doing: 'send' }));

  it('shows the design step, with one line at the top and each error at its control, and never the server\'s words', () => {
    expect(step.value).toBe('design');
    expect(FAULT_ALERT.send).toBe('We could not send your design. Nothing you typed is lost.');
    const root = parse(render(<DesignStep />));
    const alerts = roles(root, 'alert');
    expect(alerts).toHaveLength(1);
    expect(text(alerts[0]!)).toBe(FAULT_ALERT.send);
    const theme = button(root, 'Theme: Sunlit')!;
    expect(theme.attrs['aria-invalid']).toBe('true');
    expect(theme.attrs['aria-describedby']).toBe('b-fault-theme');
    expect(theme.attrs['data-fault']).toBe('theme');
    const bar = roles(root, 'group').find((one) => named(one) === 'FAQ section')!;
    expect(bar.attrs['aria-describedby']).toBe('b-fault-sections-2');
    expect(bar.attrs.tabindex).toBe('-1');
    expect(text(root)).toContain('Change this and try again.');
    expect(text(root)).not.toContain(SERVER);
    expect(roles(root, 'group').find((one) => named(one) === 'Hero section')!.attrs['aria-describedby']).toBeUndefined();
  });

  it('forgets the message once the theme has changed', () => {
    design.value = { ...design.value, theme: 'bold' };
    forgetChangedFaults();
    expect(saveFault.value!.errors).toEqual([errors[1]]);
    design.value = { ...design.value, sections: design.value.sections.map((section) => (section.id === 'faq' ? { ...section, layout: 2 } : section)) };
    forgetChangedFaults();
    expect(saveFault.value).toBeUndefined();
  });
});

describe('a message at every kind of field', () => {
  const fault: FieldFault = { id: 'the-fault', text: FAULT_MESSAGE };
  /** One field, drawn with a message at it, as the wording step draws it. */
  const drawn = (rule: FieldRule, value: unknown): Markup => {
    const scope: FormScope = { onPatch: () => undefined, examples: {}, design: design.value, site: content.value.site, key: 'site', faults: { [rule.path]: fault } };
    return parse(render(<FormContext.Provider value={scope}><FieldEditor rule={rule} path={rule.path} value={value} /></FormContext.Provider>)).children[0]!;
  };
  const marked = (root: Markup, name: string): number => all(root, (one) => one.name === name && one.attrs['aria-invalid'] === 'true').length;
  const described = (root: Markup): number => all(root, (one) => (one.attrs['aria-describedby'] ?? '').split(' ').includes('the-fault')).length;
  const inputs = (root: Markup, type: string): Markup[] => all(root, (one) => one.name === 'input' && one.attrs.type === type);

  it('lands on what can be typed in or chosen, and never on a switch: a button, a price, an icon', () => {
    const button: FieldRule = { path: 'primaryButton', kind: 'interface', type: 'button', label: 'Main button', example: 'Get a quote', required: true };
    const field = drawn(button, { label: 'Get a quote', target: '#hero' });
    expect(field.attrs['data-field']).toBe('primaryButton');
    expect([marked(field, 'input'), marked(field, 'select'), described(field)]).toEqual([1, 1, 2]);
    const price: FieldRule = { path: 'price', kind: 'fact', type: 'price', label: 'Price' };
    const priced = drawn(price, { kind: 'range', low: '1', high: 'x' });
    expect(priced.attrs['data-field']).toBe('price');
    expect([marked(priced, 'input'), inputs(priced, 'radio').length, described(priced)]).toEqual([2, 4, 2]);
    expect(inputs(priced, 'radio').filter((one) => 'aria-invalid' in one.attrs)).toHaveLength(0);
    const icon: FieldRule = { path: 'icon', kind: 'interface', type: 'icon', label: 'Icon', example: 'check' };
    const iconned = drawn(icon, 'check');
    const group = all(iconned, (one) => one.attrs.role === 'radiogroup')[0]!;
    expect([group.attrs['aria-invalid'], group.attrs['aria-describedby'], iconned.attrs['data-field']]).toEqual(['true', 'the-fault', 'icon']);
    expect(inputs(iconned, 'radio').filter((one) => 'aria-invalid' in one.attrs)).toHaveLength(0);
  });

  it('lands on a switch itself', () => {
    const flag: FieldRule = { path: 'showPhone', kind: 'interface', type: 'boolean', label: 'Show the phone number', example: 'true' };
    const flagged = drawn(flag, true);
    expect([marked(flagged, 'input'), described(flagged), flagged.attrs['data-field']]).toEqual([1, 1, 'showPhone']);
  });

  it('lands on the way to add a photo, and on its description once there is one', () => {
    const none = parse(render(<PhotoPicker label="Photo" value={undefined} onChange={() => undefined} path="photo" fault={fault} />)).children[0]!;
    expect([none.attrs['data-field'], marked(none, 'input'), described(none)]).toEqual(['photo', 1, 1]);
    const id = keepPhoto({ blob: new Blob(['x']), thumb: new Blob(['t']), width: 100, height: 80, bytes: 1 });
    try {
      const some = parse(render(<PhotoPicker label="Photo" value={{ photoId: id, alt: '' }} onChange={() => undefined} path="photo" fault={fault} />)).children[0]!;
      expect([marked(some, 'input'), described(some)]).toEqual([1, 1]);
      expect(labelled(some, 'Photo description', true)[0]!.attrs['aria-invalid']).toBe('true');
    } finally {
      dropPhoto(id);
    }
  });
});

describe('the wording step will not go on with a wording its own check refuses', () => {
  it('which is why the browser spec writes its two refused values at the review step: typed on the wording step, they switch the way off', () => {
    let wording = patched(content.value, 'site.businessName', 'Northside Café');
    wording = patched(wording, 'site.phone', 'Your phone number');
    wording = patched(wording, 'site.email', 'not-an-address');
    [['Do you deliver?', 'Yes, within 5 km.'], ['Are you open on Sunday?', 'Yes, from 9.'], ['Can I book ahead?', 'Yes, by phone.']].forEach(([question, answer], at) => {
      wording = patched(wording, `faq.items.${at}.question`, question);
      wording = patched(wording, `faq.items.${at}.answer`, answer);
    });
    content.value = wording;
    expect(validateContent(wording, design.value).map((issue) => issue.code)).toEqual(['EXAMPLE_FACT', 'BAD_FORMAT']);
    expect(readyToReview(content.value, design.value)).toBe(false);
  });
});

describe('a new item of a list', () => {
  it('starts with the default of its target field, so nothing typed is lost', () => {
    const item = newItem(SECTION_RULES.footer.fields, 'links', blankDesign()) as { label: string; target: string };
    expect(item).toEqual({ label: 'Services', target: '#hero' });
    const wording = patched(content.value, 'footer.links.0', item);
    expect(validateContent(wording, design.value).filter((issue) => issue.path.startsWith('links'))).toEqual([]);
  });

  it('and of its button field', () => {
    const item = newItem(SECTION_RULES.pricing.fields, 'plans', blankDesign()) as { cta: { label: string; target: string } };
    expect(item.cta).toEqual({ label: 'Choose', target: '#hero' });
  });
});

describe('the bot check', () => {
  const URL_ = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  interface Options {
    sitekey: string;
    callback: (token: string) => void;
    'error-callback'?: () => boolean | void;
  }

  /** The page as the module needs it: a place for the script, and Cloudflare's object on the window. */
  function fakePage(render: (container: unknown, options: Options) => string) {
    const api = { render: vi.fn(render), remove: vi.fn(), reset: vi.fn(), getResponse: vi.fn() };
    const scripts: { src: string; onload?: () => void; onerror?: () => void }[] = [];
    vi.stubGlobal('window', { turnstile: api });
    vi.stubGlobal('document', { createElement: () => ({ src: '' }), head: { appendChild: (script: (typeof scripts)[number]) => void scripts.push(script) } });
    return { api, scripts };
  }

  const load = async (): Promise<typeof import('../../src/shared/turnstile')> => {
    vi.resetModules();
    return import('../../src/shared/turnstile');
  };

  const container = {} as HTMLElement;

  afterEach(() => vi.unstubAllGlobals());

  it('loads Cloudflare\'s script, renders the widget with the site key, gives the token when Cloudflare calls back, and takes the widget away', async () => {
    const { setTurnstileSiteKey, turnstileToken } = await load();
    const { api, scripts } = fakePage((_container, options) => {
      setTimeout(() => options.callback('a-token'), 0);
      return 'widget-1';
    });
    setTurnstileSiteKey('site-key');
    const pending = turnstileToken(container);
    expect(scripts[0]!.src).toBe(URL_);
    scripts[0]!.onload?.();
    await expect(pending).resolves.toBe('a-token');
    expect(api.render).toHaveBeenCalledTimes(1);
    expect(api.render).toHaveBeenCalledWith(container, expect.objectContaining({ sitekey: 'site-key' }));
    expect(api.remove).toHaveBeenCalledWith('widget-1');
    expect(api.getResponse).not.toHaveBeenCalled();
  });

  it('refuses without a key, and renders nothing', async () => {
    const { setTurnstileSiteKey, turnstileToken } = await load();
    const { api } = fakePage(() => 'widget-1');
    setTurnstileSiteKey('  ');
    await expect(turnstileToken(container)).rejects.toThrow();
    expect(api.render).not.toHaveBeenCalled();
  });

  it('refuses when the script cannot be loaded, and renders nothing', async () => {
    const { setTurnstileSiteKey, turnstileToken } = await load();
    const { api, scripts } = fakePage(() => 'widget-1');
    setTurnstileSiteKey('site-key');
    const pending = turnstileToken(container);
    scripts[0]!.onerror?.();
    await expect(pending).rejects.toThrow();
    expect(api.render).not.toHaveBeenCalled();
  });

  it('refuses when the check fails, and takes the widget away', async () => {
    const { setTurnstileSiteKey, turnstileToken } = await load();
    const { api, scripts } = fakePage((_container, options) => {
      setTimeout(() => options['error-callback']?.(), 0);
      return 'widget-1';
    });
    setTurnstileSiteKey('site-key');
    const pending = turnstileToken(container);
    scripts[0]!.onload?.();
    await expect(pending).rejects.toThrow();
    expect(api.remove).toHaveBeenCalledWith('widget-1');
  });

  it('loads the script once, and gives a new token each time', async () => {
    const { setTurnstileSiteKey, turnstileToken } = await load();
    let made = 0;
    const { scripts } = fakePage((_container, options) => {
      const token = `token-${++made}`;
      setTimeout(() => options.callback(token), 0);
      return token;
    });
    setTurnstileSiteKey('site-key');
    const first = turnstileToken(container);
    scripts[0]!.onload?.();
    const second = turnstileToken(container);
    await expect(first).resolves.toBe('token-1');
    await expect(second).resolves.toBe('token-2');
    expect(scripts).toHaveLength(1);
  });
});
