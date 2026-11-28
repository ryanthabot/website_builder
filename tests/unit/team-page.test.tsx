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
const mailPrograms = (root: ReturnType<typeof parse>) => all(root, (one) => one.name === 'a');
const SAID = 'The link works once and lasts 24 hours.';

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
    expect(fieldOf(root).attrs.value).toBe(LINK);
    expect('readonly' in fieldOf(root).attrs).toBe(true);
    expect(roles(root, 'status').map(text)).toEqual([`Sent by email to ${COUSIN}. ${SAID}`]);
    expect(mailPrograms(root)).toEqual([]);
    expect(text(root)).not.toContain('mail program');
  });

  it('keeps the link in its read-only field, and offers the mail program with the link written in, when the mail was not sent', () => {
    for (const answer of [{ url: LINK, sent: false }, { url: LINK }]) {
      const root = shown(invitation(COUSIN, answer));
      expect(fieldOf(root).attrs.value, JSON.stringify(answer)).toBe(LINK);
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
});
