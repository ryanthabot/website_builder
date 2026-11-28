import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 6,
  name: 'Side drawer',
  description: 'The name, the phone number and a Menu button. The links slide in from the side.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
