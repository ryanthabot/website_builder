import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 8,
  name: 'Stacked list',
  description: 'Each figure as a row: a large number, its label beside it, and a hairline under the row.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
