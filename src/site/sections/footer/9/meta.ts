import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'footer',
  layout: 9,
  name: 'Photo strip',
  description: 'A thin band of a photo across the top, then a simple footer with the links.',
  band: 'dark',
  behaviours: [],
  slots: [{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }],
  density: 'many',
};
