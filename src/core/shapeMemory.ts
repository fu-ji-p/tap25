import { SHAPE_MEMORY_OFFSET } from '../config';
import { sampleIndices, type Rng } from './rng';

/** showing: 表示中（入力不可） / input: 入力中 / success: 成功 / over: ゲームオーバー */
export type ShapeMemoryPhase = 'showing' | 'input' | 'success' | 'over';

/** 盤面の条件（難易度で変わる） */
export type ShapeMemoryBoard = {
  /** マス数（16 / 25 / 36） */
  readonly cellCount: number;
  /** 点灯数の上限 */
  readonly maxLit: number;
};

export type ShapeMemoryState = ShapeMemoryBoard & {
  readonly level: number;
  /** 点灯するマス（昇順） */
  readonly target: readonly number[];
  /** プレイヤーが点灯させたマス */
  readonly answer: readonly boolean[];
  readonly phase: ShapeMemoryPhase;
};

/** 答え合わせ：correct=両方点灯 / missed=押し忘れ / extra=よけいに押した */
export type ShapeDiff = {
  readonly correct: readonly number[];
  readonly missed: readonly number[];
  readonly extra: readonly number[];
};

/** レベル n で点灯する個数（n + 2、上限 maxLit。盤面のマス数は超えない） */
export function litCount(level: number, board: ShapeMemoryBoard): number {
  return Math.min(Math.max(1, level) + SHAPE_MEMORY_OFFSET, board.maxLit, board.cellCount);
}

function makeLevel(level: number, board: ShapeMemoryBoard, rng: Rng): ShapeMemoryState {
  return {
    cellCount: board.cellCount,
    maxLit: board.maxLit,
    level,
    target: sampleIndices(rng, board.cellCount, litCount(level, board)),
    answer: Array.from({ length: board.cellCount }, () => false),
    phase: 'showing',
  };
}

export function createShapeMemory(rng: Rng, board: ShapeMemoryBoard): ShapeMemoryState {
  return makeLevel(1, board, rng);
}

/** 表示が終わったら入力中にする */
export function startInput(state: ShapeMemoryState): ShapeMemoryState {
  if (state.phase !== 'showing') return state;
  return { ...state, phase: 'input' };
}

/** マスの点灯／消灯を切り替える（入力中のみ） */
export function toggleCell(state: ShapeMemoryState, index: number): ShapeMemoryState {
  if (state.phase !== 'input' || index < 0 || index >= state.cellCount) return state;
  const answer = state.answer.slice();
  answer[index] = !answer[index];
  return { ...state, answer };
}

export function selectedCount(state: ShapeMemoryState): number {
  return state.answer.filter(Boolean).length;
}

export function diffAnswer(target: readonly number[], answer: readonly boolean[]): ShapeDiff {
  const t = new Set(target);
  const correct: number[] = [];
  const missed: number[] = [];
  const extra: number[] = [];
  const n = Math.max(answer.length, ...target.map((i) => i + 1));
  for (let i = 0; i < n; i++) {
    const inT = t.has(i);
    const inA = answer[i] === true;
    if (inT && inA) correct.push(i);
    else if (inT) missed.push(i);
    else if (inA) extra.push(i);
  }
  return { correct, missed, extra };
}

/** 「できた」で判定する。完全一致のみ成功 */
export function submitShapeMemory(state: ShapeMemoryState): {
  state: ShapeMemoryState;
  result: 'success' | 'fail' | 'ignored';
  diff: ShapeDiff;
} {
  const diff = diffAnswer(state.target, state.answer);
  if (state.phase !== 'input') return { state, result: 'ignored', diff };
  const ok = diff.missed.length === 0 && diff.extra.length === 0;
  return { state: { ...state, phase: ok ? 'success' : 'over' }, result: ok ? 'success' : 'fail', diff };
}

export function nextLevel(state: ShapeMemoryState, rng: Rng): ShapeMemoryState {
  if (state.phase !== 'success') return state;
  return makeLevel(state.level + 1, state, rng);
}

/** 記録＝最後に成功したレベル */
export function lastClearedLevel(state: ShapeMemoryState): number {
  return state.phase === 'success' ? state.level : state.level - 1;
}
