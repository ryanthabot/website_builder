import css from './styles/sunlit.css?raw';
import type { Theme } from './types';

export default {
  id: 'sunlit',
  name: 'Sunlit',
  base: 'light',
  fonts: { display: 'fraunces', body: 'inter' },
  colours: { preset: 'teal-sun' },
  traits: { corners: 'pill', depth: 'soft', motion: 'calm', headings: 'sentence' },
  css,
} satisfies Theme;
