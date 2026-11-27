import css from './styles/bold.css?raw';
import type { Theme } from './types';

export default {
  id: 'bold',
  name: 'Bold',
  base: 'dark',
  fonts: { display: 'archivo', body: 'archivo' },
  colours: { preset: 'ember' },
  traits: { corners: 'sharp', depth: 'flat', motion: 'lively', headings: 'upper' },
  css,
} satisfies Theme;
