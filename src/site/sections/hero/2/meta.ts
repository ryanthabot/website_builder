import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 2,
  name: 'Full-bleed image',
  description: 'A photo from edge to edge under a veil, the headline and the sentence on a plate over it.',
  band: 'dark',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-tall', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'card', sizes: '100vw' },
      ],
    },
  ],
  density: 'many',
};
