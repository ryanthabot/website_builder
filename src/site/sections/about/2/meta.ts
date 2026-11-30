import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 2,
  name: 'Story and people',
  description: 'The story in two columns, the people each with a portrait, and a sentence set large between two rules.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '(min-width: 640px) 30vw, 8rem' }] }],
  density: 'many',
};
