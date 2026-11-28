import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 7,
  name: 'Team grid',
  description: 'The heading, then a grid of people, each with a photo, a name and a role.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'square', sizes: '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 45vw' }] }],
  density: 'many',
};
