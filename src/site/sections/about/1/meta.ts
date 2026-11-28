import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 1,
  name: 'Portrait over tint block',
  description: 'A portrait over a tinted block, with the heading, the story and the figures beside it.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '(min-width: 880px) min(42vw, 30rem), 92vw' }] }],
  density: 'many',
};
