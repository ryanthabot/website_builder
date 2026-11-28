import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 7,
  name: 'Photo backdrop',
  description: 'A photo from edge to edge behind a veil, with one solid card over it holding the form.',
  band: 'dark',
  behaviours: ['form', 'action-bar'],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
