import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 10,
  name: 'Numbered parts',
  description: 'The form in three numbered parts: the contact details, the request and the message.',
  band: 'page',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
