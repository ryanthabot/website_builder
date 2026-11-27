import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 1,
  name: 'Sticky bar with a pill menu',
  description: 'A sticky bar with the business name, the links and a menu button on a phone.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
