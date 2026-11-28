import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 8,
  name: 'In a tinted card',
  description: 'The questions in one card on the tint band, each one expanding inside the card.',
  band: 'tint',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
