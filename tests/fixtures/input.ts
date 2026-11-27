import { readFileSync } from 'node:fs';
import type { GenerateInput } from '../../src/site/generator/project';
import { seed } from './seed';

/** A valid 1 by 1 WebP, used wherever a test needs a real photo. */
export const TEST_WEBP = Uint8Array.from(
  atob('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'),
  (c) => c.charCodeAt(0),
);

export const HERO_SHAPES = [
  ['hero-phone', 640], ['hero-phone', 750], ['hero-phone', 960],
  ['hero-tall', 640], ['hero-tall', 960], ['hero-tall', 1280],
] as const;
/** The logo of every wording but the smallest (B.5 gives it the id `p-logo-0`), at the one width of its shape (E.1). */
export const LOGO = { photoId: 'p-logo-0', shapeId: 'avatar', width: 160 } as const;

export function projectInput(size: 'default' | 'long' | 'min' | 'many' | 'special' = 'default'): GenerateInput {
  const { design, content, examples } = seed(size);
  return {
    design,
    content,
    examples,
    slug: 'northside-home-services',
    domain: 'https://northside.example',
    timeZone: 'America/Toronto',
    assets: { read: async (path) => new Uint8Array(readFileSync(path)) },
    // A rendition for every photo the wording names, so that a finished design ships no placeholder.
    renditions: [...HERO_SHAPES.map(([shapeId, width]) => ({ photoId: 'p-photo-0', shapeId, width, data: TEST_WEBP })), { ...LOGO, data: TEST_WEBP }],
    handoff: {
      libraryVersion: 'test',
      createdAt: '2026-11-24T12:00:00.000Z',
      version: 3,
      approvedAt: '2026-11-24T13:00:00.000Z',
      contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Home Services', town: 'Northside' },
      conversation: [{ author: 'client', body: 'Can the hero photo be on the left?', createdAt: '2026-11-24T12:30:00.000Z' }],
    },
  };
}

/** The seed, with a tagline and a hero sentence of a known length. The tests of the title and the description build on it. */
export function projectInputWithFittingWording(size: 'default' | 'long' | 'min' | 'many' = 'default'): GenerateInput {
  const input = projectInput(size);
  const hero = input.design.sections.find((section) => section.type === 'hero')!;
  input.content.site.tagline = 'Done well, every time.';
  input.content.sections[hero.id] = { ...input.content.sections[hero.id], subheadline: 'A sentence of a known length between seventy and one hundred and sixty characters.' } as (typeof input.content.sections)[string];
  return input;
}
