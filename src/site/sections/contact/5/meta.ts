import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 5,
  name: 'Booking card',
  description: 'A card holding the form, with the date, the time and the number of people asked first.',
  band: 'page',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
