import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 6,
  name: 'Featured and list',
  description: 'One item in a large card and five short rows beside it. The rest sit behind Show more.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 880px) 55vw, 90vw' }] }],
  density: 'few',
};
