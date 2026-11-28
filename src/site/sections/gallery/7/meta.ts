import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 7,
  name: 'Slideshow',
  description: 'One wide photo at a time, fading into the next, with arrows and a Show more box.',
  band: 'dark',
  behaviours: ['carousel'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'card', media: '(max-width: 879px)', sizes: '92vw' },
        { shape: 'wide', sizes: 'min(1100px, 92vw)' },
      ],
    },
  ],
  density: 'few',
};
