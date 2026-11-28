import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 9,
  name: 'Editorial',
  description: 'A narrow column of text, two quiet links, a small portrait and the business name under it.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'portrait', sizes: '80px' }],
    },
  ],
  density: 'many',
};
