import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 3,
  name: 'The people',
  description: 'Story and heading, one quotation, then the people in a row: a photo, a name, a line.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'team.*.photo', shapes: [{ shape: 'portrait', sizes: '(max-width: 759px) 6.5rem, 20rem' }] }],
  density: 'many',
};
