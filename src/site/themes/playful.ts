import css from './styles/playful.css?raw';
import type { Theme } from './types';

export default {
  id: 'playful',
  name: 'Playful & Fun',
  base: 'light',
  fonts: { display: 'baloo-2', body: 'nunito' },
  colours: { preset: 'copper' },
  traits: { corners: 'pill', depth: 'soft', motion: 'lively', headings: 'sentence' },
  css,
} satisfies Theme;
