import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 4,
  name: 'Transparent over the hero',
  description: 'No fill and no line until the page scrolls, then a solid bar with a hairline.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
