import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 9,
  name: 'By group',
  description: 'Photos six by six, each group under its own small heading. Every photo is shown.',
  band: 'page',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'card', sizes: '(max-width: 639px) 44vw, 30vw' }],
    },
  ],
  density: 'many',
};
