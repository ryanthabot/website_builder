import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 2,
  name: 'Form left, details right',
  description: 'The form on the left and the heading, the steps and the ways to make contact on the right.',
  band: 'page',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
