import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'about',
  layout: 9,
  name: 'Dark band',
  description: 'The heading and the story on the dark band, signed with the name of the owner, with the portrait at the side in a frame.',
  band: 'dark',
  behaviours: ['reveal'],
  slots: [{ name: 'photo', shapes: [{ shape: 'portrait', sizes: '(min-width: 880px) min(36vw, 24rem), 72vw' }] }],
  density: 'many',
};
