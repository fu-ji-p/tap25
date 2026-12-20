import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import {
  JIGSAW_5,
  boxRegions,
  conflicts,
  countSolutions,
  createSudoku,
  isSolved,
  jigsawRegions,
  makeSolution,
} from '../src/core/sudoku';

const sizes = (regions: number[], size: number) => {
  const c = Array<number>(size).fill(0);
  regions.forEach((r) => c[r]!++);
  return c;
};

describe('sudoku', () => {
  it('四角い かこみ：4×4 は 2×2、6×6 は よこ 3 × たて 2', () => {
    expect(boxRegions(4)).toEqual([0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3]);
    const r6 = boxRegions(6);
    expect(r6.slice(0, 6)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(r6.slice(6, 12)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(r6.slice(12, 18)).toEqual([2, 2, 2, 3, 3, 3]);
    expect(sizes(r6, 6)).toEqual([6, 6, 6, 6, 6, 6]);
  });

  it('5×5 の かこみは どれも 5 マス × 5 こで、回しても うらがえしても 答えが 作れる', () => {
    for (const layout of JIGSAW_5) {
      for (let t = 0; t < 8; t++) {
        const r = jigsawRegions(layout, 5, t);
        expect(sizes(r, 5)).toEqual([5, 5, 5, 5, 5]);
        const sol = makeSolution(5, r, createRng(t + 1));
        expect(sol).not.toBeNull();
        expect(isSolved(5, r, sol!)).toBe(true);
      }
    }
  });

  it('もんだいは 答えが 1 つだけで、はじめの 数字は 答えと 同じ', () => {
    for (const [size, givens] of [[4, 6], [5, 10], [6, 15]] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const p = createSudoku(createRng(seed * 13 + size), size, givens);
        expect(isSolved(size, p.regions, p.solution)).toBe(true);
        expect(countSolutions(size, p.regions, p.givens)).toBe(1);
        const n = p.givens.filter((v) => v !== 0).length;
        expect(n).toBeGreaterThanOrEqual(givens);
        expect(n).toBeLessThan(size * size);
        p.givens.forEach((v, i) => v && expect(v).toBe(p.solution[i]));
      }
    }
  });

  it('ぶつかりを 見つける', () => {
    const r = boxRegions(4);
    const g = Array<number>(16).fill(0);
    g[0] = 1;
    g[3] = 1; // おなじ よこ
    g[5] = 2;
    g[13] = 2; // おなじ たて
    g[10] = 3;
    g[15] = 3; // おなじ かこみ
    g[6] = 4; // ぶつからない
    expect([...conflicts(4, r, g)].sort((a, b) => a - b)).toEqual([0, 3, 5, 10, 13, 15]);
    expect(isSolved(4, r, g)).toBe(false);
  });

  it('同じ seed なら 同じ もんだい', () => {
    expect(createSudoku(createRng(5), 6, 15)).toEqual(createSudoku(createRng(5), 6, 15));
  });
});
