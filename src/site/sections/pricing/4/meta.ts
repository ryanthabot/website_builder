import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'pricing',
  layout: 4,
  name: 'Price list rows',
  description: 'A row per plan, led by its price. The marked plan is set large, and the rest stay quiet.',
  band: 'surface',
  behaviours: [],
  slots: [],
  density: 'many',
};
