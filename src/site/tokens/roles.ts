import { contrast, isHex } from './colour';

export const COLOUR_ROLES = [
  'bg', 'surface', 'tint', 'ink', 'body', 'muted', 'action', 'action-hover', 'on-action', 'action-text', 'action-light',
  'highlight', 'on-highlight', 'dark', 'deeper', 'on-dark', 'on-dark-soft', 'line', 'line-strong', 'field', 'input-border',
  'error', 'scrim',
] as const;
export type Role = (typeof COLOUR_ROLES)[number];
export type Roles = Record<Role, string>;

/** For every role, see-through steps such as --ink-15. */
export const ALPHA_STEPS = [5, 8, 15, 18, 24, 28, 30, 50, 70, 85, 90] as const;

export interface PairRule {
  fg: Role;
  bg: Role;
  min: number;
}

export interface PairResult extends PairRule {
  ratio: number;
  pass: boolean;
}

const LIGHT: Role[] = ['bg', 'surface', 'tint'];
const DARK: Role[] = ['dark', 'deeper'];
const on = (fg: Role, bgs: Role[], min: number): PairRule[] => bgs.map((bg) => ({ fg, bg, min }));

/**
 * Every pair that must pass. The results come back in this order.
 * The text a visitor types is --ink on the field fill, and the hint of a field is --muted on the field fill. An error
 * message is small text, so --error is held to 4.5:1 on the field fill and on every light ground a form can stand on.
 */
export const REQUIRED_PAIRS: PairRule[] = [
  ...on('ink', [...LIGHT, 'field'], 4.5),
  ...on('body', LIGHT, 4.5),
  ...on('muted', [...LIGHT, 'field'], 4.5),
  ...on('action-text', LIGHT, 4.5),
  { fg: 'on-action', bg: 'action', min: 4.5 },
  { fg: 'on-action', bg: 'action-hover', min: 4.5 },
  { fg: 'on-highlight', bg: 'highlight', min: 4.5 },
  ...on('on-dark', DARK, 4.5),
  ...on('on-dark-soft', DARK, 4.5),
  ...on('action-light', DARK, 4.5),
  ...on('input-border', [...LIGHT, 'field'], 3),
  ...on('error', [...LIGHT, 'field'], 4.5),
];

export function verifyColourSet(roles: Partial<Record<string, string>>): PairResult[] {
  return REQUIRED_PAIRS.map((rule) => {
    // A role that is missing, or is not "#rrggbb", cannot be read. Its pairs fail, with a ratio of 0 and never NaN.
    const fg = roles[rule.fg];
    const bg = roles[rule.bg];
    const ratio = isHex(fg) && isHex(bg) ? contrast(fg, bg) : 0;
    return { ...rule, ratio, pass: ratio >= rule.min };
  });
}

/**
 * The CSS variables for the see-through steps. Every step is written with two digits, so that a step is named one way:
 * { "--ink-05": "color-mix(in srgb, var(--ink) 5%, transparent)", "--ink-15": "color-mix(in srgb, var(--ink) 15%, transparent)" }.
 */
export function alphaSteps(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const role of COLOUR_ROLES) {
    for (const step of ALPHA_STEPS) out[`--${role}-${String(step).padStart(2, '0')}`] = `color-mix(in srgb, var(--${role}) ${step}%, transparent)`;
  }
  return out;
}
