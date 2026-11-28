import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 10,
  name: 'Carousel',
  description: 'Six cards in a row that moves with arrows and snaps. The rest sit behind Show more.',
  band: 'page',
  behaviours: ['carousel'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(max-width: 639px) 82vw, (max-width: 1023px) 46vw, 30vw' }] }],
  density: 'few',
};
