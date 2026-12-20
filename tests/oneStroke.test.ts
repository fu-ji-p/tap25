import { describe, expect, it } from 'vitest';
import {
  createStrokePuzzle,
  findPath,
  isComplete,
  isStuck,
  isValidState,
  neighbors,
  openCount,
  startStroke,
  stepStroke,
  undoStroke,
  type StrokeState,
} from '../src/core/oneStroke';
import { createRng } from '../src/core/rng';

describe('oneStroke', () => {
  it('となりは 上下左右だけ', () => {
    expect(neighbors(4, 0).sort()).toEqual([1, 4]);
    expect(neighbors(4, 5).sort((a, b) => a - b)).toEqual([1, 4, 6, 9]);
    expect(neighbors(4, 15).sort((a, b) => a - b)).toEqual([11, 14]);
  });

  it('つくった もんだいは かならず とける（答えが 全マスを 1 回ずつ 通る）', () => {
    for (const [size, walls] of [[4, 2], [5, 3], [6, 4]] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const p = createStrokePuzzle(createRng(seed * 7 + size), size, walls);
        expect(p.walls).toHaveLength(walls);
        expect(p.walls).not.toContain(p.start);
        expect(p.solution).toHaveLength(openCount(p));
        expect(p.solution[0]).toBe(p.start);
        const s: StrokeState = { ...p, path: p.solution };
        expect(isValidState(s)).toBe(true);
        expect(isComplete(s)).toBe(true);
      }
    }
  });

  it('となりの あいた マスへ すすみ、通った マスを えらぶと そこまで もどる', () => {
    let s = startStroke({ size: 4, walls: [15], start: 0 });
    let r = stepStroke(s, 1);
    expect(r.move.kind).toBe('extend');
    s = stepStroke(stepStroke(r.state, 2).state, 6).state;
    expect(s.path).toEqual([0, 1, 2, 6]);
    // となりでない
    expect(stepStroke(s, 12).move.kind).toBe('far');
    // かべ・いまの マス
    expect(stepStroke(s, 15).move.kind).toBe('ignored');
    expect(stepStroke(s, 6).move.kind).toBe('ignored');
    // 通った マスまで もどる
    r = stepStroke(s, 1);
    expect(r.move).toEqual({ kind: 'back', removed: 2 });
    expect(r.state.path).toEqual([0, 1]);
    expect(undoStroke(r.state).path).toEqual([0]);
    expect(undoStroke(undoStroke(r.state)).path).toEqual([0]);
  });

  it('いきどまりが わかる', () => {
    // 0→1→5→4 で 4 の となり（0,5,8）のうち 8 は あいているので まだ
    let s: StrokeState = { size: 4, walls: [], start: 0, path: [0, 1, 5, 4] };
    expect(isStuck(s)).toBe(false);
    // 8 が かべなら いきどまり
    s = { ...s, walls: [8] };
    expect(isStuck(s)).toBe(true);
  });

  it('おかしい 道は みとめない', () => {
    const base = { size: 4, walls: [5], start: 0 };
    expect(isValidState({ ...base, path: [0, 1, 2] })).toBe(true);
    expect(isValidState({ ...base, path: [1, 2] })).toBe(false); // スタートから でない
    expect(isValidState({ ...base, path: [0, 2] })).toBe(false); // となりでない
    expect(isValidState({ ...base, path: [0, 1, 5] })).toBe(false); // かべ
    expect(isValidState({ ...base, path: [0, 1, 0] })).toBe(false); // 2 回目
    expect(isValidState({ ...base, walls: [0], path: [0] })).toBe(false); // スタートが かべ
  });

  it('とけない ばめんでは 道が 見つからない', () => {
    // 2×2 の まんなか…はないので、4×4 で 角を かこむ（0 の となり 1・4 を かべ）と 0 から 出られない
    expect(findPath(4, new Set([1, 4]), 0, createRng(1))).toBeNull();
  });

  it('同じ seed なら 同じ もんだい', () => {
    expect(createStrokePuzzle(createRng(3), 5, 3)).toEqual(createStrokePuzzle(createRng(3), 5, 3));
  });
});
