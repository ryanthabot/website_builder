export interface Theme {
  id: string; // kebab-case, never renamed
  name: string;
  base: 'light' | 'dark';
  fonts: { display: string; body: string }; // ids in FONTS
  colours: { preset: string };
  /** What makes the theme visibly different. It must match the stylesheet. */
  traits: {
    corners: 'sharp' | 'round' | 'pill';
    depth: 'flat' | 'soft' | 'hard';
    motion: 'none' | 'calm' | 'lively';
    headings: 'sentence' | 'upper';
  };
  /** The stylesheet's text. */
  css: string;
}
