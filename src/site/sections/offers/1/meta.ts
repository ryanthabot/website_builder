import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 1,
  name: 'Photo cards',
  description: 'Cards with a photo, the name, a line and the price. More than six sit behind Show more.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 880px) 30vw, (min-width: 560px) 45vw, 90vw' }] }],
  density: 'few',
};
