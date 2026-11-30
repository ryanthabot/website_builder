import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'gallery',
  layout: 8,
  name: 'Plates in a catalogue',
  description: 'Photos in a staggered grid, each with its description under a rule, like a catalogue.',
  band: 'tint',
  behaviours: [],
  slots: [
    {
      name: 'photo',
      shapes: [{ shape: 'card', sizes: '(max-width: 879px) 90vw, 60vw' }],
    },
  ],
  density: 'few',
};
