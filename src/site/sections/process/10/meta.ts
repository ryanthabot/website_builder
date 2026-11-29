import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 10,
  name: 'Photo steps',
  description: 'Each step a card with a framed picture above its title and its line, in a grid.',
  band: 'surface',
  behaviours: ['reveal'],
  // The photograph of a step, in the kit's card shape; where a step has none, the frame holds its icon.
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 1024px) 30vw, (min-width: 560px) 45vw, 90vw' }] }],
  density: 'many',
};
