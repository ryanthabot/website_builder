import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 8,
  name: 'A note from the owner',
  description: 'A letter on the tint band: the heading, the story, and a portrait at work with the name.',
  band: 'tint',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '5.5rem' }] }],
  density: 'many',
};
