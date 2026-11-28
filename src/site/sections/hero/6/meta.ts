import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 6,
  name: 'Card on photo',
  description: 'A photo from edge to edge, with a solid card at the left for the words and the buttons.',
  band: 'dark',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-tall', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'wide', sizes: '100vw' },
      ],
    },
  ],
  density: 'many',
};
