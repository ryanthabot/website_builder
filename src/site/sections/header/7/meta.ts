import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 7,
  name: 'Bottom tabs',
  description: 'The name and a Menu button, and a bar of four tabs at the foot of a phone.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
