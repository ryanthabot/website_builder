import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 10,
  name: 'Photo at the edge, with a label',
  description: 'A photo from the left edge with a label in the highlight colour; the words at the right.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'hero-tall', sizes: '(min-width: 880px) 45vw' },
      ],
    },
  ],
  density: 'many',
};
