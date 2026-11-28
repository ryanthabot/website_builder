import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 2,
  name: 'Vertical timeline',
  description: 'The steps down a line, each with a numbered marker, in a column through the middle.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
