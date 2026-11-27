import css from './styles/nature.css?raw';
import type { Theme } from './types';

export default {
  id: 'nature',
  name: 'Nature & Organic',
  base: 'light',
  fonts: { display: 'lora', body: 'work-sans' },
  colours: { preset: 'forest' },
  traits: { corners: 'round', depth: 'soft', motion: 'calm', headings: 'sentence' },
  css,
} satisfies Theme;
