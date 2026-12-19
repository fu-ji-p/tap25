import { describe, expect, it } from 'vitest';
import { NUMBER_TOUCH_PENALTY_MS } from '../src/config';
import {
  createNumberTouch,
  isDone,
  tapNumberTouch,
  totalTimeMs,
  versusWinner,
  type NumberTouchState,
} from '../src/core/numberTouch';
import { createRng } from '../src/core/rng';

const indexOf = (s: NumberTouchState, n: number) => s.layout.indexOf(n);

describe('numberTouch', () => {
  it('配置は 1〜25 を重複なく含み、シードで再現できる', () => {
    const a = createNumberTouch(createRng(10));
    const b = createNumberTouch(createRng(10));
    expect(a.layout).toEqual(b.layout);
    expect(new Set(a.layout).size).toBe(25);
    expect(a.next).toBe(1);
    expect(a.misses).toBe(0);
  });

  it('正解で次の数字が進む', () => {
    const s0 = createNumberTouch(createRng(1));
    const { state, result } = tapNumberTouch(s0, indexOf(s0, 1));
    expect(result).toBe('correct');
    expect(state.next).toBe(2);
    expect(state.misses).toBe(0);
    expect(isDone(state, indexOf(s0, 1))).toBe(true);
  });

  it('不正解でミス数とペナルティが増え、次の数字は変わらない', () => {
    const s0 = createNumberTouch(createRng(2));
    const { state, result } = tapNumberTouch(s0, indexOf(s0, 5));
    expect(result).toBe('wrong');
    expect(state.next).toBe(1);
    expect(state.misses).toBe(1);
    expect(state.penaltyMs).toBe(NUMBER_TOUCH_PENALTY_MS);
    const again = tapNumberTouch(state, indexOf(s0, 9));
    expect(again.state.misses).toBe(2);
    expect(again.state.penaltyMs).toBe(2 * NUMBER_TOUCH_PENALTY_MS);
  });

  it('押下済みのマスは何も起きない（ペナルティなし）', () => {
    const s0 = createNumberTouch(createRng(3));
    const s1 = tapNumberTouch(s0, indexOf(s0, 1)).state;
    const r = tapNumberTouch(s1, indexOf(s0, 1));
    expect(r.result).toBe('ignored');
    expect(r.state).toBe(s1);
  });

  it('25 でクリア状態になり、以降のタップは無視される', () => {
    let s = createNumberTouch(createRng(4));
    let last = '';
    for (let n = 1; n <= 25; n++) {
      const r = tapNumberTouch(s, indexOf(s, n));
      s = r.state;
      last = r.result;
      if (n < 25) expect(r.result).toBe('correct');
    }
    expect(last).toBe('cleared');
    expect(s.cleared).toBe(true);
    expect(s.next).toBe(26);
    expect(tapNumberTouch(s, 0).result).toBe('ignored');
  });

  it('タイムは経過時間 + ペナルティ', () => {
    const s0 = createNumberTouch(createRng(5));
    const s1 = tapNumberTouch(s0, indexOf(s0, 3)).state;
    expect(totalTimeMs(s1, 12345)).toBe(12345 + NUMBER_TOUCH_PENALTY_MS);
  });

  it('範囲外のマスは無視される', () => {
    const s0 = createNumberTouch(createRng(6));
    expect(tapNumberTouch(s0, 99).result).toBe('ignored');
  });
});

describe('versusWinner', () => {
  it('タイムが短いほうが勝ち', () => {
    expect(versusWinner(10000, 12000)).toBe(1);
    expect(versusWinner(15000, 9000)).toBe(2);
  });

  it('表示（0.01 秒）が同じなら引き分け', () => {
    expect(versusWinner(12340, 12340)).toBe(0);
    expect(versusWinner(12341, 12349)).toBe(0);
    expect(versusWinner(12349, 12350)).toBe(1);
  });
});
