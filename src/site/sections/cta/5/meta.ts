import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'cta',
  layout: 5,
  name: 'Card with a photograph',
  description: 'A raised card in the middle of the page, a photo at the start and the words beside it.',
  band: 'page',
  behaviours: [],
  // The photograph of the card, at the kit's card shape; where the client chose none, the card holds the words alone.
  slots: [{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 760px) 45vw, 92vw' }] }],
  density: 'many',
};
