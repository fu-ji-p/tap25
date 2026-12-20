import { STROOP_CONGRUENT, STROOP_PENALTY_MS, STROOP_QUESTIONS } from '../config';
import { randInt, shuffle, type Rng } from './rng';

/**
 * いろよみ（ストループ課題）。色の名前（word）を別の色（ink）で書いて見せ、
 * 文字の意味ではなく文字の色と同じ色のマスをタッチする。色は 0〜colorCount-1 の番号で表す。
 */
export type StroopQuestion = { readonly word: number; readonly ink: number };

export type StroopState = {
  readonly cellCount: number;
  readonly colorCount: number;
  readonly questions: readonly StroopQuestion[];
  /** いま解いている問題の番号（0 始まり）。全問終わると questions.length */
  readonly index: number;
  /** 各マスの色 */
  readonly layout: readonly number[];
  readonly misses: number;
};

export type StroopResult = 'correct' | 'wrong' | 'cleared' | 'ignored';

export type StroopOptions = {
  readonly cellCount: number;
  readonly colorCount: number;
  readonly total?: number;
  readonly congruent?: number;
};

/** 盤面の色の並び：どの色もほぼ同じ枚数になるように配ってから混ぜる */
export function makeLayout(rng: Rng, cellCount: number, colorCount: number): number[] {
  const cells = Array.from({ length: cellCount }, (_, i) => i % colorCount);
  return shuffle(rng, cells);
}

/**
 * 問題の列を作る。congruent 問は意味と色が同じ、残りは食い違う。
 * 直前と同じ問題（意味も色も同じ）は続けない。
 */
export function makeQuestions(rng: Rng, colorCount: number, total: number, congruent: number): StroopQuestion[] {
  const kinds = shuffle(rng, Array.from({ length: total }, (_, i) => i < congruent));
  const out: StroopQuestion[] = [];
  for (const same of kinds) {
    const prev = out[out.length - 1];
    let q: StroopQuestion;
    do {
      const word = randInt(rng, colorCount);
      const ink = same ? word : (word + 1 + randInt(rng, colorCount - 1)) % colorCount;
      q = { word, ink };
    } while (prev && prev.word === q.word && prev.ink === q.ink);
    out.push(q);
  }
  return out;
}

export function createStroop(rng: Rng, opts: StroopOptions): StroopState {
  const total = opts.total ?? STROOP_QUESTIONS;
  const congruent = Math.min(opts.congruent ?? STROOP_CONGRUENT, total);
  return {
    cellCount: opts.cellCount,
    colorCount: opts.colorCount,
    questions: makeQuestions(rng, opts.colorCount, total, congruent),
    index: 0,
    layout: makeLayout(rng, opts.cellCount, opts.colorCount),
    misses: 0,
  };
}

export function currentQuestion(s: StroopState): StroopQuestion | null {
  return s.questions[s.index] ?? null;
}

export function isDone(s: StroopState): boolean {
  return s.index >= s.questions.length;
}

/** マスをタッチする。正解なら次の問題へ進み、盤面の色を並べ直す */
export function tapStroop(s: StroopState, cell: number, rng: Rng): { state: StroopState; result: StroopResult } {
  const q = currentQuestion(s);
  const color = s.layout[cell];
  if (!q || color === undefined) return { state: s, result: 'ignored' };
  if (color !== q.ink) return { state: { ...s, misses: s.misses + 1 }, result: 'wrong' };
  const index = s.index + 1;
  if (index >= s.questions.length) return { state: { ...s, index }, result: 'cleared' };
  return { state: { ...s, index, layout: makeLayout(rng, s.cellCount, s.colorCount) }, result: 'correct' };
}

/** 経過時間 + まちがいの加算 */
export function totalTimeMs(s: StroopState, elapsedMs: number): number {
  return elapsedMs + s.misses * STROOP_PENALTY_MS;
}
