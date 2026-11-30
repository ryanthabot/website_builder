import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 5,
  name: 'Headline over a wide photo',
  description: 'The headline and the buttons on one row, then a wide photo that runs off the right edge.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'wide', sizes: '94vw' },
      ],
    },
  ],
  density: 'many',
};
