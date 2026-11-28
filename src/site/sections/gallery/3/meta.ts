import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 3,
  name: 'Carousel',
  description: 'Six photos in a row that moves with arrows and snaps. The rest sit behind Show more.',
  band: 'page',
  behaviours: ['carousel'],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'card', sizes: '(max-width: 639px) 78vw, (max-width: 1023px) 46vw, 30vw' }],
    },
  ],
  density: 'few',
};
