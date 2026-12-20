import { randInt, shuffle, type Rng } from './rng';

/**
 * ミニすうどく
 * size×size の 盤面に 1〜size を入れる。たて・よこ・かこみ（region）の それぞれに 同じ数字は 1 回だけ。
 * 4×4 は 2×2、6×6 は よこ 3 × たて 2 の かこみ。5×5 は 形の ちがう 5 マスの かこみ（ジグソー）。
 */
export type SudokuGrid = readonly number[]; // 0 は 空き

export type SudokuPuzzle = {
  readonly size: number;
  /** マスごとの かこみの番号（0〜size-1） */
  readonly regions: readonly number[];
  /** はじめから 入っている 数字（0 は 空き） */
  readonly givens: SudokuGrid;
  /** 答え */
  readonly solution: SudokuGrid;
};

/** 5×5 の かこみの 形（文字ごとに 1 つの かこみ）。どれも 答えが 作れることを テストで たしかめている */
export const JIGSAW_5: readonly string[] = [
  'AAABB' + 'ACCBB' + 'ACDDB' + 'ECCDD' + 'EEEED',
  'AABBB' + 'AACBB' + 'ACCCD' + 'ECDDD' + 'EEEED',
  'AAAAB' + 'CABBB' + 'CCCBD' + 'ECDDD' + 'EEEED',
];

/** ます目の 四角い かこみ（4×4 は 2×2、6×6 は よこ 3 × たて 2） */
export function boxRegions(size: number): number[] {
  const bw = size === 6 ? 3 : Math.round(Math.sqrt(size));
  const bh = size / bw;
  return Array.from({ length: size * size }, (_, i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    return Math.floor(r / bh) * (size / bw) + Math.floor(c / bw);
  });
}

/** 形の文字列を かこみ番号に（回したり うらがえしたり する: t=0〜7） */
export function jigsawRegions(layout: string, size: number, t = 0): number[] {
  const letters = [...new Set(layout)];
  const out: number[] = [];
  for (let i = 0; i < size * size; i++) {
    let r = Math.floor(i / size);
    let c = i % size;
    if (t & 1) [r, c] = [c, r];
    if (t & 2) r = size - 1 - r;
    if (t & 4) c = size - 1 - c;
    out.push(letters.indexOf(layout[r * size + c] as string));
  }
  return out;
}

export function regionsFor(size: number, rng: Rng): number[] {
  if (size === 5) return jigsawRegions(JIGSAW_5[randInt(rng, JIGSAW_5.length)] as string, 5, randInt(rng, 8));
  return boxRegions(size);
}

/** マス i と 同じ たて・よこ・かこみ の ほかの マス */
export function peersOf(size: number, regions: readonly number[], i: number): number[] {
  const r = Math.floor(i / size);
  const c = i % size;
  const out: number[] = [];
  for (let j = 0; j < size * size; j++) {
    if (j === i) continue;
    if (Math.floor(j / size) === r || j % size === c || regions[j] === regions[i]) out.push(j);
  }
  return out;
}

/**
 * 答えを 数える（limit で 打ち切り）。first に 最初の 答えを 入れる。
 * order を わたすと 数字を ためす順を ばらばらに できる（答えを 作るとき）
 */
function solve(
  size: number,
  regions: readonly number[],
  grid: SudokuGrid,
  limit: number,
  rng?: Rng,
  maxSteps = 200000,
): { count: number; first: number[] | null } {
  const n = size * size;
  const peers = Array.from({ length: n }, (_, i) => peersOf(size, regions, i));
  const cur = grid.slice();
  const full = (1 << (size + 1)) - 2; // 1〜size の ビット
  let count = 0;
  let first: number[] | null = null;
  let steps = 0;
  const cand = (i: number) => {
    let used = 0;
    for (const j of peers[i] as number[]) used |= 1 << (cur[j] as number);
    return full & ~used;
  };
  const rec = (): boolean => {
    if (++steps > maxSteps) return true;
    // 候補が いちばん 少ない 空きマス
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < n; i++) {
      if (cur[i] !== 0) continue;
      const m = cand(i);
      let k = 0;
      for (let v = 1; v <= size; v++) if (m & (1 << v)) k++;
      if (k < bestCount) {
        best = i;
        bestMask = m;
        bestCount = k;
        if (k === 0) return false;
      }
    }
    if (best < 0) {
      count++;
      if (!first) first = cur.slice();
      return count >= limit;
    }
    let values: number[] = [];
    for (let v = 1; v <= size; v++) if (bestMask & (1 << v)) values.push(v);
    if (rng) values = shuffle(rng, values);
    for (const v of values) {
      cur[best] = v;
      if (rec()) return true;
    }
    cur[best] = 0;
    return false;
  };
  rec();
  return { count, first };
}

export function countSolutions(size: number, regions: readonly number[], grid: SudokuGrid, limit = 2): number {
  return solve(size, regions, grid, limit).count;
}

/** 答えを 1 つ 作る（作れなければ null） */
export function makeSolution(size: number, regions: readonly number[], rng: Rng): number[] | null {
  return solve(size, regions, Array<number>(size * size).fill(0), 1, rng).first;
}

/** もんだいを 作る：答えを 作り、答えが 1 つの まま 数字を ぬいていく（givens 個まで） */
export function createSudoku(rng: Rng, size: number, givens: number): SudokuPuzzle {
  for (;;) {
    const regions = regionsFor(size, rng);
    const solution = makeSolution(size, regions, rng);
    if (!solution) continue;
    const grid = solution.slice();
    let left = size * size;
    for (const i of shuffle(rng, Array.from({ length: size * size }, (_, k) => k))) {
      if (left <= givens) break;
      const keep = grid[i] as number;
      grid[i] = 0;
      if (countSolutions(size, regions, grid) === 1) left--;
      else grid[i] = keep;
    }
    return { size, regions, givens: grid, solution };
  }
}

/** たて・よこ・かこみ で 同じ数字が ぶつかっている マス */
export function conflicts(size: number, regions: readonly number[], grid: SudokuGrid): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < size * size; i++) {
    const v = grid[i];
    if (!v) continue;
    for (const j of peersOf(size, regions, i)) if (grid[j] === v) out.add(i);
  }
  return out;
}

/** ぜんぶ 入って、ぶつかりも ない */
export function isSolved(size: number, regions: readonly number[], grid: SudokuGrid): boolean {
  return grid.length === size * size && grid.every((v) => v >= 1 && v <= size) && conflicts(size, regions, grid).size === 0;
}
