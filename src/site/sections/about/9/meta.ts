import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 9,
  name: 'Story, portrait and people',
  description: 'The story and its figures, the portrait in a frame with a quotation, and the people.',
  band: 'dark',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '(min-width: 880px) min(36vw, 24rem), 72vw' }] }],
  density: 'many',
};
