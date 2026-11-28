import css from './styles/corporate.css?raw';
import type { Theme } from './types';

export default {
  id: 'corporate',
  name: 'Corporate & Professional',
  base: 'light',
  fonts: { display: 'ibm-plex-sans', body: 'ibm-plex-sans' },
  colours: { preset: 'slate-clay' },
  traits: { corners: 'round', depth: 'flat', motion: 'none', headings: 'sentence' },
  css,
} satisfies Theme;
