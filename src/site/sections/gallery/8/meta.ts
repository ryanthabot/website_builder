import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 8,
  name: 'Tilted cards',
  description: 'Photos in cards turned a little by turns, with a caption. The rest sit behind Show more.',
  band: 'tint',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'portrait', sizes: '(max-width: 639px) 42vw, (max-width: 1023px) 30vw, 24vw' }],
    },
  ],
  density: 'few',
};
