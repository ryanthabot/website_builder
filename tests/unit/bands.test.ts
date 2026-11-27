import { describe, expect, it } from 'vitest';
import { resolveBands } from '../../src/site/contract/bands';
import type { Band } from '../../src/site/contract/section';

describe('resolveBands', () => {
  it('keeps every band that differs from the one above', () => {
    expect(resolveBands(['page', 'tint', 'page', 'dark', 'surface'])).toEqual(['page', 'tint', 'page', 'dark', 'surface']);
  });

  it('sends the second of two equal bands back to the page background, unless both are the page background', () => {
    const input: Band[] = ['tint', 'tint', 'dark', 'dark', 'surface', 'surface', 'page', 'page'];
    expect(resolveBands(input)).toEqual(['tint', 'page', 'dark', 'page', 'surface', 'page', 'page', 'page']);
  });
});
