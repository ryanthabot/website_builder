import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 3,
  name: 'Badge row',
  description: 'A round icon badge for each thing people can trust, with a short line under it.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
