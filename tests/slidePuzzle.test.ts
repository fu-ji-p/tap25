import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import {
  correctCount,
  isSolved,
  neighbors,
  shufflePuzzle,
  slide,
  solvedPuzzle,
  type SlidePuzzleState,
} from '../src/core/slidePuzzle';

/** 並びの転倒数の偶奇と空きの行から、解けるかを判定する（検算用） */
function solvable(s: SlidePuzzleState): boolean {
  const n = s.tiles.length;
  const list = s.tiles.filter((t) => t !== n - 1);
  let inv = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i]! > list[j]!) inv++;
  if (s.size % 2 === 1) return inv % 2 === 0;
  const blankRowFromBottom = s.size - Math.floor(s.blank / s.size);
  return (inv + blankRowFromBottom) % 2 === 1;
}

describe('slidePuzzle', () => {
  it('そろった状態は空きが右下', () => {
    const s = solvedPuzzle(4);
    expect(s.tiles).toEqual([...Array(16).keys()]);
    expect(s.blank).toBe(15);
    expect(isSolved(s)).toBe(true);
    expect(correctCount(s)).toBe(15);
  });

  it('となりのタイルを空きへ動かす', () => {
    const r = slide(solvedPuzzle(4), 14);
    expect(r.moved).toEqual([{ from: 14, to: 15 }]);
    expect(r.state.blank).toBe(14);
    expect(r.state.tiles[15]).toBe(14);
    expect(r.state.moves).toBe(1);
    expect(r.solved).toBe(false);
    // 戻すとそろう
    const back = slide(r.state, 15);
    expect(back.solved).toBe(true);
    expect(back.state.moves).toBe(2);
  });

  it('同じ行・列なら、間のタイルもまとめて動く', () => {
    const row = slide(solvedPuzzle(4), 12);
    expect(row.moved).toEqual([
      { from: 14, to: 15 },
      { from: 13, to: 14 },
      { from: 12, to: 13 },
    ]);
    expect(row.state.tiles.slice(12)).toEqual([15, 12, 13, 14]);
    expect(row.state.moves).toBe(3);
    const col = slide(solvedPuzzle(5), 4);
    expect(col.moved.map((m) => m.to)).toEqual([24, 19, 14, 9]);
    expect(col.state.blank).toBe(4);
    expect(col.state.tiles.filter((_, i) => i % 5 === 4)).toEqual([24, 4, 9, 14, 19]);
  });

  it('空き・ちがう行列・範囲外は動かない', () => {
    const s = solvedPuzzle(4);
    for (const i of [15, 0, 5, 10, -1, 16, 1.5]) {
      const r = slide(s, i);
      expect(r.moved).toEqual([]);
      expect(r.state).toBe(s);
    }
  });

  it('neighbors は盤面の端をこえない', () => {
    expect(neighbors(0, 4).sort((a, b) => a - b)).toEqual([1, 4]);
    expect(neighbors(15, 4).sort((a, b) => a - b)).toEqual([11, 14]);
    expect(neighbors(7, 4).sort((a, b) => a - b)).toEqual([3, 6, 11]);
  });

  it.each([4, 5, 6])('%i×%i：混ぜた盤面は解けて、空きは右下、手数 0、そろっていない', (size) => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = shufflePuzzle(createRng(seed), size);
      expect(s.size).toBe(size);
      expect([...s.tiles].sort((a, b) => a - b)).toEqual([...Array(size * size).keys()]);
      expect(s.blank).toBe(size * size - 1);
      expect(s.tiles[s.blank]).toBe(size * size - 1);
      expect(s.moves).toBe(0);
      expect(isSolved(s)).toBe(false);
      expect(correctCount(s)).toBeLessThanOrEqual(Math.floor((size * size - 1) / 2));
      expect(solvable(s)).toBe(true);
    }
  });

  it('同じシードなら同じ並び', () => {
    expect(shufflePuzzle(createRng(9), 5).tiles).toEqual(shufflePuzzle(createRng(9), 5).tiles);
    expect(shufflePuzzle(createRng(9), 5).tiles).not.toEqual(shufflePuzzle(createRng(10), 5).tiles);
  });
});
