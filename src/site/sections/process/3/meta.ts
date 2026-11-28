import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 3,
  name: 'Horizontal step bar',
  description: 'Numbered circles joined by a line, with the title and the text of each step under it.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
