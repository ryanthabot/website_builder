import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 8,
  name: 'Two-tier bar',
  description: 'A first row with the name, the phone and the social links, then the links and the button.',
  band: 'surface',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
