import { describe, expect, it } from 'vitest';
import { createRng, range1, randInt, sampleIndices, shuffle } from '../src/core/rng';

describe('rng', () => {
  it('同じシードなら同じ列になる', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('値は [0, 1) に収まる', () => {
    const r = createRng(1);
    for (let i = 0; i < 10000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('randInt は 0〜n-1 をすべて出す', () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(randInt(r, 25));
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i));
  });
});

describe('shuffle', () => {
  it('1〜25 を重複なく含む', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = shuffle(createRng(seed), range1(25));
      expect(s).toHaveLength(25);
      expect(new Set(s).size).toBe(25);
      expect([...s].sort((a, b) => a - b)).toEqual(range1(25));
    }
  });

  it('同じシードで同じ結果になる', () => {
    expect(shuffle(createRng(123), range1(25))).toEqual(shuffle(createRng(123), range1(25)));
  });

  it('シードが違えば（ほぼ）違う結果になる', () => {
    expect(shuffle(createRng(1), range1(25))).not.toEqual(shuffle(createRng(2), range1(25)));
  });

  it('元の配列を変更しない', () => {
    const src = range1(25);
    shuffle(createRng(5), src);
    expect(src).toEqual(range1(25));
  });
});

describe('sampleIndices', () => {
  it('重複なく k 個を昇順で返す', () => {
    const s = sampleIndices(createRng(9), 25, 15);
    expect(s).toHaveLength(15);
    expect(new Set(s).size).toBe(15);
    expect(s).toEqual([...s].sort((a, b) => a - b));
    s.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(25);
    });
  });
});
