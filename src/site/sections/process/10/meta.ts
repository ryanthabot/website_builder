import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 10,
  name: 'One large step, two small',
  description: 'Each step a framed photograph over its number, title and line; the first stands large.',
  band: 'surface',
  behaviours: ['reveal'],
  // The photograph of a step: the first at the portrait shape, as the largest on a wide page; the others at the kit's card shape.
  slots: [
    { name: 'first', shapes: [{ shape: 'portrait', sizes: '(min-width: 880px) 55vw, 92vw' }] },
    { name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 880px) 45vw, 92vw' }] },
  ],
  density: 'many',
};
