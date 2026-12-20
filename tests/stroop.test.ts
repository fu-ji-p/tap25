import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, STROOP_COLORS, STROOP_CONGRUENT, STROOP_QUESTIONS, cellCountOf, type Difficulty } from '../src/config';
import { createRng } from '../src/core/rng';
import {
  createStroop,
  currentQuestion,
  isDone,
  makeLayout,
  makeQuestions,
  tapStroop,
  totalTimeMs,
  type StroopState,
} from '../src/core/stroop';

const optsOf = (d: Difficulty) => ({ cellCount: cellCountOf(d), colorCount: DIFFICULTIES[d].stroopColors });

/** いまの問題の正解のマス */
const answerCell = (s: StroopState) => s.layout.indexOf(currentQuestion(s)!.ink);
const wrongCell = (s: StroopState) => s.layout.findIndex((c) => c !== currentQuestion(s)!.ink);

describe('stroop', () => {
  it('色は むずかしさごとに 4・5・6 色、名前の一覧に足りている', () => {
    expect(DIFFICULTIES.easy.stroopColors).toBe(4);
    expect(DIFFICULTIES.normal.stroopColors).toBe(5);
    expect(DIFFICULTIES.hard.stroopColors).toBe(6);
    expect(STROOP_COLORS.length).toBeGreaterThanOrEqual(6);
  });

  it.each<Difficulty>(['easy', 'normal', 'hard'])('%s：盤面にすべての色が ほぼ同じ枚数ずつ', (d) => {
    const { cellCount, colorCount } = optsOf(d);
    const layout = makeLayout(createRng(3), cellCount, colorCount);
    expect(layout).toHaveLength(cellCount);
    for (let c = 0; c < colorCount; c++) {
      const n = layout.filter((x) => x === c).length;
      expect(n).toBeGreaterThanOrEqual(Math.floor(cellCount / colorCount));
      expect(n).toBeLessThanOrEqual(Math.ceil(cellCount / colorCount));
    }
  });

  it('問題は 20 問、意味と色が同じ問題はちょうど 4 問、直前と同じ問題は続かない', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const qs = makeQuestions(createRng(seed), 5, STROOP_QUESTIONS, STROOP_CONGRUENT);
      expect(qs).toHaveLength(20);
      expect(qs.filter((q) => q.word === q.ink)).toHaveLength(4);
      qs.forEach((q, i) => {
        expect(q.word).toBeGreaterThanOrEqual(0);
        expect(q.word).toBeLessThan(5);
        expect(q.ink).toBeGreaterThanOrEqual(0);
        expect(q.ink).toBeLessThan(5);
        const prev = qs[i - 1];
        if (prev) expect(prev.word === q.word && prev.ink === q.ink).toBe(false);
      });
    }
  });

  it('文字の色のマスが正解。意味の色のマスはまちがい', () => {
    const rng = createRng(5);
    let s = createStroop(rng, optsOf('normal'));
    // 食い違う問題を探す
    while (currentQuestion(s)!.word === currentQuestion(s)!.ink) s = tapStroop(s, answerCell(s), rng).state;
    const q = currentQuestion(s)!;
    const index = s.index;
    const r1 = tapStroop(s, s.layout.indexOf(q.word), rng);
    expect(r1.result).toBe('wrong');
    expect(r1.state.misses).toBe(1);
    expect(r1.state.index).toBe(index);
    const r2 = tapStroop(r1.state, answerCell(r1.state), rng);
    expect(r2.result).toBe('correct');
    expect(r2.state.index).toBe(index + 1);
  });

  it.each<Difficulty>(['easy', 'normal', 'hard'])('%s：20 問 正解すると cleared、その後は無視', (d) => {
    const rng = createRng(11);
    let s = createStroop(rng, optsOf(d));
    for (let i = 0; i < 19; i++) {
      const r = tapStroop(s, answerCell(s), rng);
      expect(r.result).toBe('correct');
      s = r.state;
    }
    const last = tapStroop(s, answerCell(s), rng);
    expect(last.result).toBe('cleared');
    expect(isDone(last.state)).toBe(true);
    expect(tapStroop(last.state, 0, rng).result).toBe('ignored');
  });

  it('まちがえるたびに +1 秒、範囲外は無視', () => {
    const rng = createRng(7);
    let s = createStroop(rng, optsOf('easy'));
    s = tapStroop(s, wrongCell(s), rng).state;
    s = tapStroop(s, wrongCell(s), rng).state;
    expect(s.misses).toBe(2);
    expect(totalTimeMs(s, 10000)).toBe(12000);
    expect(tapStroop(s, 99, rng).result).toBe('ignored');
    expect(tapStroop(s, -1, rng).result).toBe('ignored');
  });
});
