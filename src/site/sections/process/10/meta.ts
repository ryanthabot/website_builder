import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 10,
  name: 'One large step, two small',
  description: 'Each step a framed photograph over its number, title and line; the first stands large.',
  band: 'tint',
  behaviours: ['reveal'],
  // The photograph of a step, at the kit's card shape; where a step has none, its frame holds its icon.
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 1024px) 30vw, (min-width: 560px) 45vw, 90vw' }] }],
  density: 'many',
};
