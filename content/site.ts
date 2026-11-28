/** The owner's own details and choices. Change a value here and run `npm run pages`. A blank is written [SAMPLE: …]. */

/** What the pages read of the owner's details. `SITE` below is one. */
export interface Site {
  /** The name on the builder. */
  name: string;
  businessName: string;
  contactEmail: string;
  address: string;
  region: string;
  /** The builder's public address, with https:// and no trailing slash. */
  url: string;
  /** False until the owner signs off Stage 5. */
  launchReady: boolean;
  /** The theme and the colour set of the owner's own pages, from the library. */
  theme: string;
  colours: { preset: string };
  /** Statistics tools switched on for the builder. Each one waits for a visitor's yes. */
  tools: { id: string; account: string }[];
}

export const SITE = {
  /** The name on the builder. */
  name: 'Website Creator',
  /** The business, as a person should read it. */
  businessName: '[SAMPLE: the name of the business]',
  /** Where enquiries and requests are sent. */
  contactEmail: '[SAMPLE: the email address]',
  /** Where the business operates, for the legal pages. */
  address: '[SAMPLE: the postal address, or the region]',
  region: '[SAMPLE: the province, state or country]',
  /** The builder's public address, with https:// and no trailing slash. It must be a well-formed address even while it is a stand-in, because the pages are built from it. */
  // [SAMPLE: the address Cloudflare gave the Worker, once it is deployed]
  url: 'https://website-creator.example.workers.dev',
  /** False until the owner signs off Stage 5. While it is false, every page carries noindex and robots.txt allows nothing. */
  launchReady: false,
  /** The theme and the colour set of the owner's own pages, from the library. */
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  /** Statistics tools switched on for the builder. Each one waits for a visitor's yes. None, by default. */
  tools: [] as { id: string; account: string }[],
};
