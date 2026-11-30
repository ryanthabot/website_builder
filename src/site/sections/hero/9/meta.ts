import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 9,
  name: 'Headline over words and a photo',
  description: 'A wide headline, the figures at its right, and the sentence and buttons beside a photo.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'wide', sizes: '(min-width: 880px) 60vw' },
      ],
    },
  ],
  density: 'many',
};
