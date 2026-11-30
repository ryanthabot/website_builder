import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 4,
  name: 'Split colour block',
  description: 'The words on a dark block with a short ruled line. The photo is set into it, edge to edge.',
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
