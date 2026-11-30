import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 7,
  name: 'One large, the rest small',
  description: 'The first item large, its photograph a tall panel and its price set large; the rest as small cells under it.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 640px) 40vw, 90vw' }] }],
  density: 'few',
};
