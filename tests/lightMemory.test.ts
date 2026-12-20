import { describe, expect, it } from 'vitest';
import {
  answerOrder,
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

describe('ぎゃくじゅん きおく（reverse）', () => {
  /** 逆の順にすべて入力する */
  function solveReverse(s: LightMemoryState): LightMemoryState {
    let st = startInput(s);
    for (const i of [...st.sequence].reverse()) st = tapLightMemory(st, i).state;
    return st;
  }

  it('逆の順番で入力すると成功し、レベルが上がっていく', () => {
    const rng = createRng(21);
    let s = createLightMemory(rng, 25, true);
    expect(s.reverse).toBe(true);
    for (let lv = 1; lv <= 8; lv++) {
      expect(level(s)).toBe(lv);
      s = solveReverse(s);
      expect(s.phase).toBe('success');
      expect(lastClearedLevel(s)).toBe(lv);
      s = nextLevel(s, rng);
      expect(s.reverse).toBe(true);
    }
  });

  it('光った順番どおりに押すとまちがい（ちがうマスの並びのとき）', () => {
    const rng = createRng(4);
    let s = createLightMemory(rng, 36, true);
    s = nextLevel(solveReverse(s), rng);
    // 2 個の並びで、1 個目と 2 個目がちがうマスになるまで進める
    while (s.sequence[0] === s.sequence[s.sequence.length - 1]) s = nextLevel(solveReverse(s), rng);
    const st = startInput(s);
    const r = tapLightMemory(st, st.sequence[0]!);
    expect(r.result).toBe('wrong');
    expect(lastClearedLevel(r.state)).toBe(st.sequence.length - 1);
  });

  it('answerOrder：ふつうは光った順、reverse は逆順', () => {
    const base = { cellCount: 25, sequence: [3, 9, 14], inputIndex: 0, phase: 'input' as const };
    expect(answerOrder({ ...base, reverse: false })).toEqual([3, 9, 14]);
    expect(answerOrder({ ...base, reverse: true })).toEqual([14, 9, 3]);
  });

  it('ふつうの ひかりきおくは今までどおり（reverse は false）', () => {
    const s = createLightMemory(createRng(1), 25);
    expect(s.reverse).toBe(false);
    expect(solve(s).phase).toBe('success');
  });
});
