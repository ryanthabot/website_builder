import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'features',
  layout: 2,
  name: 'Checklist card',
  description: 'The heading on the left, and a card of ticked lists on the right.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
