import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 1,
  name: 'Steps that climb',
  description: 'A ruled card per step with a large number, each rising past the one before on one line.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
