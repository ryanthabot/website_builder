import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 7,
  name: 'Slideshow',
  description: 'The photo in two framings that cross-fade, and a solid bar under it holding the words.',
  band: 'dark',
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
