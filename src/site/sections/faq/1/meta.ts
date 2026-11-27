import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 1,
  name: 'Single column list',
  description: 'Questions stack in one column. Each opens and closes on its own.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
