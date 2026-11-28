import css from './styles/clean-modern.css?raw';
import type { Theme } from './types';

export default {
  id: 'clean-modern',
  name: 'Clean & Modern',
  base: 'light',
  fonts: { display: 'manrope', body: 'inter' },
  colours: { preset: 'ocean' },
  traits: { corners: 'round', depth: 'flat', motion: 'calm', headings: 'sentence' },
  css,
} satisfies Theme;
