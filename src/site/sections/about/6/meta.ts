import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 6,
  name: 'Photo band and name badges',
  description: 'A photo from edge to edge, the story on a card, then the team as badges and a quotation.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
