import { MATH_PENALTY_MS, MATH_QUESTIONS } from '../config';
import { randInt, range1, shuffle, type Rng } from './rng';

/**
 * けいさんタッチ。「7＋8」などの式を見せ、盤面（1〜マス数の数字）から答えの数字を探してタッチする。
 * 答えはかならず盤面にある数（2〜マス数）になるように式を作る。
 */
export type MathOp = '+' | '-' | '×';

export type MathQuestion = { readonly a: number; readonly b: number; readonly op: MathOp; readonly answer: number };

export type MathTouchState = {
  readonly cellCount: number;
  readonly questions: readonly MathQuestion[];
  readonly index: number;
  /** 各マスの数字（1〜cellCount を混ぜたもの） */
  readonly layout: readonly number[];
  readonly misses: number;
};

export type MathTouchResult = 'correct' | 'wrong' | 'cleared' | 'ignored';

/** lo 以上 hi 以下の整数 */
const between = (rng: Rng, lo: number, hi: number) => lo + randInt(rng, hi - lo + 1);

/**
 * 答えが max 以下になる式を 1 つ作る。0 や「×1」のような簡単すぎる式は出さない。
 * たし算・ひき算の数は 2 以上、かけ算は 2〜9 の九九。
 */
export function makeQuestion(rng: Rng, ops: readonly MathOp[], max: number): MathQuestion {
  const op = ops[randInt(rng, ops.length)] ?? '+';
  if (op === '+') {
    // 答えを先に決めてから分ける（4 以上 max 以下）
    const answer = between(rng, 4, max);
    const a = between(rng, 2, answer - 2);
    return { a, b: answer - a, op, answer };
  }
  if (op === '-') {
    const answer = between(rng, 2, max - 2);
    const b = between(rng, 2, Math.min(9, max - answer));
    return { a: answer + b, b, op, answer };
  }
  // かけ算：答えが max 以下になる九九の組から選ぶ
  const pairs: [number, number][] = [];
  for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) if (a * b <= max) pairs.push([a, b]);
  const [a, b] = pairs[randInt(rng, pairs.length)] ?? [2, 2];
  return { a, b, op, answer: a * b };
}

/** 問題の列。同じ答えが続かないようにする */
export function makeQuestions(rng: Rng, ops: readonly MathOp[], max: number, total: number): MathQuestion[] {
  const out: MathQuestion[] = [];
  while (out.length < total) {
    const q = makeQuestion(rng, ops, max);
    if (q.answer === out[out.length - 1]?.answer) continue;
    out.push(q);
  }
  return out;
}

export function createMathTouch(
  rng: Rng,
  opts: { cellCount: number; ops: readonly MathOp[]; total?: number },
): MathTouchState {
  return {
    cellCount: opts.cellCount,
    questions: makeQuestions(rng, opts.ops, opts.cellCount, opts.total ?? MATH_QUESTIONS),
    index: 0,
    layout: shuffle(rng, range1(opts.cellCount)),
    misses: 0,
  };
}

export function currentQuestion(s: MathTouchState): MathQuestion | null {
  return s.questions[s.index] ?? null;
}

/** マスをタッチする。正解なら次の問題へ進み、数字の並びを混ぜ直す */
export function tapMathTouch(s: MathTouchState, cell: number, rng: Rng): { state: MathTouchState; result: MathTouchResult } {
  const q = currentQuestion(s);
  const n = s.layout[cell];
  if (!q || n === undefined) return { state: s, result: 'ignored' };
  if (n !== q.answer) return { state: { ...s, misses: s.misses + 1 }, result: 'wrong' };
  const index = s.index + 1;
  if (index >= s.questions.length) return { state: { ...s, index }, result: 'cleared' };
  return { state: { ...s, index, layout: shuffle(rng, range1(s.cellCount)) }, result: 'correct' };
}

export function totalTimeMs(s: MathTouchState, elapsedMs: number): number {
  return elapsedMs + s.misses * MATH_PENALTY_MS;
}

/** 画面に出す式「7 ＋ 8」 */
export function formatQuestion(q: MathQuestion): string {
  const op = q.op === '+' ? '＋' : q.op === '-' ? '−' : '×';
  return `${q.a} ${op} ${q.b}`;
}

/** 読み上げ用「7 たす 8 は？」 */
export function speakQuestion(q: MathQuestion): string {
  const op = q.op === '+' ? 'たす' : q.op === '-' ? 'ひく' : 'かける';
  return `${q.a} ${op} ${q.b} は？`;
}
