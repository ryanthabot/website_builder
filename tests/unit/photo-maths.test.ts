import { describe, expect, it } from 'vitest';
import { targetSize } from '../../src/builder/photos/process';

describe('targetSize', () => {
  it('leaves a small photo alone', () => {
    expect(targetSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('shrinks a large photo to its longest side', () => {
    expect(targetSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(targetSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('shrinks to a thumbnail', () => {
    expect(targetSize(1600, 1200, 320)).toEqual({ width: 320, height: 240 });
  });
});
