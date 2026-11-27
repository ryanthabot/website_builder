import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 2,
  name: 'Two columns, heading stays in view',
  description: 'The heading stays on the left from 900px while the list of questions is on the right.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
