/** Everything a theme must set. Colours are not here: they come from the colour set. */
export const STYLE_TOKENS = [
  'font-display', 'font-body', 'weight-display', 'weight-body', 'weight-medium', 'weight-bold',
  'tracking-heading', 'tracking-wide', 'heading-transform', 'eyebrow-transform',
  'text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl',
  'leading-tight', 'leading-snug', 'leading-normal',
  'container', 'gutter', 'space-section', 'space-content', 'space-gap', 'pad-card', 'pad-item', 'pad-btn-y', 'pad-btn-x',
  'radius-sm', 'radius-md', 'radius-lg', 'radius-pill', 'btn-radius', 'btn-border-w', 'btn-weight', 'btn-transform',
  'border-w', 'border-style', 'shadow-sm', 'shadow-md', 'shadow-lg', 'shadow-card', 'shadow-hover',
  'card-hover-lift', 'card-hover-border', 'card-radius', 'card-bg', 'card-border',
  'eyebrow-color', 'chip-radius', 'chip-border', 'field-radius', 'field-pad', 'header-bg', 'header-ink',
  'reveal-distance', 'reveal-time', 'ease-out',
] as const;
