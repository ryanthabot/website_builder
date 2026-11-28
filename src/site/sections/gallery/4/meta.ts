import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 4,
  name: 'Before and after',
  description: 'Photos in pairs, side by side, labelled before and after. The rest sit behind Show more.',
  band: 'surface',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'card', sizes: '(max-width: 1023px) 45vw, 300px' }],
    },
  ],
  density: 'few',
};
