import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'offers',
  layout: 7,
  name: 'Image-led grid',
  description: 'Square photographs with the name and the price under each. The item the client marked stands large.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'square', sizes: '(min-width: 640px) 30vw, (min-width: 340px) 45vw, 90vw' }] }],
  density: 'few',
};
