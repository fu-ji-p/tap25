import { randInt, type Rng } from './rng';

/**
 * まちがいさがし。盤面を同じ漢字でうめ、1 マスだけ よく似たちがう漢字にする。そのマスをタッチする。
 * レベル（問題）が進むほど画数の多い漢字になる。
 */

/** よく似た漢字の組（strokes は 2 字のうち多いほうの画数）。画数の少ない順 */
export const KANJI_PAIRS: readonly { readonly a: string; readonly b: string; readonly strokes: number }[] = [
  { a: '人', b: '入', strokes: 2 },
  { a: '刀', b: '力', strokes: 2 },
  { a: '土', b: '士', strokes: 3 },
  { a: '己', b: '巳', strokes: 3 },
  { a: '午', b: '牛', strokes: 4 },
  { a: '犬', b: '太', strokes: 4 },
  { a: '未', b: '末', strokes: 5 },
  { a: '由', b: '田', strokes: 5 },
  { a: '矢', b: '失', strokes: 5 },
  { a: '休', b: '体', strokes: 7 },
  { a: '貝', b: '見', strokes: 7 },
  { a: '束', b: '東', strokes: 8 },
  { a: '待', b: '持', strokes: 9 },
  { a: '烏', b: '鳥', strokes: 11 },
  { a: '問', b: '間', strokes: 12 },
  { a: '微', b: '徴', strokes: 14 },
  { a: '輪', b: '輸', strokes: 16 },
  { a: '積', b: '績', strokes: 17 },
  { a: '職', b: '織', strokes: 18 },
  { a: '獲', b: '穫', strokes: 18 },
];

export type OddKanjiQuestion = {
  /** たくさん並ぶ漢字 */
  readonly base: string;
  /** 1 つだけの ちがう漢字 */
  readonly odd: string;
  /** ちがう漢字のマス */
  readonly oddCell: number;
  readonly strokes: number;
};

export type OddKanjiState = {
  readonly cellCount: number;
  readonly questions: readonly OddKanjiQuestion[];
  /** いまの問題（0 始まり）。レベル = index + 1 */
  readonly index: number;
  readonly misses: number;
};

export type OddKanjiResult = 'correct' | 'wrong' | 'cleared' | 'ignored';

/** 全レベル分の問題を作る。組のどちらを ちがう漢字にするかは毎回ランダム */
export function createOddKanji(rng: Rng, cellCount: number): OddKanjiState {
  const questions = KANJI_PAIRS.map(({ a, b, strokes }) => {
    const swap = randInt(rng, 2) === 1;
    return { base: swap ? b : a, odd: swap ? a : b, oddCell: randInt(rng, cellCount), strokes };
  });
  return { cellCount, questions, index: 0, misses: 0 };
}

export function currentQuestion(s: OddKanjiState): OddKanjiQuestion | null {
  return s.questions[s.index] ?? null;
}

/** そのマスの漢字 */
export function charAt(q: OddKanjiQuestion, cell: number): string {
  return cell === q.oddCell ? q.odd : q.base;
}

export function tapOddKanji(s: OddKanjiState, cell: number): { state: OddKanjiState; result: OddKanjiResult } {
  const q = currentQuestion(s);
  if (!q || !Number.isInteger(cell) || cell < 0 || cell >= s.cellCount) return { state: s, result: 'ignored' };
  if (cell !== q.oddCell) return { state: { ...s, misses: s.misses + 1 }, result: 'wrong' };
  const index = s.index + 1;
  return { state: { ...s, index }, result: index >= s.questions.length ? 'cleared' : 'correct' };
}

export function totalTimeMs(s: OddKanjiState, elapsedMs: number, penaltyMs: number): number {
  return elapsedMs + s.misses * penaltyMs;
}
