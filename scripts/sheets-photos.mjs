// The example photographs of the sheets (issue #265). A sheet puts a photograph in every photo slot, so that the owner
// signs the look of a finished site; the repository holds none. The photographs come from Unsplash, whose licence lets
// them be used freely, and stay under artifacts/, which is never committed: CI has none, and a sheet there shows the
// page's own quiet placeholder in each slot instead.
//
// Usage: node scripts/sheets-photos.mjs
//
// Writes artifacts/sheets-photos/<n>.jpg, at most 1600 pixels wide.
//
// A slot takes the photograph whose number is the slot's own (tests/sweep/sweep.ts): the first slot of a layout takes
// 1, the second 2, and so on, and the list starts again after the last. They are chosen for the example business of the
// wording, Northside Home Services: houses, work in a home, the people who do it, and its owner.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PHOTOS = [
  // A modern house, from the garden.
  'photo-1600585154340-be6161a56a0c',
  // A lawn in front of a building.
  'photo-1600566753190-17f0baa2a6c3',
  // A house in wood and dark panels.
  'photo-1556911220-bff31c812dba',
  // A white kitchen.
  'photo-1504307651254-35680f356dfd',
  // A building site, seen from above.
  'photo-1589939705384-5185137a7f0f',
  // A carpenter at a bench.
  'photo-1530124566582-a618bc2615dc',
  // Tools in a rack.
  'photo-1521737604893-d14cc237f11d',
  // A team, around a table.
  'photo-1560250097-0b93528c311a',
  // A portrait of a man in a suit.
  'photo-1573496359142-b8d87734a5a2',
  // A portrait of a woman in a suit.
  'photo-1558904541-efa843a96f01',
];

const OUT = 'artifacts/sheets-photos';
mkdirSync(OUT, { recursive: true });
for (const [index, id] of PHOTOS.entries()) {
  const url = `https://images.unsplash.com/${id}?w=1600&q=80&fm=jpg&fit=crop`;
  const answer = await globalThis.fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}.`);
  const file = join(OUT, `${index + 1}.jpg`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (bytes.length < 10_000) throw new Error(`${url} gave ${bytes.length} bytes, which is no photograph.`);
  writeFileSync(file, bytes);
  console.log(`${file}: ${bytes.length} bytes`);
}
