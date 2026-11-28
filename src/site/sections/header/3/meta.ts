import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 3,
  name: 'Info strip and slim bar',
  description: 'A strip with the phone and the hours over a narrow bar with the name, links and button.',
  band: 'surface',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
