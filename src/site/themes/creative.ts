import css from './styles/creative.css?raw';
import type { Theme } from './types';

export default {
  id: 'creative',
  name: 'Creative & Artistic',
  base: 'dark',
  fonts: { display: 'syne', body: 'inter' },
  colours: { preset: 'plum' },
  traits: { corners: 'pill', depth: 'hard', motion: 'lively', headings: 'upper' },
  css,
} satisfies Theme;
