import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 10,
  name: 'Figures, story and people',
  description: 'Figures on a ruled bar, the story beside a quotation, then the people, a ruled row each.',
  band: 'page',
  behaviours: ['reveal'],
  // The portrait of a person, round and small; where a person has none, the row holds the words alone.
  slots: [{ name: 'photo', shapes: [{ shape: 'avatar', sizes: '56px' }] }],
  density: 'many',
};
