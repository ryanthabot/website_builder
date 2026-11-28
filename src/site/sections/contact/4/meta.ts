import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 4,
  name: 'Form on a surface',
  description: 'The form in a bordered box, its fields in two columns, with the contact details under it.',
  band: 'surface',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
