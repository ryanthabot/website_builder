import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 6,
  name: 'One large, two small',
  description: 'A large photo off the left edge beside two small ones. The rest sit behind Show more.',
  band: 'page',
  behaviours: [],
  slots: [
    {
      name: 'large',
      shapes: [
        { shape: 'card', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'square', sizes: '60vw' },
      ],
    },
    {
      name: 'small',
      shapes: [{ shape: 'card', sizes: '(min-width: 880px) 34vw, 44vw' }],
    },
  ],
  density: 'few',
};
