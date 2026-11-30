import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 3,
  name: 'Counter photograph',
  description: 'A photo from the top edge to the right edge, the words low at the left over a ruled bar.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'hero-tall', sizes: '56vw' },
      ],
    },
  ],
  density: 'many',
};
