import { describe, expect, it } from 'vitest';
import {
  createLightMemory,
  lastClearedLevel,
  level,
  lightTiming,
  nextLevel,
  startInput,
  tapLightMemory,
  type LightMemoryState,
} from '../src/core/lightMemory';
import { createRng } from '../src/core/rng';

/** 正しい順にすべて入力する */
function solve(s: LightMemoryState): LightMemoryState {
  let st = startInput(s);
  for (const i of st.sequence) st = tapLightMemory(st, i).state;
  return st;
}

describe('lightMemory', () => {
  it('レベル 1 は 1 個で始まる', () => {
    const s = createLightMemory(createRng(1), 25);
    expect(level(s)).toBe(1);
    expect(s.phase).toBe('showing');
    expect(s.sequence[0]).toBeGreaterThanOrEqual(0);
    expect(s.sequence[0]).toBeLessThan(25);
  });

  it('再生中は入力を受け付けない', () => {
    const s = createLightMemory(createRng(2), 25);
    const r = tapLightMemory(s, s.sequence[0] ?? 0);
    expect(r.result).toBe('ignored');
    expect(r.state).toBe(s);
  });

  it('並びがレベルごとに 1 個ずつ伸び、既存部分は変わらない', () => {
    const rng = createRng(3);
    let s = createLightMemory(rng, 25);
    for (let lv = 1; lv <= 20; lv++) {
      expect(level(s)).toBe(lv);
      const before = s.sequence.slice();
      s = solve(s);
      expect(s.phase).toBe('success');
      expect(lastClearedLevel(s)).toBe(lv);
      s = nextLevel(s, rng);
      expect(s.sequence).toHaveLength(lv + 1);
      expect(s.sequence.slice(0, lv)).toEqual(before);
      expect(s.phase).toBe('showing');
    }
  });

  it('途中の誤入力で即ゲームオーバー、記録は前のレベル', () => {
    const rng = createRng(4);
    let s = createLightMemory(rng, 25);
    for (let i = 0; i < 4; i++) s = nextLevel(solve(s), rng); // レベル 5
    expect(level(s)).toBe(5);
    let st = startInput(s);
    st = tapLightMemory(st, st.sequence[0] ?? 0).state;
    st = tapLightMemory(st, st.sequence[1] ?? 0).state;
    const wrongIndex = ((st.sequence[2] ?? 0) + 1) % 25;
    const r = tapLightMemory(st, wrongIndex);
    expect(r.result).toBe('wrong');
    expect(r.state.phase).toBe('over');
    expect(lastClearedLevel(r.state)).toBe(4);
    expect(tapLightMemory(r.state, 0).result).toBe('ignored');
  });

  it('レベル 1 で失敗すると記録は 0', () => {
    const s = startInput(createLightMemory(createRng(5), 25));
    const wrong = ((s.sequence[0] ?? 0) + 1) % 25;
    const r = tapLightMemory(s, wrong);
    expect(lastClearedLevel(r.state)).toBe(0);
  });

  it('最後の 1 個で levelClear、それ以外は correct', () => {
    const rng = createRng(6);
    let s = createLightMemory(rng, 25);
    s = nextLevel(solve(s), rng);
    s = nextLevel(solve(s), rng); // レベル 3
    let st = startInput(s);
    const results = st.sequence.map((i) => {
      const r = tapLightMemory(st, i);
      st = r.state;
      return r.result;
    });
    expect(results).toEqual(['correct', 'correct', 'levelClear']);
  });

  it('成功前に nextLevel を呼んでも変わらない', () => {
    const s = createLightMemory(createRng(7), 25);
    expect(nextLevel(s, createRng(1))).toBe(s);
  });

  it('レベル 10 以降は速くなる', () => {
    expect(lightTiming(1)).toEqual({ onMs: 500, gapMs: 250 });
    expect(lightTiming(9)).toEqual({ onMs: 500, gapMs: 250 });
    expect(lightTiming(10)).toEqual({ onMs: 350, gapMs: 150 });
    expect(lightTiming(30)).toEqual({ onMs: 350, gapMs: 150 });
  });

  it.each([16, 36])('%i マスの盤面では、すべての並びが盤面内に収まる', (n) => {
    const rng = createRng(n);
    let s = createLightMemory(rng, n);
    for (let i = 0; i < 40; i++) s = nextLevel(solve(s), rng);
    expect(s.sequence).toHaveLength(41);
    s.sequence.forEach((i) => {
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(n);
    });
    if (n === 36) expect(Math.max(...s.sequence)).toBeGreaterThanOrEqual(25);
  });

  it('同じシードなら同じ並び', () => {
    const run = () => {
      const rng = createRng(99);
      let s = createLightMemory(rng, 25);
      for (let i = 0; i < 9; i++) s = nextLevel(solve(s), rng);
      return s.sequence;
    };
    expect(run()).toEqual(run());
  });
});
