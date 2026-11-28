import { describe, expect, it } from 'vitest';
import { createSession, readSession, SESSION_COOKIE, sessionCookie } from '../../src/server/auth/sessions';
import { tokenHash } from '../../src/server/security';

describe('sessions', () => {
  it('round-trips an admin id and the moment the session was issued, and refuses a changed cookie', () => {
    const secret = 'session-secret-session-secret-session-secret';
    const now = Date.now();
    const cookie = createSession('a1', secret, now);
    expect(readSession(cookie, secret)).toEqual({ adminId: 'a1', issuedAt: now });
    expect(readSession(cookie, 'another-secret-another-secret-another')).toBeNull();
    const [id, expiry, sig] = cookie.split('.');
    expect(readSession(`${id}.${Number(expiry) + 1}.${sig}`, secret)).toBeNull();
  });

  it('refuses an expired session and an empty secret', () => {
    const secret = 'session-secret-session-secret-session-secret';
    const old = createSession('a1', secret, Date.now() - 13 * 3600_000);
    expect(readSession(old, secret)).toBeNull();
    expect(readSession(createSession('a1', secret), '')).toBeNull();
  });

  it('names the cookie and sets every protective attribute', () => {
    const header = sessionCookie(createSession('a1', 'session-secret-session-secret-session-secret'));
    expect(header.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(header).toContain(part);
  });

  it('stores only a hash of a one-time link', () => {
    expect(tokenHash('a-link')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('a-link')).not.toContain('a-link');
  });
});
