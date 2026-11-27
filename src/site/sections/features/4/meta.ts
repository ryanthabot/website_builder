import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'features',
  layout: 4,
  name: 'Tinted tiles',
  description: 'Tiles filled with the tint colour, each with an icon and a title.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
