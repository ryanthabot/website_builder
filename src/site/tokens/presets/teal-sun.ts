import type { ColourPreset } from './types';

export default {
  id: 'teal-sun',
  name: 'Teal and sun',
  brand: '#2ec4b6',
  highlight: '#f9d45c',
  base: 'light',
  // The kit's own scheme, with a field border that is darker than the kit's.
  roles: {
    bg: '#fbfaf7', surface: '#ffffff', tint: '#e6f4f0', ink: '#0a3a3e', body: '#2c5b5a', muted: '#556c6b',
    action: '#2ec4b6', 'action-hover': '#45d3c6', 'on-action': '#0a3a3e', 'action-text': '#0b7a6e',
    'action-light': '#6ee7db', highlight: '#f9d45c', 'on-highlight': '#0a3a3e', dark: '#0a3a3e',
    deeper: '#062a2d', 'on-dark': '#ffffff', 'on-dark-soft': '#c9dadb', line: '#e1e8e5',
    'line-strong': '#cbd8d4', field: '#ffffff', 'input-border': '#76908a', error: '#b3261e', scrim: '#062a2d',
  },
} satisfies ColourPreset;
