import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 8,
  name: 'A note from the owner',
  description: 'A narrow column through the middle: the heading, the story, and a portrait with a name.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'avatar', sizes: '4rem' }] }],
  density: 'many',
};
