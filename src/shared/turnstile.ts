/**
 * Cloudflare's bot check (Task 3.6). The script is loaded from Cloudflare once for the page. A token is had by
 * rendering the widget in a container and waiting for Cloudflare to call back. A token is good for one request, so it
 * is given to the caller once, and the widget that held it is taken away at once: nothing keeps it. Without a site
 * key, or without the script, no token is had, and nothing that needs one can be sent.
 */

export interface TurnstileApi {
  render(container: HTMLElement, options: {
    sitekey: string;
    callback: (token: string) => void;
    'error-callback'?: () => boolean | void;
    'expired-callback'?: () => void;
  }): string;
  remove(widget: string): void;
  reset(widget?: string): void;
  getResponse(widget?: string): string | undefined;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js';

/** Thrown when no token could be had. The words are the page's own: no token, and nothing of Cloudflare's, is in it. */
export class TurnstileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TurnstileError';
  }
}

const NO_TOKEN = 'The bot check could not be run.';

let siteKey = '';
let loading: Promise<TurnstileApi | undefined> | undefined;

/** The site's key, as `GET /api/config` gave it. Empty, or only spaces: no token can be had. */
export function setTurnstileSiteKey(key: string): void {
  siteKey = key.trim();
}

/** Loads Cloudflare's script once. Answers its object, or nothing when the script cannot be loaded. */
function load(): Promise<TurnstileApi | undefined> {
  return (loading ??= new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => resolve(undefined);
    document.head.appendChild(script);
  }));
}

/**
 * One token from the bot check, rendered in `container` (which should be where the visitor can see it, since the
 * check may ask them something). The token is given once, and the widget is removed before it is: the token is not
 * stored, not read again, and not written anywhere.
 */
export async function turnstileToken(container: HTMLElement): Promise<string> {
  if (siteKey === '') throw new TurnstileError(NO_TOKEN);
  const api = await load();
  if (!api) throw new TurnstileError(NO_TOKEN);
  return new Promise<string>((resolve, reject) => {
    const widget = api.render(container, {
      sitekey: siteKey,
      callback: (token) => {
        api.remove(widget);
        resolve(token);
      },
      // Told not to try again: the visitor tries again, with a new token.
      'error-callback': () => {
        api.remove(widget);
        reject(new TurnstileError(NO_TOKEN));
        return true;
      },
      'expired-callback': () => {
        api.remove(widget);
        reject(new TurnstileError(NO_TOKEN));
      },
    });
  });
}
