import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 2,
  name: 'Mixed heights',
  description: 'Photos in columns, a tall one and a wide one by turns. Every photo is shown.',
  band: 'surface',
  behaviours: [],
  slots: [
    {
      name: 'tall',
      shapes: [{ shape: 'portrait', sizes: '(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 25vw' }],
    },
    {
      name: 'wide',
      shapes: [{ shape: 'card', sizes: '(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 25vw' }],
    },
  ],
  density: 'many',
};
