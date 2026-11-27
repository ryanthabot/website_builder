export interface ConsentTool {
  id: string;
  /** The name shown in the banner and in the Cookie policy. */
  name: string;
  /** What the tool keeps on the visitor's device, in one sentence, for the Cookie policy. */
  stores: string;
  /** The server the tool's script comes from. The security policy allows it. */
  scriptOrigin: string;
  /** The server the tool sends what it learned to. The security policy allows it. */
  connectOrigin?: string;
  /** The script, once the visitor has said yes. "{{id}}" becomes the owner's account or site ID. */
  script: { src: string; attrs?: Record<string, string> };
}

/**
 * Every tool a site can switch on. Each one needs the visitor's yes, including these two,
 * which set no cookie: each one still learns something about what a visitor does.
 * A tool is one script from another server. A page's security policy allows exactly one inline script,
 * so a tool that needs more code than that cannot be added without changing that policy.
 */
export const CONSENT_TOOLS: Record<string, ConsentTool> = {
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare Web Analytics',
    stores: 'No cookie. It counts visits, and it sends each page view to Cloudflare.',
    scriptOrigin: 'https://static.cloudflareinsights.com',
    connectOrigin: 'https://cloudflareinsights.com',
    script: { src: 'https://static.cloudflareinsights.com/beacon.min.js', attrs: { defer: '', 'data-cf-beacon': '{"token": "{{id}}"}' } },
  },
  plausible: {
    id: 'plausible',
    name: 'Plausible',
    stores: 'No cookie. It counts visits, and it sends each page view to Plausible.',
    scriptOrigin: 'https://plausible.io',
    connectOrigin: 'https://plausible.io',
    script: { src: 'https://plausible.io/js/script.js', attrs: { defer: '', 'data-domain': '{{id}}' } },
  },
};
