import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'cta',
  layout: 4,
  name: 'Photo with scrim',
  description: 'A photo behind a dark veil, with a solid plate holding the heading, one line and a button.',
  band: 'dark',
  behaviours: [],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
