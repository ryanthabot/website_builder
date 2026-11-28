/** One row of an answer of the database, read by the name of its column. */
export type Row = Record<string, unknown>;

/** The database, as the routes use it: a statement with its parameters bound in order, never pasted into the SQL. */
export interface Db {
  /** The first row a statement gives, or null when it gives none. */
  one(sql: string, ...params: unknown[]): Promise<Row | null>;
  /** Every row a statement gives. */
  all(sql: string, ...params: unknown[]): Promise<Row[]>;
}

/** `env.DB` (D1) behind `one` and `all`. It holds no address and no tracking data (Appendix I). */
export function db(env: Pick<Env, 'DB'>): Db {
  return {
    async one(sql: string, ...params: unknown[]): Promise<Row | null> {
      return (await env.DB.prepare(sql).bind(...params).first<Row>()) ?? null;
    },
    async all(sql: string, ...params: unknown[]): Promise<Row[]> {
      return (await env.DB.prepare(sql).bind(...params).all<Row>()).results;
    },
  };
}
