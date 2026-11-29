import { describe, expect, it } from 'vitest';
import { createSession, readSession, SESSION_COOKIE, sessionCookie } from '../../src/server/auth/sessions';
import { tokenHash } from '../../src/server/security';

describe('sessions', () => {
  it('round-trips an admin id and the value of the way in the session was issued under, and refuses a changed cookie', () => {
    const secret = 'session-secret-session-secret-session-secret';
    const now = Date.now();
    const wayIn = now - 60_000;
    const cookie = createSession('a1', secret, wayIn, now);
    expect(readSession(cookie, secret)).toEqual({ adminId: 'a1', wayIn });
    expect(readSession(cookie, 'another-secret-another-secret-another')).toBeNull();
    const [id, expiry, carried, sig] = cookie.split('.');
    expect(readSession(`${id}.${Number(expiry) + 1}.${carried}.${sig}`, secret)).toBeNull();
    // The value of the way in is signed with the rest: one changed by hand is nobody's.
    expect(readSession(`${id}.${expiry}.${Number(carried) + 1}.${sig}`, secret)).toBeNull();
    // A cookie of three parts, as sessions were written before issue #274, is nobody's.
    expect(readSession(`${id}.${expiry}.${sig}`, secret)).toBeNull();
  });

  it('refuses an expired session and an empty secret', () => {
    const secret = 'session-secret-session-secret-session-secret';
    const old = createSession('a1', secret, 0, Date.now() - 13 * 3600_000);
    expect(readSession(old, secret)).toBeNull();
    expect(readSession(createSession('a1', secret, 0), '')).toBeNull();
  });

  it('names the cookie and sets every protective attribute', () => {
    const header = sessionCookie(createSession('a1', 'session-secret-session-secret-session-secret', 0));
    expect(header.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(header).toContain(part);
  });

  it('stores only a hash of a one-time link', () => {
    expect(tokenHash('a-link')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('a-link')).not.toContain('a-link');
  });
});
