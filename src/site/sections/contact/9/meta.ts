import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 9,
  name: 'Narrow form',
  description: 'A narrow form in a card, with the heading, the steps and the ways to contact beside it.',
  band: 'surface',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
