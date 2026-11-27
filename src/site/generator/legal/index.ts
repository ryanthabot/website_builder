import { legalPages, legalTitle } from './pages';

export interface LegalPage {
  /** The folder and the address: "privacy" is at /privacy/. */
  slug: string;
  title: string;
  /** What the footer link says. */
  navLabel: string;
  /** The page's description for a search engine: 70 to 160 characters. */
  description: string;
}

/** The four legal pages a client site ships with. The footer and the sitemap use this order. */
export const LEGAL_PAGES: readonly LegalPage[] = [
  { slug: 'privacy', title: 'Privacy policy', navLabel: 'Privacy', description: 'What this website asks you for, why it asks, where it goes, and how to have it deleted.' },
  { slug: 'terms', title: 'Terms of use', navLabel: 'Terms', description: 'The rules for using this website, and what its owner is and is not responsible for.' },
  { slug: 'cookies', title: 'Cookie policy', navLabel: 'Cookies', description: 'Every cookie this website sets, what each one is for, and how to say no to the ones that are not needed.' },
  { slug: 'accessibility', title: 'Accessibility statement', navLabel: 'Accessibility', description: 'What this website does to be easy for everyone to use, and how to ask for help if it is not.' },
];

export { legalPages, legalTitle };
