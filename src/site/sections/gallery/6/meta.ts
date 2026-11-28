import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 6,
  name: 'One large, two small',
  description: 'Sets of three photos: one large beside two small ones. The rest sit behind Show more.',
  band: 'page',
  behaviours: [],
  slots: [
    {
      name: 'large',
      shapes: [
        { shape: 'card', media: '(max-width: 639px)', sizes: '92vw' },
        { shape: 'portrait', sizes: '(max-width: 1023px) 50vw, 640px' },
      ],
    },
    {
      name: 'small',
      shapes: [{ shape: 'card', sizes: '(max-width: 639px) 44vw, (max-width: 1023px) 22vw, 470px' }],
    },
  ],
  density: 'few',
};
