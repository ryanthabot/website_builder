import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 5,
  name: 'Index and answers',
  description: 'An "On this page" list of links to every question, then every answer open on the page.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
