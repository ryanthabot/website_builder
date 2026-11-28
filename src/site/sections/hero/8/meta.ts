import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 8,
  name: 'Phone-first stack',
  description: 'The photo on top, then the headline, two buttons the width of a phone, and the figures.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'wide', sizes: '100vw' },
      ],
    },
  ],
  density: 'many',
};
