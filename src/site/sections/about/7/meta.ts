import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 7,
  name: 'The people, by name',
  description: 'The story and a photograph, then a ruled row a person, and a client\u2019s sentence.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 880px) 45vw, 100vw' }] }],
  density: 'many',
};
