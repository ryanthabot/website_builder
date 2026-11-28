import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 10,
  name: 'Quote strip',
  description: 'One short line beside a logo: the heading, and when there is none the first badge.',
  band: 'tint',
  behaviours: [],
  slots: [{ name: 'logo', shapes: [{ shape: 'square', sizes: '7rem' }] }],
  density: 'many',
};
