import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 4,
  name: 'Split colour block',
  description: 'One half in the tint colour holds the words. The other half is a photo from edge to edge.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'hero-tall', sizes: '50vw' },
      ],
    },
  ],
  density: 'many',
};
