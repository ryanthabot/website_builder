import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 10,
  name: 'Photo steps',
  description: 'Each step a card with a framed picture above its title and its line, in a grid.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
