// The catalog the server needs to run the page's own checks on a design (Task 4.3).
//
// `validateDesign` asks which layouts, themes and colour sets exist. The catalog of E.3 finds them from every layout's
// component and stylesheet, which the server has no use for, so the same three lists are built here from the layouts'
// `meta.ts` files alone. tests/unit/server-catalog.test.ts holds this catalog to that one, so the two cannot drift.
import type { LayoutMeta } from '../site/contract/section';
import { SECTION_TYPES, type Catalog, type SectionType } from '../site/spec/design';
import { THEMES } from '../site/themes';
import { COLOUR_PRESETS } from '../site/tokens/presets';

/** Every layout's `meta.ts`, where the layout folders hold them: `/src/site/sections/<type>/<n>/meta.ts`. */
const metas = import.meta.glob('/src/site/sections/*/*/meta.ts', { eager: true }) as Record<string, { meta: LayoutMeta }>;

/** Every layout there is, keyed "<type>-<n>", in section order and then by number, as the catalog of E.3 keys them. */
const LAYOUTS = new Map<string, LayoutMeta>();
for (const type of SECTION_TYPES) {
  const found = Object.entries(metas)
    .map(([path, mod]) => ({ path, meta: mod.meta, match: new RegExp(`/sections/${type}/(\\d+)/meta\\.ts$`).exec(path) }))
    .filter((entry) => entry.match !== null)
    .sort((a, b) => Number(a.match![1]) - Number(b.match![1]));
  for (const { meta, match } of found) {
    const key = `${type}-${match![1]}`;
    if (meta.layout !== Number(match![1])) throw new Error(`The layout ${key} says its number is ${meta.layout}.`);
    LAYOUTS.set(key, meta);
  }
}

const layoutsOf = (type: SectionType): number[] =>
  [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`)).map((key) => Number(key.slice(type.length + 1)));

export const catalog: Catalog = {
  layouts: { layoutsOf },
  themeIds: THEMES.map((theme) => theme.id),
  presetIds: COLOUR_PRESETS.map((preset) => preset.id),
};
