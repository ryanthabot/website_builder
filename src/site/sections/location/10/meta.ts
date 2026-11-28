import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'location',
  layout: 10,
  name: 'Photo backdrop',
  description: 'A photo of the shop behind a veil, with the address on a solid card over it.',
  band: 'dark',
  behaviours: [],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
