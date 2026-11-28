import type { Starter } from '../../src/site/starters/types';

export const testStarter: Starter = {
  id: 'test/1',
  industry: 'test',
  name: 'Test starting design',
  design: {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    starter: 'test/1',
    sections: [
      { id: 'header', type: 'header', layout: 1 },
      { id: 'hero', type: 'hero', layout: 1 },
      { id: 'faq', type: 'faq', layout: 2 },
      { id: 'contact', type: 'contact', layout: 1 },
      { id: 'footer', type: 'footer', layout: 1 },
    ],
  },
  examples: {
    site: { businessName: '' },
    sections: {
      header: {},
      hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#contact' } },
      faq: { heading: 'Questions' },
      contact: { heading: 'Get in touch', fields: { message: true } },
      footer: {},
    },
  },
};
