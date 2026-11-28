import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 5,
  name: 'Centred stack',
  description: 'The label, the headline, the sentence and two buttons in the middle, then one wide photo.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'wide', sizes: 'min(1100px, 92vw)' },
      ],
    },
  ],
  density: 'many',
};
