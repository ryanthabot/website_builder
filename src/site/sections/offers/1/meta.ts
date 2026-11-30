import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 1,
  name: 'One large, the rest as rows',
  description: 'One item large with its photo and price, the rest as rows. More sit behind Show more.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 760px) 55vw, 90vw' }] }],
  density: 'few',
};
