import css from './styles/warm.css?raw';
import type { Theme } from './types';

export default {
  id: 'warm',
  name: 'Warm & Inviting',
  base: 'light',
  fonts: { display: 'quicksand', body: 'nunito' },
  colours: { preset: 'berry' },
  traits: { corners: 'round', depth: 'soft', motion: 'calm', headings: 'sentence' },
  css,
} satisfies Theme;
