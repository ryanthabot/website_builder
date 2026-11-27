import { SECTION_TYPES, type Catalog, type SectionType } from '../spec/design';
import { THEMES } from '../themes';
import { COLOUR_PRESETS } from '../tokens/presets';
import type { LayoutComponent, LayoutMeta, LayoutModule } from './section';

type Module = { default: LayoutComponent; meta: LayoutMeta };

const modules = import.meta.glob('/src/site/sections/*/*/index.tsx', { eager: true }) as Record<string, Module>;
const styles = import.meta.glob('/src/site/sections/*/*/style.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Every layout there is, keyed "<type>-<n>", in section order and then by number. */
export const LAYOUTS = new Map<string, LayoutModule>();
for (const type of SECTION_TYPES) {
  const found = Object.entries(modules)
    .map(([path, mod]) => ({ path, mod, match: new RegExp(`/sections/${type}/(\\d+)/index\\.tsx$`).exec(path) }))
    .filter((entry) => entry.match !== null)
    .sort((a, b) => Number(a.match![1]) - Number(b.match![1]));
  for (const { path, mod, match } of found) {
    const key = `${type}-${match![1]}`;
    const css = styles[path.replace(/index\.tsx$/, 'style.css')];
    if (typeof css !== 'string') throw new Error(`The layout ${key} has no style.css.`);
    if (mod.meta.layout !== Number(match![1])) throw new Error(`The layout ${key} says its number is ${mod.meta.layout}.`);
    LAYOUTS.set(key, { default: mod.default, meta: mod.meta, css });
  }
}

export const getLayout = (type: SectionType, layout: number): LayoutModule | undefined => LAYOUTS.get(`${type}-${layout}`);

export const layoutCss = (type: SectionType, layout: number): string => getLayout(type, layout)?.css ?? '';

export const layoutsOf = (type: SectionType): number[] =>
  [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`)).map((key) => Number(key.slice(type.length + 1)));

export const catalog: Catalog = {
  layouts: { layoutsOf },
  themeIds: THEMES.map((theme) => theme.id),
  presetIds: COLOUR_PRESETS.map((preset) => preset.id),
};

/** Every layout's stylesheet, in order. */
export const ALL_LAYOUT_CSS: string[] = [...LAYOUTS.values()].map((mod) => mod.css);
