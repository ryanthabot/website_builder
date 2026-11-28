import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 10,
  name: 'Thumbnails',
  description: 'Small square thumbnails flush in a dense grid, the heading beside them on a wide screen.',
  band: 'surface',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'square', sizes: '(max-width: 639px) 23vw, (max-width: 879px) 15vw, (max-width: 1279px) 7vw, 6vw' }],
    },
  ],
  density: 'many',
};
