import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 2,
  name: 'Split bar',
  description: 'Name on the left, links in the middle, button on the right, with a hairline under the bar.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
