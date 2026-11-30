import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 6,
  name: 'Plate and menu',
  description: 'One item large with its photo under the heading; the rest as rows with a line and a price.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 880px) 55vw, 90vw' }] }],
  density: 'few',
};
