import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'reviews',
  layout: 2,
  name: 'Carousel',
  description: 'Six review cards in a row that moves with arrows and snaps. The rest sit behind Show more.',
  band: 'surface',
  behaviours: ['carousel'],
  slots: [],
  density: 'few',
};
