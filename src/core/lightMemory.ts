import { LIGHT_MEMORY_TIMING } from '../config';
import { randInt, type Rng } from './rng';

/** showing: 再生中（入力不可） / input: 入力待ち / success: このレベル成功 / over: ゲームオーバー */
export type LightMemoryPhase = 'showing' | 'input' | 'success' | 'over';

export type LightMemoryState = {
  /** 盤面のマス数（16 / 25 / 36） */
  readonly cellCount: number;
  /** 光る順番（マス番号）。長さ = レベル */
  readonly sequence: readonly number[];
  /** 次に入力すべき位置 */
  readonly inputIndex: number;
  readonly phase: LightMemoryPhase;
  /** true なら光った順番の逆にタッチする（ぎゃくじゅん きおく） */
  readonly reverse: boolean;
};

export type LightMemoryTapResult = 'correct' | 'levelClear' | 'wrong' | 'ignored';

/** レベル 1（1 個）で始める。reverse なら逆の順番で答える */
export function createLightMemory(rng: Rng, cellCount: number, reverse = false): LightMemoryState {
  return { cellCount, sequence: [randInt(rng, cellCount)], inputIndex: 0, phase: 'showing', reverse };
}

/** 答える順番（ふつうは光った順、reverse なら逆順） */
export function answerOrder(state: LightMemoryState): number[] {
  return state.reverse ? [...state.sequence].reverse() : [...state.sequence];
}

export function level(state: LightMemoryState): number {
  return state.sequence.length;
}

/** 再生が終わったら入力待ちにする */
export function startInput(state: LightMemoryState): LightMemoryState {
  if (state.phase !== 'showing') return state;
  return { ...state, phase: 'input', inputIndex: 0 };
}

export function tapLightMemory(
  state: LightMemoryState,
  index: number,
): { state: LightMemoryState; result: LightMemoryTapResult } {
  if (state.phase !== 'input') return { state, result: 'ignored' };
  const expected = state.reverse
    ? state.sequence[state.sequence.length - 1 - state.inputIndex]
    : state.sequence[state.inputIndex];
  if (index !== expected) {
    return { state: { ...state, phase: 'over' }, result: 'wrong' };
  }
  const inputIndex = state.inputIndex + 1;
  if (inputIndex === state.sequence.length) {
    return { state: { ...state, inputIndex, phase: 'success' }, result: 'levelClear' };
  }
  return { state: { ...state, inputIndex }, result: 'correct' };
}

/** 成功後、末尾にランダムな 1 個を足して次のレベルへ（同じマスが続いてもよい） */
export function nextLevel(state: LightMemoryState, rng: Rng): LightMemoryState {
  if (state.phase !== 'success') return state;
  return {
    ...state,
    sequence: [...state.sequence, randInt(rng, state.cellCount)],
    inputIndex: 0,
    phase: 'showing',
  };
}

/** 記録＝最後に成功したレベル */
export function lastClearedLevel(state: LightMemoryState): number {
  return state.phase === 'success' ? state.sequence.length : state.sequence.length - 1;
}

/** レベルに応じた点灯時間と間隔 */
export function lightTiming(lv: number): { onMs: number; gapMs: number } {
  return lv >= LIGHT_MEMORY_TIMING.fastFromLevel ? LIGHT_MEMORY_TIMING.fast : LIGHT_MEMORY_TIMING.normal;
}
