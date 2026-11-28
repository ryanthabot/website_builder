import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 3,
  name: 'Grid of open cards',
  description: 'Every question and its answer on a card, all open at once, in a grid.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
