import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, MATH_QUESTIONS, cellCountOf, type Difficulty } from '../src/config';
import { createRng } from '../src/core/rng';
import {
  createMathTouch,
  currentQuestion,
  formatQuestion,
  makeQuestion,
  makeQuestions,
  speakQuestion,
  tapMathTouch,
  totalTimeMs,
  type MathOp,
  type MathTouchState,
} from '../src/core/mathTouch';

const opsOf = (d: Difficulty) => DIFFICULTIES[d].mathOps as readonly MathOp[];
const calc = (a: number, op: MathOp, b: number) => (op === '+' ? a + b : op === '-' ? a - b : a * b);
const answerCell = (s: MathTouchState) => s.layout.indexOf(currentQuestion(s)!.answer);

describe('mathTouch', () => {
  it('むずかしさごとの計算：かんたん＝たし算、ふつう＝＋−、むずかしい＝＋−×', () => {
    expect(opsOf('easy')).toEqual(['+']);
    expect(opsOf('normal')).toEqual(['+', '-']);
    expect(opsOf('hard')).toEqual(['+', '-', '×']);
  });

  it.each<Difficulty>(['easy', 'normal', 'hard'])('%s：式は正しく、答えは 2〜マス数、数は 2 以上', (d) => {
    const max = cellCountOf(d);
    const rng = createRng(42);
    const seenOps = new Set<MathOp>();
    for (let i = 0; i < 2000; i++) {
      const q = makeQuestion(rng, opsOf(d), max);
      seenOps.add(q.op);
      expect(calc(q.a, q.op, q.b)).toBe(q.answer);
      expect(q.answer).toBeGreaterThanOrEqual(2);
      expect(q.answer).toBeLessThanOrEqual(max);
      expect(q.a).toBeGreaterThanOrEqual(2);
      expect(q.b).toBeGreaterThanOrEqual(2);
      if (q.op === '×') expect(q.a <= 9 && q.b <= 9).toBe(true);
      if (q.op === '-') expect(q.b).toBeLessThanOrEqual(9);
    }
    expect([...seenOps].sort()).toEqual([...opsOf(d)].sort());
  });

  it('20 問、同じ答えは続かない', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const qs = makeQuestions(createRng(seed), opsOf('normal'), 25, MATH_QUESTIONS);
      expect(qs).toHaveLength(20);
      qs.forEach((q, i) => {
        if (i > 0) expect(q.answer).not.toBe(qs[i - 1]!.answer);
      });
    }
  });

  it.each<Difficulty>(['easy', 'normal', 'hard'])('%s：盤面は 1〜マス数、答えのマスで正解、20 問で cleared', (d) => {
    const rng = createRng(9);
    let s = createMathTouch(rng, { cellCount: cellCountOf(d), ops: opsOf(d) });
    expect([...s.layout].sort((x, y) => x - y)).toEqual(Array.from({ length: cellCountOf(d) }, (_, i) => i + 1));
    for (let i = 0; i < 19; i++) {
      const r = tapMathTouch(s, answerCell(s), rng);
      expect(r.result).toBe('correct');
      s = r.state;
    }
    const last = tapMathTouch(s, answerCell(s), rng);
    expect(last.result).toBe('cleared');
    expect(tapMathTouch(last.state, 0, rng).result).toBe('ignored');
  });

  it('ちがう数はまちがい（+1 秒、問題は進まない）。範囲外は無視', () => {
    const rng = createRng(3);
    let s = createMathTouch(rng, { cellCount: 16, ops: ['+'] });
    const wrong = s.layout.findIndex((n) => n !== currentQuestion(s)!.answer);
    const r = tapMathTouch(s, wrong, rng);
    expect(r.result).toBe('wrong');
    s = r.state;
    expect(s.misses).toBe(1);
    expect(s.index).toBe(0);
    expect(totalTimeMs(s, 5000)).toBe(6000);
    expect(tapMathTouch(s, 16, rng).result).toBe('ignored');
  });

  it('式の表示と読み上げ', () => {
    expect(formatQuestion({ a: 7, b: 8, op: '+', answer: 15 })).toBe('7 ＋ 8');
    expect(formatQuestion({ a: 12, b: 5, op: '-', answer: 7 })).toBe('12 − 5');
    expect(formatQuestion({ a: 4, b: 9, op: '×', answer: 36 })).toBe('4 × 9');
    expect(speakQuestion({ a: 4, b: 9, op: '×', answer: 36 })).toBe('4 かける 9 は？');
  });
});
