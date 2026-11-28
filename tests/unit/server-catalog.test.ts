import { expect, test } from 'vitest';
import { catalog } from '../../src/site/contract/catalog';
import { catalog as onTheServer } from '../../src/server/catalog';
import { SECTION_TYPES } from '../../src/site/spec/design';

test("the server's catalog is the catalog", () => {
  for (const type of SECTION_TYPES) expect(onTheServer.layouts.layoutsOf(type), type).toEqual(catalog.layouts.layoutsOf(type));
  expect([...onTheServer.themeIds]).toEqual([...catalog.themeIds]);
  expect([...onTheServer.presetIds]).toEqual([...catalog.presetIds]);
});
