import type { Page } from '@playwright/test';

/** Replaces Cloudflare's script with a double that always passes, so tests need no network. */
export async function stubTurnstile(page: Page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.turnstile = {
        render(el, opts) { setTimeout(() => opts.callback('XXXX.DUMMY.TOKEN.XXXX'), 20); return 'stub-1'; },
        reset() {}, remove() {}, getResponse() { return 'XXXX.DUMMY.TOKEN.XXXX'; },
      };`,
    }),
  );
}
