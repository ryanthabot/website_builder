import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 6,
  name: 'Cards above the form',
  description: 'A card to call, a card to write and a card to visit, then the form in a card under them.',
  band: 'surface',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
