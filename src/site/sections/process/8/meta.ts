import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 8,
  name: 'Icon tiles',
  description: 'Each step a tile in the tint colour, with an icon, its number, a title and a line.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
