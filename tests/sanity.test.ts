import { describe, expect, it } from 'vitest';
import { CELL_COUNT } from '../src/config';

describe('config', () => {
  it('盤面は 25 マス', () => {
    expect(CELL_COUNT).toBe(25);
  });
});
