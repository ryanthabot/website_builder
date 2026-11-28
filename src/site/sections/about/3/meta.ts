import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 3,
  name: 'Compact band',
  description: 'A small portrait, the heading, the story and the badges in one row.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '8rem' }] }],
  density: 'many',
};
