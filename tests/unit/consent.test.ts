import { describe, expect, it } from 'vitest';
import { consentBanner, heldScripts } from '../../src/site/consent/banner';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';

const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };

describe('the cookie banner', () => {
  it('names the tool and gives Accept and Reject the same markup apart from their names', () => {
    const html = consentBanner([cloudflare], { policyUrl: 'cookies/' });
    expect(html).toContain('Cloudflare Web Analytics');
    expect(html).toContain('href="cookies/"');
    expect(html).toMatch(/tabindex="-1" hidden>/);
    const buttons = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.replace(/accept/gi, 'x')).toBe(buttons[1]!.replace(/reject/gi, 'x'));
  });

  it('is open on the Cookie policy page, and needs no link to itself', () => {
    const html = consentBanner([cloudflare], { open: true });
    expect(html).toContain('data-consent-always');
    expect(html).not.toMatch(/tabindex="-1" hidden>/);
    expect(html).not.toContain('<a ');
  });

  it('holds a tool as a script the browser will not run', () => {
    const html = heldScripts([cloudflare]);
    expect(html).toContain('type="text/plain"');
    expect(html).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(html).toContain('data-cf-beacon="{&quot;token&quot;: &quot;abc123&quot;}"');
    expect(html).not.toContain('{{');
  });

  it('refuses a tool that is not on the list', () => {
    expect(() => heldScripts([{ ...cloudflare, id: 'ga4' }])).toThrow(/not a tool/);
  });
});
