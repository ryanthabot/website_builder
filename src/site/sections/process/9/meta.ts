import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 9,
  name: 'Sticky heading',
  description: 'The heading stays in view on the left while the numbered steps scroll past on the right.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
