import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { invite } from '../../src/admin/api';
import { invitation, MadeLink, type Made } from '../../src/admin/pages/TeamPage';
import { all, decode, labelled, parse, roles, text } from './builder-markup';

/**
 * Issue #253, Task 4.12. The box "Send the link by email" of the team page, read from the markup in Node, as
 * `tests/unit/admin-pages.test.tsx` reads the other pages. With the box ticked the page asks the server to send; it
 * reads `sent` from the answer; the link stays in its read-only field whatever the answer; and the owner's mail program
 * is offered with the link written in when the mail was not sent. What the server does with the request is
 * `tests/unit/server-mail.test.ts`.
 *
 * Nothing may leave this file: the real `fetch` is put away behind a guard for the whole file, and a test puts the
 * server in its place. `afterEach` puts the guard back and checks that nothing tried.
 *
 * Issue #313, items 11 and 12. With the box ticked and the answer saying the mail did not go, the page says so plainly
 * and still offers the owner's mail program: the address, a subject and a body with the link and a sentence, each part
 * encoded once. Before, it said "Made for …", the same as when nothing was asked. And the link stands in a field that
 * wraps: an `<input>` is one line that never wraps, and the link was cut by the right edge of its field at 390px and
 * at 1280px.
 */

const INVITES = '/api/admin/team/invites';
const LINK = 'http://builder.test/admin/accept?token=TOKEN_nobody-can-guess_0123456789_-';
const COUSIN = 'cousin@example.com';

const leaving = globalThis.fetch;
const NETWORK = { attempts: [] as string[] };
beforeAll(() => {
  globalThis.fetch = async (input: string | URL | Request): Promise<Response> => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    NETWORK.attempts.push(address);
    throw new Error('fetch was called by a test that did not stub it. Nothing may leave a test run.');
  };
});
afterAll(() => {
  globalThis.fetch = leaving;
  expect(NETWORK.attempts).toEqual([]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(NETWORK.attempts).toEqual([]);
});

/** The server, replaced for one test: what it is asked is written down, and it answers `answer` to the route of an invitation. */
function server(answer: unknown): { asked: { path: string; method: string; body: unknown }[] } {
  const asked: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (path !== INVITES) {
        NETWORK.attempts.push(path);
        throw new Error('The page asked for another route than the one of an invitation. Nothing may leave a test run.');
      }
      asked.push({ path, method: init?.method ?? 'GET', body: JSON.parse(String(init?.body)) as unknown });
      return new Response(JSON.stringify(answer), { status: 201, headers: { 'content-type': 'application/json' } });
    }),
  );
  return { asked };
}

/** What the page shows of a link it made, as markup. */
const shown = (made: Made): ReturnType<typeof parse> => parse(render(<MadeLink made={made} copied="" onCopy={() => undefined} />));
/** The field that holds the link, and the mail program the page offers, if it does. */
const fieldOf = (root: ReturnType<typeof parse>) => labelled(root, 'Invitation link')[0]!;
/** The link as the field holds it. The field is a text area, which carries its text inside it, not in an attribute. */
const linkIn = (root: ReturnType<typeof parse>): string => text(fieldOf(root));
const mailPrograms = (root: ReturnType<typeof parse>) => all(root, (one) => one.name === 'a');
const SAID = 'The link works once and lasts 24 hours.';
const NOT_SENT = `The email to ${COUSIN} was not sent. Send the link yourself: copy it, or write the email in your mail program. ${SAID}`;

