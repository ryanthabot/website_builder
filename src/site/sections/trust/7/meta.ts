import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 7,
  name: 'Two columns',
  description: 'The logos in tiles on the left and the figures on the right, from 880px.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'logos', shapes: [{ shape: 'square', sizes: '(min-width: 880px) 8rem, 40vw' }] }],
  density: 'many',
};
