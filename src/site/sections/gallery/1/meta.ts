import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 1,
  name: 'Grid',
  description: 'Square photos in two columns, then three, then four. Every photo is shown.',
  band: 'page',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'square', sizes: '(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 25vw' }],
    },
  ],
  density: 'many',
};
