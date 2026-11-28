import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'features',
  layout: 9,
  name: 'Cards on a dark band',
  description: 'A card per item on the dark band, each with an icon, a title and a line.',
  band: 'dark',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
