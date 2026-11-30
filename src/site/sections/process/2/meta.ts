import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 2,
  name: 'Numbered ledger',
  description: 'One row a step: a large number, its title and its line, with a hairline between rows.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
