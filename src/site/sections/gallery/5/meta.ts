import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 5,
  name: 'Full-width strip',
  description: 'Wide photos flush together in a strip from edge to edge. The rest sit behind Show more.',
  band: 'dark',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'card', sizes: '(max-width: 639px) 68vw, 576px' }],
    },
  ],
  density: 'few',
};
