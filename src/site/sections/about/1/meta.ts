import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 1,
  name: 'Portrait over tint block',
  description: 'The story and a client\u2019s line beside a tinted block, with the team or a portrait over it.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '(min-width: 880px) min(42vw, 30rem), 92vw' }] }],
  density: 'many',
};
