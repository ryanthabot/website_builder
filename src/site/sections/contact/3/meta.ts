import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 3,
  name: 'Short form in the middle',
  description: 'Heading and a short form, centred in a narrow column, with the phone and hours under.',
  band: 'page',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
