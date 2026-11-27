import css from './styles/retro.css?raw';
import type { Theme } from './types';

export default {
  id: 'retro',
  name: 'Retro & Nostalgic',
  base: 'light',
  fonts: { display: 'dm-serif-display', body: 'libre-franklin' },
  colours: { preset: 'copper' },
  traits: { corners: 'sharp', depth: 'hard', motion: 'none', headings: 'sentence' },
  css,
} satisfies Theme;
