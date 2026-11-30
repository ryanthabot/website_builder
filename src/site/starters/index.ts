import type { Starter } from './types';

/**
 * The industry groups of vision.md ("Target users"), in the order a visitor meets them. An id is the name of the
 * folder that holds the group's starting designs, and the `industry` of each of them. Never renamed.
 */
export const INDUSTRIES: { id: string; name: string }[] = [
  { id: 'home-services', name: 'Home services and trades' },
  { id: 'food', name: 'Restaurants, cafés and food' },
  { id: 'retail', name: 'Shops' },
  { id: 'beauty', name: 'Beauty and wellness' },
  { id: 'health', name: 'Health, fitness and care' },
  { id: 'professional', name: 'Professional services' },
  { id: 'creative-events', name: 'Creative services and events' },
  { id: 'pets', name: 'Pet services' },
  { id: 'auto', name: 'Auto services' },
  { id: 'teaching', name: 'Teaching and lessons' },
];

/** Every starting design, one file each: `<industry>/<n>.json`. The folder of the sample photographs (`samples/`) holds a manifest of its own, which is no design. */
const files = import.meta.glob<Starter>('./*/[0-9].json', { eager: true, import: 'default' });

/** Where a file stands: its industry in `INDUSTRIES`, then its number. */
const placeOf = (path: string): [number, number] => {
  const [industry, file] = path.replace(/^\.\//, '').split('/');
  return [INDUSTRIES.findIndex((one) => one.id === industry), Number(/(\d+)\.json$/.exec(file ?? '')?.[1] ?? 0)];
};

/**
 * The twenty starting designs (Task 2.3): two for each industry, in the order of `INDUSTRIES`, then by number.
 * Each is a finished design with the example wording of its marketing lines and interface text; every fact is empty.
 */
export const STARTERS: Starter[] = Object.keys(files)
  .sort((a, b) => {
    const [industryA, numberA] = placeOf(a);
    const [industryB, numberB] = placeOf(b);
    return industryA - industryB || numberA - numberB;
  })
  .map((path) => files[path]!);

/** The starting design whose id is given, as "food/1", or `undefined` when there is none. */
export const getStarter = (id: string): Starter | undefined => STARTERS.find((starter) => starter.id === id);

export type { Starter };
