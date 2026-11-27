import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 1,
  name: 'Three numbered cards',
  description: 'A card per step, each with a large number, its title and its text.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
