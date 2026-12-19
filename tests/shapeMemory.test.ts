import { describe, expect, it } from 'vitest';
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
  type ShapeMemoryState,
} from '../src/core/shapeMemory';

function answerExactly(s: ShapeMemoryState): ShapeMemoryState {
  let st = startInput(s);
  for (const i of st.target) st = toggleCell(st, i);
  return st;
}

describe('shapeMemory', () => {
  it('点灯数はレベル + 2、上限 15', () => {
    expect(litCount(1)).toBe(3);
    expect(litCount(2)).toBe(4);
    expect(litCount(12)).toBe(14);
    expect(litCount(13)).toBe(15);
    expect(litCount(14)).toBe(15);
    expect(litCount(100)).toBe(15);
  });

  it('各レベルの点灯マスはレベルに応じた個数で、重複なく盤面内', () => {
    const rng = createRng(1);
    let s = createShapeMemory(rng);
    for (let lv = 1; lv <= 30; lv++) {
      expect(s.level).toBe(lv);
      expect(s.target).toHaveLength(Math.min(lv + 2, 15));
      expect(new Set(s.target).size).toBe(s.target.length);
      s.target.forEach((i) => {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(25);
      });
      const done = submitShapeMemory(answerExactly(s));
      expect(done.result).toBe('success');
      expect(lastClearedLevel(done.state)).toBe(lv);
      s = nextLevel(done.state, rng);
      expect(selectedCount(s)).toBe(0);
    }
  });

  it('表示中は切り替えできない', () => {
    const s = createShapeMemory(createRng(2));
    expect(toggleCell(s, 0)).toBe(s);
  });

  it('タップで点灯／消灯が切り替わる', () => {
    let s = startInput(createShapeMemory(createRng(3)));
    s = toggleCell(s, 4);
    expect(s.answer[4]).toBe(true);
    expect(selectedCount(s)).toBe(1);
    s = toggleCell(s, 4);
    expect(s.answer[4]).toBe(false);
    expect(selectedCount(s)).toBe(0);
  });

  it('完全一致のみ成功：1 個足りない／1 個多いは失敗', () => {
    const base = createShapeMemory(createRng(4));
    const exact = answerExactly(base);

    const missing = toggleCell(exact, base.target[0] ?? 0);
    const r1 = submitShapeMemory(missing);
    expect(r1.result).toBe('fail');
    expect(r1.diff.missed).toEqual([base.target[0]]);
    expect(r1.diff.extra).toEqual([]);

    const outside = Array.from({ length: 25 }, (_, i) => i).find((i) => !base.target.includes(i)) ?? 0;
    const more = toggleCell(exact, outside);
    const r2 = submitShapeMemory(more);
    expect(r2.result).toBe('fail');
    expect(r2.diff.extra).toEqual([outside]);
    expect(r2.state.phase).toBe('over');
    expect(lastClearedLevel(r2.state)).toBe(0);
  });

  it('全部点灯させても成功しない', () => {
    let s = startInput(createShapeMemory(createRng(5)));
    for (let i = 0; i < 25; i++) s = toggleCell(s, i);
    expect(submitShapeMemory(s).result).toBe('fail');
  });

  it('diffAnswer は正解・押し忘れ・よけいを分ける', () => {
    const answer = Array.from({ length: 25 }, (_, i) => i === 1 || i === 2 || i === 9);
    expect(diffAnswer([1, 3, 9], answer)).toEqual({ correct: [1, 9], missed: [3], extra: [2] });
  });

  it('入力中以外の判定は無視される', () => {
    const s = createShapeMemory(createRng(6));
    expect(submitShapeMemory(s).result).toBe('ignored');
  });

  it('同じシードなら同じ形', () => {
    expect(createShapeMemory(createRng(7)).target).toEqual(createShapeMemory(createRng(7)).target);
  });
});
