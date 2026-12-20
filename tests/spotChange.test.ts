import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { diffCells, isChanged, makeRound, pieceCount, type SpotBoard } from '../src/core/spotChange';

const easy: SpotBoard = { cellCount: 16, start: 3, max: 10, kinds: 3 };
const hard: SpotBoard = { cellCount: 36, start: 5, max: 22, kinds: 5 };

describe('spotChange', () => {
  it('もようの数は レベルごとに 1 つずつ ふえ、上限で とまる', () => {
    expect(pieceCount(1, easy)).toBe(3);
    expect(pieceCount(2, easy)).toBe(4);
    expect(pieceCount(8, easy)).toBe(10);
    expect(pieceCount(50, easy)).toBe(10);
    expect(pieceCount(1, hard)).toBe(5);
    // 空きマスは かならず 1 つ 残る
    expect(pieceCount(99, { cellCount: 4, start: 3, max: 10, kinds: 2 })).toBe(3);
  });

  it('かわるのは ちょうど 1 マスで、changed が その マス', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const board = seed % 2 ? easy : hard;
      const r = makeRound(createRng(seed), 1 + (seed % 12), board);
      expect(r.before).toHaveLength(board.cellCount);
      expect(r.after).toHaveLength(board.cellCount);
      expect(diffCells(r.before, r.after)).toEqual([r.changed]);
      expect(isChanged(r, r.changed)).toBe(true);
      expect(isChanged(r, (r.changed + 1) % board.cellCount)).toBe(false);
    }
  });

  it('もようの数と 種類が 決まりどおり', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const level = 1 + (seed % 10);
      const r = makeRound(createRng(seed), level, hard);
      const n = r.before.filter((k) => k !== null).length;
      expect(n).toBe(pieceCount(level, hard));
      for (const k of [...r.before, ...r.after]) if (k !== null) expect(k >= 0 && k < hard.kinds).toBe(true);
      const b = r.before[r.changed];
      const a = r.after[r.changed];
      if (r.kind === 'add') expect(b === null && a !== null).toBe(true);
      if (r.kind === 'remove') expect(b !== null && a === null).toBe(true);
      if (r.kind === 'swap') expect(b !== null && a !== null && a !== b).toBe(true);
    }
  });

  it('ふえる・きえる・かわる の 3 とおりが どれも 出る', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) seen.add(makeRound(createRng(seed), 3, easy).kind);
    expect([...seen].sort()).toEqual(['add', 'remove', 'swap']);
  });

  it('種類が 1 つなら べつの もようには ならない', () => {
    for (let seed = 1; seed <= 50; seed++)
      expect(makeRound(createRng(seed), 2, { ...easy, kinds: 1 }).kind).not.toBe('swap');
  });

  it('同じ seed なら 同じ もんだい', () => {
    expect(makeRound(createRng(7), 4, easy)).toEqual(makeRound(createRng(7), 4, easy));
  });
});
