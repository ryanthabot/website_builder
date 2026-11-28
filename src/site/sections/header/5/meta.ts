import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 5,
  name: 'Centre logo',
  description: 'The logo and the name in the middle, the links split to its left and right.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
