import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../src/site/themes';

const signature = (t: (typeof THEMES)[number]) =>
  [t.base, t.fonts.display, t.fonts.body, t.traits.corners, t.traits.depth, t.traits.motion, t.traits.headings];

describe('the ten themes', () => {
  it('are all there', () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(['bold', 'clean-modern', 'corporate', 'creative', 'luxury', 'nature', 'playful', 'retro', 'sunlit', 'warm']);
  });

  it('differ from each other in at least three visible traits', () => {
    for (const a of THEMES) {
      for (const b of THEMES) {
        if (a.id >= b.id) continue;
        const differing = signature(a).filter((value, i) => value !== signature(b)[i]).length;
        expect(differing, `${a.id} against ${b.id}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('declare the corner style their stylesheet really uses', () => {
    const radius = { pill: 'var(--radius-pill)', round: 'var(--radius-md)', sharp: 'var(--radius-sm)' } as const;
    for (const theme of THEMES) {
      const css = readFileSync(`src/site/themes/styles/${theme.id}.css`, 'utf8');
      expect(/--btn-radius:\s*([^;]+);/.exec(css)?.[1]?.trim(), theme.id).toBe(radius[theme.traits.corners]);
    }
  });
});
