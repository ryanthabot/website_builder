import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 2,
  name: 'Logo strip',
  description: 'Partner or press logos in one row of square tiles that wraps on a phone.',
  band: 'surface',
  behaviours: [],
  slots: [{ name: 'logos', shapes: [{ shape: 'square', sizes: '72px' }] }],
  density: 'many',
};
