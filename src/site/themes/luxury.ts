import css from './styles/luxury.css?raw';
import type { Theme } from './types';

export default {
  id: 'luxury',
  name: 'Luxury & Elegant',
  base: 'light',
  fonts: { display: 'cormorant-garamond', body: 'jost' },
  colours: { preset: 'ink' },
  traits: { corners: 'sharp', depth: 'soft', motion: 'none', headings: 'sentence' },
  css,
} satisfies Theme;
