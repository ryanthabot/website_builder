import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 8,
  name: 'The numbered line',
  description: 'Each step a row with its number at the left, an icon, a title and a line, on a hairline.',
  band: 'tint',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
