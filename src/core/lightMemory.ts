import { CELL_COUNT, LIGHT_MEMORY_TIMING } from '../config';
import { randInt, type Rng } from './rng';

/** showing: 再生中（入力不可） / input: 入力待ち / success: このレベル成功 / over: ゲームオーバー */
export type LightMemoryPhase = 'showing' | 'input' | 'success' | 'over';

export type LightMemoryState = {
  /** 光る順番（マス番号）。長さ = レベル */
  readonly sequence: readonly number[];
  /** 次に入力すべき位置 */
  readonly inputIndex: number;
  readonly phase: LightMemoryPhase;
};

export type LightMemoryTapResult = 'correct' | 'levelClear' | 'wrong' | 'ignored';

/** レベル 1（1 個）で始める */
export function createLightMemory(rng: Rng): LightMemoryState {
  return { sequence: [randInt(rng, CELL_COUNT)], inputIndex: 0, phase: 'showing' };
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
  if (index !== state.sequence[state.inputIndex]) {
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
  return { sequence: [...state.sequence, randInt(rng, CELL_COUNT)], inputIndex: 0, phase: 'showing' };
}

/** 記録＝最後に成功したレベル */
export function lastClearedLevel(state: LightMemoryState): number {
  return state.phase === 'success' ? state.sequence.length : state.sequence.length - 1;
}

/** レベルに応じた点灯時間と間隔 */
export function lightTiming(lv: number): { onMs: number; gapMs: number } {
  return lv >= LIGHT_MEMORY_TIMING.fastFromLevel ? LIGHT_MEMORY_TIMING.fast : LIGHT_MEMORY_TIMING.normal;
}
