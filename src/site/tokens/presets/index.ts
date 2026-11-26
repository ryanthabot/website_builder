import { deriveColourSet, type ColourSetResult } from '../derive';
import { verifyColourSet } from '../roles';
import type { ColourChoice } from '../../spec/design';
import type { ColourPreset } from './types';

const files = import.meta.glob('./*.ts', { eager: true }) as Record<string, { default: ColourPreset }>;

export const COLOUR_PRESETS: ColourPreset[] = Object.entries(files)
  .filter(([path]) => !path.endsWith('/index.ts') && !path.endsWith('/types.ts'))
  .map(([, mod]) => mod.default)
  .sort((a, b) => a.name.localeCompare(b.name));

export const getPreset = (id: string): ColourPreset | undefined => COLOUR_PRESETS.find((p) => p.id === id);

/** The full colour set for a design's choice. Nothing else works out colours. */
export function resolveColourSet(choice: ColourChoice, base: 'light' | 'dark'): ColourSetResult {
  const preset = 'preset' in choice ? getPreset(choice.preset) : undefined;
  const brand = preset?.brand ?? ('brand' in choice ? choice.brand : '#808080');
  const highlight = preset?.highlight ?? ('highlight' in choice ? choice.highlight : undefined);
  const derived = deriveColourSet({ brand, highlight, base });
  if (!preset?.roles) return derived;
  const roles = { ...derived.roles, ...preset.roles };
  return { roles, pairs: verifyColourSet(roles), fallbacks: derived.fallbacks };
}
