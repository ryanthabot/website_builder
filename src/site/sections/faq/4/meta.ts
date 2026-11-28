import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 4,
  name: 'By group',
  description: 'The questions in groups of three, each with its own label, and each one expanding.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
