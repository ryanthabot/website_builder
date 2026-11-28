import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 9,
  name: 'Narrow form',
  description: 'A narrow form in a card on one side, with room for a long heading beside it.',
  band: 'surface',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
