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
  { name: 'wc_session', purpose: 'Keeps an administrator signed in to the dashboard', lasts: '12 hours', hours: 12 },
];
