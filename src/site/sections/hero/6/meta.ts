import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 6,
  name: 'Photo at the left, words beside',
  description: 'Photo from the left edge, words beside it on the dark band; on a phone, the words under.',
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
