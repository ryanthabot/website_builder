import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 4,
  name: 'Alternating rows',
  description: 'Each step a row with a large number, and the rows alternate between left and right.',
  band: 'tint',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
