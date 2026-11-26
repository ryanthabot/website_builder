import { contrast, fromLch, mix, toLch } from './colour';
import { verifyColourSet, type PairResult, type Role, type Roles } from './roles';

export interface ColourSetResult {
  roles: Roles;
  pairs: PairResult[];
  /** The roles that could not keep the visitor's hue and fell back to a neutral. */
  fallbacks: Role[];
}

export function deriveColourSet(input: { brand: string; highlight?: string; base: 'light' | 'dark' }): ColourSetResult {
  const brand = toLch(input.brand);
  const light = input.base === 'light';
  const chroma = Math.min(brand.C, 0.14);
  const hue = brand.C < 0.04 ? 250 : brand.H; // greys have no hue worth keeping
  const at = (L: number, C = chroma): string => fromLch({ L, C, H: hue });
  const fallbacks: Role[] = [];

  const roles: Roles = {
    bg: at(light ? 0.985 : 0.19, light ? Math.min(chroma, 0.012) : Math.min(chroma, 0.04)),
    surface: at(light ? 1 : 0.24, light ? 0 : Math.min(chroma, 0.04)),
    tint: at(light ? 0.945 : 0.29, Math.min(chroma, 0.07)),
    ink: at(light ? 0.27 : 0.97, light ? chroma : 0.01),
    body: at(light ? 0.42 : 0.88, light ? Math.min(chroma, 0.1) : 0.01),
    muted: at(light ? 0.52 : 0.76, light ? Math.min(chroma, 0.06) : 0.01),
    action: at(brand.L),
    'action-hover': input.brand,
    'on-action': '',
    'action-text': at(brand.L),
    'action-light': at(brand.L),
    highlight: input.highlight ?? fromLch({ L: 0.88, C: 0.17, H: 95 }),
    'on-highlight': '',
    dark: at(light ? 0.32 : 0.13, Math.min(chroma, 0.09)),
    deeper: at(light ? 0.24 : 0.09, Math.min(chroma, 0.08)),
    'on-dark': at(light ? 0.98 : 0.96, 0.01),
    'on-dark-soft': at(light ? 0.86 : 0.82, 0.01),
    line: '',
    'line-strong': '',
    field: light ? at(1, 0) : at(0.26, Math.min(chroma, 0.04)),
    'input-border': '',
    error: fromLch({ L: light ? 0.5 : 0.72, C: 0.19, H: 25 }),
    scrim: at(0.2, 0.04),
  };

  const lightBands = (): string[] => [roles.bg, roles.surface, roles.tint];
  const darkBands = (): string[] => [roles.dark, roles.deeper];
  const passes = (hex: string, grounds: string[], min: number): boolean => grounds.every((g) => contrast(hex, g) >= min);
  const move = (hex: string, direction: 1 | -1): string => {
    const c = toLch(hex);
    const L = c.L + direction * 0.02;
    return L < 0.03 || L > 0.99 ? hex : fromLch({ L, C: c.C, H: c.H });
  };
  /**
   * Steps a colour in one direction until it passes. Returns '' when nothing passes.
   * The hue and the chroma stay those of `start`. Every step is written as hex, which is rounded, so reading
   * them back from each step would let the hue bend a little more at every step.
   */
  const until = (start: string, direction: 1 | -1, ok: (hex: string) => boolean): string => {
    const from = toLch(start);
    let L = from.L;
    let hex = start;
    for (let i = 0; i < 60; i++) {
      if (ok(hex)) return hex;
      L += direction * 0.02;
      if (L < 0.03 || L > 0.99) break;
      hex = fromLch({ L, C: from.C, H: from.H });
    }
    return ok(hex) ? hex : '';
  };
  /** Changes one role in small steps until it passes. Falls back when nothing passes. */
  const settle = (role: Role, direction: 1 | -1, ok: (hex: string) => boolean, fallback: string): void => {
    const fixed = until(roles[role], direction, ok);
    if (!fixed) fallbacks.push(role);
    roles[role] = fixed || fallback;
  };
  const towardText = light ? -1 : 1; // the direction that makes text easier to read on the three bands

  // 1. Text on the three bands. If the tint band is too strong for text, it gives way first.
  for (let i = 0; i < 60 && ![roles.ink, roles.body, roles.muted].every((t) => passes(t, [roles.tint], 4.5)); i++) {
    const next = move(roles.tint, light ? 1 : -1);
    if (next === roles.tint) break;
    roles.tint = next;
  }
  const plainText = at(light ? 0.27 : 0.97, 0.01);
  const readable = (hex: string): boolean => passes(hex, lightBands(), 4.5);
  settle('ink', towardText, readable, plainText);
  settle('body', towardText, readable, plainText);
  settle('muted', towardText, readable, plainText);

  // 2. Accent text on the three bands, and accent text on the dark bands.
  settle('action-text', towardText, readable, roles.ink);
  settle('action-light', 1, (hex) => passes(hex, darkBands(), 4.5), roles['on-dark']);

  // 3. The action fill: text must be able to sit on it. Hover moves away from that text.
  const textFor = (fill: string): string => (contrast(roles['on-dark'], fill) >= contrast(roles.ink, fill) ? roles['on-dark'] : roles.ink);
  const fillOk = (fill: string): boolean => contrast(textFor(fill), fill) >= 4.5;
  let fill = roles.action;
  if (!fillOk(fill)) {
    // Dark text wants a lighter fill. Light text wants a darker one. Then the other way.
    const first = textFor(fill) === roles.ink ? 1 : -1;
    fill = until(fill, first, fillOk) || until(roles.action, first === 1 ? -1 : 1, fillOk) || at(0.5, 0.03);
    if (!fillOk(fill)) fallbacks.push('action');
  }
  roles.action = fill;
  roles['on-action'] = textFor(fill);
  const hover = move(fill, roles['on-action'] === roles.ink ? 1 : -1);
  roles['action-hover'] = contrast(roles['on-action'], hover) >= 4.5 ? hover : fill;

  // 4. The highlight: a light one with dark text. A dark highlight lightens until that works.
  const darkText = at(0.27, light ? chroma : 0.08);
  roles['on-highlight'] = contrast(roles['on-dark'], roles.highlight) > contrast(roles.ink, roles.highlight) ? roles['on-dark'] : roles.ink;
  if (contrast(roles['on-highlight'], roles.highlight) < 4.5) {
    const lighter = until(roles.highlight, 1, (hex) => contrast(darkText, hex) >= 4.5);
    roles.highlight = lighter || fromLch({ L: 0.88, C: 0.17, H: 95 });
    roles['on-highlight'] = darkText;
    if (!lighter) fallbacks.push('highlight');
  }

  // 5. Lines, the field border, the error colour and soft text on dark bands.
  roles.line = mix(roles.bg, roles.ink, 0.12);
  roles['line-strong'] = mix(roles.bg, roles.ink, 0.24);
  roles['input-border'] = roles.muted;
  settle('input-border', towardText, (hex) => passes(hex, [...lightBands(), roles.field], 3), roles.muted);
  settle('error', towardText, (hex) => passes(hex, [...lightBands(), roles.field], 4.5), roles.ink);
  settle('on-dark-soft', 1, (hex) => passes(hex, darkBands(), 4.5), roles['on-dark']);

  return { roles, pairs: verifyColourSet(roles), fallbacks };
}
