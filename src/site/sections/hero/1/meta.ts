import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 1,
  name: 'Text beside a photo',
  description: 'The headline, two buttons and up to three figures on the left, and one photo on the right.',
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
