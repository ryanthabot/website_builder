import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 6,
  name: 'Big photo band',
  description: 'A photo from edge to edge, with the heading and the story on a card over its lower corner.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
