import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, cellCountOf, type Difficulty } from '../src/config';
import { createRng } from '../src/core/rng';
import {
  createShapeMemory,
  diffAnswer,
  lastClearedLevel,
  litCount,
  nextLevel,
  selectedCount,
  startInput,
  submitShapeMemory,
  toggleCell,
  type ShapeMemoryBoard,
  type ShapeMemoryState,
} from '../src/core/shapeMemory';

const boardOf = (d: Difficulty): ShapeMemoryBoard => ({ cellCount: cellCountOf(d), maxLit: DIFFICULTIES[d].shapeMaxLit });
const NORMAL = boardOf('normal');

function answerExactly(s: ShapeMemoryState): ShapeMemoryState {
  let st = startInput(s);
  for (const i of st.target) st = toggleCell(st, i);
  return st;
}

describe('shapeMemory', () => {
  it('ふつう：点灯数はレベル + 2、上限 15', () => {
    expect(litCount(1, NORMAL)).toBe(3);
    expect(litCount(2, NORMAL)).toBe(4);
    expect(litCount(12, NORMAL)).toBe(14);
    expect(litCount(13, NORMAL)).toBe(15);
    expect(litCount(14, NORMAL)).toBe(15);
    expect(litCount(100, NORMAL)).toBe(15);
  });

  it('かんたんは上限 10、むずかしいは上限 22', () => {
    expect(litCount(1, boardOf('easy'))).toBe(3);
    expect(litCount(8, boardOf('easy'))).toBe(10);
    expect(litCount(50, boardOf('easy'))).toBe(10);
    expect(litCount(1, boardOf('hard'))).toBe(3);
    expect(litCount(20, boardOf('hard'))).toBe(22);
    expect(litCount(50, boardOf('hard'))).toBe(22);
  });

  it('上限が盤面より大きくても、マス数を超えない', () => {
    expect(litCount(100, { cellCount: 16, maxLit: 99 })).toBe(16);
  });

  it.each(['easy', 'normal', 'hard'] as const)('%s：各レベルの点灯マスは決まった個数で、重複なく盤面内', (d) => {
    const board = boardOf(d);
    const rng = createRng(1);
    let s = createShapeMemory(rng, board);
    for (let lv = 1; lv <= 30; lv++) {
      expect(s.level).toBe(lv);
      expect(s.answer).toHaveLength(board.cellCount);
      expect(s.target).toHaveLength(Math.min(lv + 2, board.maxLit));
      expect(new Set(s.target).size).toBe(s.target.length);
      s.target.forEach((i) => {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(board.cellCount);
      });
      const done = submitShapeMemory(answerExactly(s));
      expect(done.result).toBe('success');
      expect(lastClearedLevel(done.state)).toBe(lv);
      s = nextLevel(done.state, rng);
      expect(selectedCount(s)).toBe(0);
    }
  });

  it('表示中は切り替えできない', () => {
    const s = createShapeMemory(createRng(2), NORMAL);
    expect(toggleCell(s, 0)).toBe(s);
  });

  it('タップで点灯／消灯が切り替わり、盤面外は無視', () => {
    let s = startInput(createShapeMemory(createRng(3), boardOf('easy')));
    s = toggleCell(s, 4);
    expect(s.answer[4]).toBe(true);
    expect(selectedCount(s)).toBe(1);
    s = toggleCell(s, 4);
    expect(s.answer[4]).toBe(false);
    expect(toggleCell(s, 16)).toBe(s);
  });

  it('完全一致のみ成功：1 個足りない／1 個多いは失敗', () => {
    const base = createShapeMemory(createRng(4), NORMAL);
    const exact = answerExactly(base);

    const missing = toggleCell(exact, base.target[0] ?? 0);
    const r1 = submitShapeMemory(missing);
    expect(r1.result).toBe('fail');
    expect(r1.diff.missed).toEqual([base.target[0]]);
    expect(r1.diff.extra).toEqual([]);

    const outside = Array.from({ length: 25 }, (_, i) => i).find((i) => !base.target.includes(i)) ?? 0;
    const r2 = submitShapeMemory(toggleCell(exact, outside));
    expect(r2.result).toBe('fail');
    expect(r2.diff.extra).toEqual([outside]);
    expect(r2.state.phase).toBe('over');
    expect(lastClearedLevel(r2.state)).toBe(0);
  });

  it('全部点灯させても成功しない', () => {
    let s = startInput(createShapeMemory(createRng(5), boardOf('hard')));
    for (let i = 0; i < 36; i++) s = toggleCell(s, i);
    expect(submitShapeMemory(s).result).toBe('fail');
  });

  it('diffAnswer は正解・押し忘れ・よけいを分ける', () => {
    const answer = Array.from({ length: 25 }, (_, i) => i === 1 || i === 2 || i === 9);
    expect(diffAnswer([1, 3, 9], answer)).toEqual({ correct: [1, 9], missed: [3], extra: [2] });
  });

  it('入力中以外の判定は無視される', () => {
    expect(submitShapeMemory(createShapeMemory(createRng(6), NORMAL)).result).toBe('ignored');
  });

  it('同じシードなら同じ形', () => {
    expect(createShapeMemory(createRng(7), NORMAL).target).toEqual(createShapeMemory(createRng(7), NORMAL).target);
  });
});
