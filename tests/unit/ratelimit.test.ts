import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkRate, rateKey } from '../../src/server/ratelimit';

function limiter(limit: number) {
  let count = 0;
  return {
    binding: { limit: async () => ({ success: ++count <= limit }) },
    calls: () => count,
  };
}

describe('checkRate', () => {
  it('lets the first five through and refuses the sixth', async () => {
    const { binding, calls } = limiter(5);
    const env = { SUBMIT_LIMITER: binding } as never;
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) results.push(await checkRate(env, 'SUBMIT_LIMITER', 'submit:1.2.3.4'));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(calls()).toBe(6);
  });

  it('refuses when the limiter itself fails, and never lets a request through unchecked', async () => {
    const env = { SUBMIT_LIMITER: { limit: async () => { throw new Error('down'); } }, DB: undefined } as never;
    expect(await checkRate(env, 'SUBMIT_LIMITER', 'x')).toBe(false);
  });

  it('counts in the database when the binding is missing, and says so once', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const env = () => ({ LOGIN_LIMITER: undefined, DB: store.d1, SESSION_SECRET: 'a-local-secret' }) as never;
      const results: boolean[] = [];
      for (let i = 0; i < 6; i++) results.push(await checkRate(env(), 'LOGIN_LIMITER', 'login:203.0.113.7'));
      expect(results).toEqual([true, true, true, true, true, false]);
      expect(log.mock.calls).toHaveLength(1);
      // The database holds no address: a row is named by a signature that needs the secret, never by the key itself.
      const names = [...store.rateCounts.keys()];
      expect(names).toHaveLength(1);
      expect(names[0]).toMatch(/^[0-9a-f]{64}$/);
      expect(names.join(' ')).not.toContain('203.0.113.7');
      expect(store.rateCounts.get(names[0]!)?.hits).toBe(6);
    } finally {
      log.mockRestore();
    }
  });

  it('refuses when the binding is missing and there is no secret to count under, or no database', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await checkRate({ LOGIN_LIMITER: undefined, DB: store.d1 } as never, 'LOGIN_LIMITER', 'login:203.0.113.7')).toBe(false);
      expect(await checkRate({ LOGIN_LIMITER: undefined } as never, 'LOGIN_LIMITER', 'login:203.0.113.7')).toBe(false);
      expect(await checkRate({ LOGIN_LIMITER: undefined, DB: { prepare: () => { throw new Error('no table'); } }, SESSION_SECRET: 'a-local-secret' } as never, 'LOGIN_LIMITER', 'x')).toBe(false);
      expect(store.rateCounts.size).toBe(0);
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });

  it('counts in the table the migration makes, and makes no table of its own', () => {
    const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    expect(read('migrations/0001_init.sql')).toContain('CREATE TABLE rate_counts (');
    expect(read('src/server/ratelimit.ts')).not.toContain('CREATE TABLE');
  });
});

describe('rateKey', () => {
  const request = (headers: Record<string, string> = {}) => new Request('http://builder.test/api/designs', { headers });
  const ADDRESS = { 'cf-connecting-ip': '203.0.113.7' };

  it('is the name and the address', () => {
    expect(rateKey(request(ADDRESS), { ENV: 'production' }, 'submit')).toBe('submit:203.0.113.7');
    expect(rateKey(request(), { ENV: 'production' }, 'login')).toBe('login:unknown');
  });

  it('lets a test name its own key only while ENV is exactly development', () => {
    const test = { ...ADDRESS, 'x-test-rate-key': 'test-key-1' };
    expect(rateKey(request(test), { ENV: 'development' }, 'submit')).toBe('submit:test-key-1');
    // Everywhere else the header is ignored: a visitor could not else pick a fresh limit with every request.
    for (const ENV of ['production', 'Development', 'development ', ' dev', '']) expect(rateKey(request(test), { ENV }, 'submit'), JSON.stringify(ENV)).toBe('submit:203.0.113.7');
    expect(rateKey(request(test), {} as never, 'submit')).toBe('submit:203.0.113.7');
    // An empty header is no key.
    expect(rateKey(request({ ...ADDRESS, 'x-test-rate-key': '' }), { ENV: 'development' }, 'submit')).toBe('submit:203.0.113.7');
  });
});

/** A stand-in for the local database that knows the three statements of the fallback counter. */
function localDatabase() {
  const rateCounts = new Map<string, { minute: number; hits: number }>();
  const d1 = {
    prepare: (sql: string) => {
      // A statement that holds its own parameters, as D1's does.
      const statement = (params: unknown[]) => ({
        bind: (...more: unknown[]) => statement(more),
        first: async () => {
          if (!sql.startsWith('INSERT INTO rate_counts')) throw new Error(`The stand-in does not know this statement: ${sql}`);
          const [key, minute] = params as [string, number];
          const row = rateCounts.get(key) ?? { minute, hits: 0 };
          row.hits++;
          rateCounts.set(key, row);
          return { hits: row.hits };
        },
        run: async () => {
          if (!sql.startsWith('DELETE FROM rate_counts')) throw new Error(`The stand-in does not know this statement: ${sql}`);
          const before = rateCounts.size;
          for (const [key, row] of rateCounts) if (row.minute < Number(params[0])) rateCounts.delete(key);
          return { meta: { changes: before - rateCounts.size } };
        },
      });
      return statement([]);
    },
  };
  return { d1, rateCounts };
}