describe('the box "Send the link by email" of the team page', () => {
  it('makes the page ask the server to send when it is ticked, and not when it is unticked, and reads `sent` from the answer', async () => {
    const sent = server({ ok: true, url: LINK, expiresAt: '2026-12-01T17:59:00.000Z', sent: true });
    expect(await invite(COUSIN, true)).toEqual({ ok: true, url: LINK, expiresAt: '2026-12-01T17:59:00.000Z', sent: true });
    expect(sent.asked).toEqual([{ path: INVITES, method: 'POST', body: { email: COUSIN, send: true } }]);
    const notSent = server({ ok: true, url: LINK, expiresAt: '2026-12-01T17:59:00.000Z', sent: false });
    expect(await invite(COUSIN, false)).toMatchObject({ url: LINK, sent: false });
    expect(notSent.asked).toEqual([{ path: INVITES, method: 'POST', body: { email: COUSIN, send: false } }]);
    // Left out, the box is unticked.
    const leftOut = server({ ok: true, url: LINK, expiresAt: '2026-12-01T17:59:00.000Z', sent: false });
    await invite(COUSIN);
    expect(leftOut.asked[0]!.body).toEqual({ email: COUSIN, send: false });
  });

  it('keeps the link, and whether the mail went, as the answer says', () => {
    expect(invitation(COUSIN, { url: LINK, sent: true })).toEqual({ kind: 'invite', email: COUSIN, url: LINK, sent: true });
    // An answer that does not say is one whose mail did not go.
    expect(invitation(COUSIN, { url: LINK })).toEqual({ kind: 'invite', email: COUSIN, url: LINK, sent: false });
    expect(invitation(COUSIN, { url: LINK, sent: false }).sent).toBe(false);
  });

  it('shows the link in its read-only field, says the mail went, and offers no mail program, when the server sent it', () => {
    const root = shown(invitation(COUSIN, { url: LINK, sent: true }));
    expect(linkIn(root)).toBe(LINK);
    expect('readonly' in fieldOf(root).attrs).toBe(true);
    expect(roles(root, 'status').map(text)).toEqual([`Sent by email to ${COUSIN}. ${SAID}`]);
    expect(mailPrograms(root)).toEqual([]);
    expect(text(root)).not.toContain('mail program');
  });

  it('keeps the link in its read-only field, and offers the mail program with the link written in, when the mail was not sent', () => {
    for (const answer of [{ url: LINK, sent: false }, { url: LINK }]) {
      const root = shown(invitation(COUSIN, answer));
      expect(linkIn(root), JSON.stringify(answer)).toBe(LINK);
      expect('readonly' in fieldOf(root).attrs, JSON.stringify(answer)).toBe(true);
      expect(roles(root, 'status').map(text), JSON.stringify(answer)).toEqual([`Made for ${COUSIN}. ${SAID}`]);
    }
    const offered = mailPrograms(shown(invitation(COUSIN, { url: LINK, sent: false })));
    expect(offered).toHaveLength(1);
    expect(text(offered[0]!)).toBe('Write the email in your mail program');
    // As a browser reads the link: the address of the invitation, then the subject, then the body with the link in it.
    const draft = decode(offered[0]!.attrs.href ?? '');
    expect(draft).toMatch(/^mailto:cousin@example\.com\?subject=.*&body=/);
    expect(decodeURIComponent(draft)).toContain(LINK);
  });

  it('says plainly that the email was not sent, and still offers the mail program, when the box was ticked and the server did not send it', () => {
    // The third argument is the box "Send the link by email": the page asked the server to send, and the answer says the mail did not go.
    const asked = invitation(COUSIN, { url: LINK, sent: false }, true);
    expect(asked).toEqual({ kind: 'invite', email: COUSIN, url: LINK, asked: true, sent: false });
    // An answer that does not say is one whose mail did not go.
    expect(invitation(COUSIN, { url: LINK }, true).sent).toBe(false);
    for (const made of [asked, invitation(COUSIN, { url: LINK }, true)]) {
      const root = shown(made);
      expect(linkIn(root)).toBe(LINK);
      expect('readonly' in fieldOf(root).attrs).toBe(true);
      expect(roles(root, 'status').map(text)).toEqual([NOT_SENT]);
      // Not only "Made for …", which is what the page says when nothing was asked.
      expect(text(root)).not.toContain('Made for');
      expect(mailPrograms(root)).toHaveLength(1);
    }
    const offered = mailPrograms(shown(asked));
    expect(text(offered[0]!)).toBe('Write the email in your mail program');
    // As a browser reads the link: the address of the invitation, then a subject and a body with the link and a sentence.
    const href = decode(offered[0]!.attrs.href ?? '');
    const mail = new URL(href);
    expect(`${mail.protocol}${mail.pathname}`).toBe(`mailto:${COUSIN}`);
    expect([...mail.searchParams.keys()]).toEqual(['subject', 'body']);
    expect(mail.searchParams.get('subject')).toBe('Your invitation to the Website Creator panel');
    const body = mail.searchParams.get('body') ?? '';
    expect(body).toContain(LINK);
    expect(body).toContain(SAID);
    // Each part is encoded once: the link stands in the address as its own encoding, whole and not in itself, and no encoding is encoded again.
    expect(href).toContain(encodeURIComponent(LINK));
    expect(href).not.toContain(LINK);
    expect(href).not.toContain('%25');
  });

  it('keeps "Made for …" when nothing was asked, as when the box is unticked or the link is a reset', () => {
    expect(roles(shown(invitation(COUSIN, { url: LINK, sent: false })), 'status').map(text)).toEqual([`Made for ${COUSIN}. ${SAID}`]);
    expect(roles(shown({ kind: 'reset', email: COUSIN, url: LINK }), 'status').map(text)).toEqual([`Made for ${COUSIN}. The link works once and lasts 15 minutes.`]);
    // Asked for, and sent: nothing is said of a mail that did not go.
    expect(roles(shown(invitation(COUSIN, { url: LINK, sent: true }, true)), 'status').map(text)).toEqual([`Sent by email to ${COUSIN}. ${SAID}`]);
    expect(mailPrograms(shown(invitation(COUSIN, { url: LINK, sent: true }, true)))).toEqual([]);
  });

  it('holds the link in a read-only field that wraps, so the whole link can be read and selected', () => {
    const reset: Made = { kind: 'reset', email: COUSIN, url: LINK };
    for (const [made, name] of [
      [invitation(COUSIN, { url: LINK, sent: false }, true), 'Invitation link'],
      [invitation(COUSIN, { url: LINK }), 'Invitation link'],
      [reset, 'Reset link'],
    ] as const) {
      const field = labelled(shown(made), name)[0]!;
      // A text area wraps its text; an `<input>` is one line, and cuts a link that is longer than its field.
      expect(field.name, name).toBe('textarea');
      expect(field.attrs, name).toMatchObject({ id: 'a-made-link', readonly: '' });
      expect(text(field), name).toBe(LINK);
    }
  });
});
