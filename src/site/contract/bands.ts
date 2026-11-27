import type { Band } from './section';

/** Two neighbours never share a band, unless both use the page background. The second one gives way. */
export function resolveBands(bands: Band[]): Band[] {
  return bands.map((band, i) => (i > 0 && band !== 'page' && band === bands[i - 1] ? 'page' : band));
}
