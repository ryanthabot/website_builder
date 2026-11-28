import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 8,
  name: 'Alternating rows',
  description: 'A photo and its words per row, the photo swapping sides. The rest sit behind Show more.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 760px) 45vw, 90vw' }] }],
  density: 'few',
};
