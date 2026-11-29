// src/shared/cookies.ts
/** Every cookie the builder sets. The Cookie policy page is written from this list. */
export interface ServerCookie {
  name: string;
  purpose: string;
  /** For a person: "12 hours". */
  lasts: string;
  /** The same time, for the code that sets the cookie. */
  hours: number;
}

export const SERVER_COOKIES: readonly ServerCookie[] = [
  // The name over HTTPS, where the Worker runs: the `__Host-` prefix asks for `Secure`, `Path=/` and no `Domain`. Over HTTP, as the local dev runtime is, the server sets the same cookie without the prefix (issue #309).
  { name: '__Host-wc_session', purpose: 'Keeps an administrator signed in to the dashboard', lasts: '12 hours', hours: 12 },
];
