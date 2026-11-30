import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 2,
  name: 'Full-bleed image',
  description: 'A photo from edge to edge, unveiled. The words stand on a plinth rising from its foot.',
  band: 'dark',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 1023px)', sizes: '100vw' },
        { shape: 'wide', sizes: '100vw' },
      ],
    },
  ],
  density: 'many',
};
