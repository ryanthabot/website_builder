/**
 * The icons a layout may name. Lucide draws them, under the ISC licence that travels in LICENSE beside this file.
 * scripts/build-icons.mjs copies them and keeps only the drawing inside each <svg>. A layout writes
 * <Icon name="phone" />; the page holds the drawing once, as a symbol.
 */
const drawings: Record<string, string> = import.meta.glob('./symbols/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Every icon there is, by name, in alphabetical order. */
export const ICON_NAMES: string[] = Object.keys(drawings)
  .map((path) => path.slice('./symbols/'.length, -'.svg'.length))
  .sort();

/** The drawing of one icon. A name that is not an icon stops the page, instead of leaving an empty icon on it. */
function drawing(name: string): string {
  const found = drawings[`./symbols/${name}.svg`];
  if (typeof found !== 'string') throw new Error(`There is no icon named "${name}".`);
  return found.trim();
}

/** The <symbol> for each icon named, each once, for the one sprite a page holds. */
export function iconSymbols(names: readonly string[]): string {
  return [...new Set(names)].map((name) => `<symbol id="i-${name}" viewBox="0 0 24 24">${drawing(name)}</symbol>`).join('');
}
