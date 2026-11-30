import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 4,
  name: 'Before and after',
  description: 'Pairs of photos, before and after, with an arrow between. The first pair is large.',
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
