import { randInt, type Rng } from './rng';

/**
 * スライドパズル。size×size の盤面に 1 枚ずつ番号のついたタイル（0〜n-2）と空き 1 マスを置く。
 * tiles[位置] = その位置にあるタイルの番号。タイル k の正しい位置は k、空き（番号 n-1）の正しい位置は右下。
 */
export type SlidePuzzleState = {
  readonly size: number;
  readonly tiles: readonly number[];
  /** 空きマスの位置 */
  readonly blank: number;
  /** 動かしたタイルの枚数 */
  readonly moves: number;
};

export type SlideMove = { readonly from: number; readonly to: number };

export type SlideTap = {
  readonly state: SlidePuzzleState;
  /** 動いたタイル（from → to）。動かなかったら空 */
  readonly moved: readonly SlideMove[];
  readonly solved: boolean;
};

const rowOf = (i: number, size: number) => Math.floor(i / size);
const colOf = (i: number, size: number) => i % size;

/** そろった状態 */
export function solvedPuzzle(size: number): SlidePuzzleState {
  const n = size * size;
  return { size, tiles: Array.from({ length: n }, (_, i) => i), blank: n - 1, moves: 0 };
}

export function isSolved(s: SlidePuzzleState): boolean {
  return s.tiles.every((t, i) => t === i);
}

/** 正しい位置にあるタイルの枚数（空きは数えない） */
export function correctCount(s: SlidePuzzleState): number {
  const blankId = s.tiles.length - 1;
  return s.tiles.filter((t, i) => t === i && t !== blankId).length;
}

/** 空きマスの上下左右の位置 */
export function neighbors(index: number, size: number): number[] {
  const r = rowOf(index, size);
  const c = colOf(index, size);
  const out: number[] = [];
  if (r > 0) out.push(index - size);
  if (r < size - 1) out.push(index + size);
  if (c > 0) out.push(index - 1);
  if (c < size - 1) out.push(index + 1);
  return out;
}

/**
 * index のタイルを空きのほうへすべらせる。空きと同じ行・列にあれば、間のタイルもまとめて動く。
 * 空き・ほかの行列のマス・範囲外は動かない（moved が空）。
 */
export function slide(s: SlidePuzzleState, index: number): SlideTap {
  const { size } = s;
  const none: SlideTap = { state: s, moved: [], solved: isSolved(s) };
  if (!Number.isInteger(index) || index < 0 || index >= s.tiles.length || index === s.blank) return none;
  const sameRow = rowOf(index, size) === rowOf(s.blank, size);
  const sameCol = colOf(index, size) === colOf(s.blank, size);
  if (!sameRow && !sameCol) return none;

  const step = sameRow ? 1 : size;
  const dir = index > s.blank ? step : -step;
  const tiles = s.tiles.slice();
  const moved: SlideMove[] = [];
  // 空きの隣から順に、空きのほうへ 1 マスずつずらす
  for (let p = s.blank; p !== index; p += dir) {
    tiles[p] = tiles[p + dir] as number;
    moved.push({ from: p + dir, to: p });
  }
  tiles[index] = s.tiles[s.blank] as number;
  const state = { size, tiles, blank: index, moves: s.moves + moved.length };
  return { state, moved, solved: isSolved(state) };
}

/**
 * そろった状態から、ランダムに空きを動かして混ぜる（必ず解ける）。
 * 最後に空きを右下へ戻し、手数を 0 にする。そろったままにはしない。
 */
export function shufflePuzzle(rng: Rng, size: number, steps = size * size * 20): SlidePuzzleState {
  for (;;) {
    let s = solvedPuzzle(size);
    let prev = -1;
    for (let k = 0; k < steps; k++) {
      const options = neighbors(s.blank, size).filter((p) => p !== prev);
      const pick = options[randInt(rng, options.length)] as number;
      prev = s.blank;
      s = slide(s, pick).state;
    }
    // 空きを右下へ（右へ、それから下へ）
    while (colOf(s.blank, size) < size - 1) s = slide(s, s.blank + 1).state;
    while (rowOf(s.blank, size) < size - 1) s = slide(s, s.blank + size).state;
    // ほとんどそろっている並びは避ける（半分以上が正しい位置なら混ぜ直す）
    if (correctCount(s) <= Math.floor((size * size - 1) / 2)) return { ...s, moves: 0 };
  }
}
