import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 3,
  name: 'The people',
  description: 'The story, one quotation, then the people in a row: a photo, a name, a role, a line.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [
    { name: 'team.*.photo', shapes: [{ shape: 'portrait', sizes: '(max-width: 759px) 6.5rem, 20rem' }] },
    { name: 'photo', shapes: [{ shape: 'card', sizes: '(max-width: 759px) 100vw, 30rem' }] },
  ],
  density: 'many',
};
