import { NUMBER_TOUCH_PENALTY_MS } from '../config';
import { range1, shuffle, type Rng } from './rng';

export type NumberTouchState = {
  /** マス番号 → 表示する数字（1〜マス数） */
  readonly layout: readonly number[];
  /** 次にタップすべき数字（クリア後は マス数 + 1） */
  readonly next: number;
  readonly misses: number;
  readonly penaltyMs: number;
  readonly cleared: boolean;
};

/**
 * correct: 正解 / wrong: 不正解（ペナルティ） / cleared: 最後の数字をタップしてクリア /
 * ignored: 押下済みのマス、またはクリア後のタップ（何も起きない）
 */
export type NumberTouchTapResult = 'correct' | 'wrong' | 'cleared' | 'ignored';

/** cellCount マス（16 / 25 / 36）に 1〜cellCount をランダムに並べる */
export function createNumberTouch(rng: Rng, cellCount: number): NumberTouchState {
  return {
    layout: shuffle(rng, range1(cellCount)),
    next: 1,
    misses: 0,
    penaltyMs: 0,
    cleared: false,
  };
}

/** マスがすでに押されたか */
export function isDone(state: NumberTouchState, index: number): boolean {
  const n = state.layout[index];
  return n !== undefined && n < state.next;
}

export function tapNumberTouch(
  state: NumberTouchState,
  index: number,
): { state: NumberTouchState; result: NumberTouchTapResult } {
  const n = state.layout[index];
  if (state.cleared || n === undefined || n < state.next) {
    return { state, result: 'ignored' };
  }
  if (n !== state.next) {
    return {
      state: {
        ...state,
        misses: state.misses + 1,
        penaltyMs: state.penaltyMs + NUMBER_TOUCH_PENALTY_MS,
      },
      result: 'wrong',
    };
  }
  const next = state.next + 1;
  const cleared = n === state.layout.length;
  return { state: { ...state, next, cleared }, result: cleared ? 'cleared' : 'correct' };
}

/** 表示・記録するタイム（経過時間 + ペナルティ） */
export function totalTimeMs(state: NumberTouchState, elapsedMs: number): number {
  return Math.max(0, elapsedMs) + state.penaltyMs;
}

/**
 * 2 人対戦の勝者。表示と同じ 0.01 秒単位で比べ、同タイムは引き分け（0）。
 * 1 = プレイヤー1 の勝ち、2 = プレイヤー2 の勝ち
 */
export function versusWinner(p1TimeMs: number, p2TimeMs: number): 0 | 1 | 2 {
  const a = Math.floor(p1TimeMs / 10);
  const b = Math.floor(p2TimeMs / 10);
  if (a === b) return 0;
  return a < b ? 1 : 2;
}
