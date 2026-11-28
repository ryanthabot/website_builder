import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 8,
  name: 'One line',
  description: 'Name, email and message in one row on a wide screen, with the button in the row.',
  band: 'page',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
