import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'process',
  layout: 5,
  name: 'The running order',
  description: 'The steps as a ledger on the dark band: an hour, a title and a line in each row.',
  band: 'dark',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
