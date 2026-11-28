import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 5,
  name: 'Timeline',
  description: 'The story as moments down a vertical line, with a dot at each one.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
