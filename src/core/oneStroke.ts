import { randInt, shuffle, type Rng } from './rng';

/**
 * いっぴつがき
 * かべ以外の 全マスを、スタートから 1 回ずつ 通る道を つくる（上下左右の となりへ すすむ）。
 */
export type StrokePuzzle = {
  readonly size: number;
  /** かべの マス（昇順） */
  readonly walls: readonly number[];
  readonly start: number;
};

export type StrokeState = StrokePuzzle & {
  /** 通った マス（さいしょは スタートだけ） */
  readonly path: readonly number[];
};

/** 上下左右の となり */
export function neighbors(size: number, i: number): number[] {
  const r = Math.floor(i / size);
  const c = i % size;
  const out: number[] = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

export const isAdjacent = (size: number, a: number, b: number): boolean => neighbors(size, a).includes(b);

/** かべ以外の マスの数（道の長さの ゴール） */
export const openCount = (p: StrokePuzzle): number => p.size * p.size - p.walls.length;

/**
 * かべを除いた マスを ぜんぶ 1 回ずつ 通る道を さがす（となりの すくない マスを 先に ためす。ためす回数に 上限）。
 * 見つかれば 道を、なければ null を返す。
 */
export function findPath(size: number, walls: ReadonlySet<number>, start: number, rng: Rng, limit = 20000): number[] | null {
  const n = size * size;
  const goal = n - walls.size;
  if (walls.has(start)) return null;
  const used = new Uint8Array(n);
  walls.forEach((w) => (used[w] = 1));
  const path = [start];
  used[start] = 1;
  let steps = 0;
  const free = (i: number) => neighbors(size, i).filter((j) => !used[j]);

  // まだ 通っていない マスが とり残されて いないか（行き止まりの マスは 道の 終わりの 1 つだけ）
  const hopeful = (cur: number): boolean => {
    let ends = 0;
    for (let u = 0; u < n; u++) {
      if (used[u]) continue;
      const nb = neighbors(size, u);
      const touchesHead = nb.includes(cur);
      const deg = nb.filter((j) => !used[j]).length + (touchesHead ? 1 : 0);
      if (deg === 0) return false;
      if (deg === 1 && !touchesHead && ++ends > 1) return false;
    }
    return true;
  };

  const dfs = (cur: number): boolean => {
    if (path.length === goal) return true;
    if (++steps > limit || !hopeful(cur)) return false;
    // 行き先の となりの 数が すくない順（同じなら ばらばら）
    const next = shuffle(rng, free(cur)).sort((a, b) => free(a).length - free(b).length);
    for (const j of next) {
      used[j] = 1;
      path.push(j);
      if (dfs(j)) return true;
      path.pop();
      used[j] = 0;
    }
    return false;
  };
  return dfs(start) ? path : null;
}

/** もんだいを つくる（かべ walls 個。とける ことを 道を さがして たしかめる） */
export function createStrokePuzzle(rng: Rng, size: number, wallCount: number): StrokePuzzle & { solution: number[] } {
  const n = size * size;
  for (let tries = 0; tries < 300; tries++) {
    const cells = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    const walls = new Set(cells.slice(0, Math.min(wallCount, n - 2)));
    const start = cells[walls.size + randInt(rng, n - walls.size)] as number;
    const solution = findPath(size, walls, start, rng);
    if (solution) return { size, walls: [...walls].sort((a, b) => a - b), start, solution };
  }
  // 念のため：かべなしの へびの道（ぜったい とける）
  return { size, walls: [], start: 0, solution: Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    return r * size + (r % 2 === 0 ? c : size - 1 - c);
  }) };
}

export function startStroke(p: StrokePuzzle): StrokeState {
  return { ...p, path: [p.start] };
}

export type StrokeMove =
  | { kind: 'extend' } // 1 マス すすんだ
  | { kind: 'back'; removed: number } // 通った マスまで もどった
  | { kind: 'ignored' } // いまの マス・かべ
  | { kind: 'far' }; // となりでない マス

/** マスを えらぶ：となりの あいている マスなら すすむ。通った マスなら そこまで もどる */
export function stepStroke(s: StrokeState, index: number): { state: StrokeState; move: StrokeMove } {
  const head = s.path[s.path.length - 1] as number;
  if (index === head || s.walls.includes(index) || index < 0 || index >= s.size * s.size)
    return { state: s, move: { kind: 'ignored' } };
  const at = s.path.indexOf(index);
  if (at >= 0) {
    return { state: { ...s, path: s.path.slice(0, at + 1) }, move: { kind: 'back', removed: s.path.length - 1 - at } };
  }
  if (!isAdjacent(s.size, head, index)) return { state: s, move: { kind: 'far' } };
  return { state: { ...s, path: [...s.path, index] }, move: { kind: 'extend' } };
}

/** 1 つ もどす（スタートだけなら そのまま） */
export function undoStroke(s: StrokeState): StrokeState {
  return s.path.length > 1 ? { ...s, path: s.path.slice(0, -1) } : s;
}

export const isComplete = (s: StrokeState): boolean => s.path.length === openCount(s);

/** いきどまり（まだ 終わっていないのに すすめる マスが ない） */
export function isStuck(s: StrokeState): boolean {
  if (isComplete(s)) return false;
  const head = s.path[s.path.length - 1] as number;
  return !neighbors(s.size, head).some((j) => !s.walls.includes(j) && !s.path.includes(j));
}

/** 保存した 道が 正しいか（スタートから となりへ、かべ・2 回目なし） */
export function isValidState(s: StrokeState): boolean {
  const n = s.size * s.size;
  const walls = new Set(s.walls);
  if (s.walls.some((w) => !Number.isInteger(w) || w < 0 || w >= n) || walls.size !== s.walls.length) return false;
  if (walls.has(s.start) || s.path[0] !== s.start) return false;
  const seen = new Set<number>();
  for (let k = 0; k < s.path.length; k++) {
    const i = s.path[k] as number;
    if (!Number.isInteger(i) || i < 0 || i >= n || walls.has(i) || seen.has(i)) return false;
    if (k > 0 && !isAdjacent(s.size, s.path[k - 1] as number, i)) return false;
    seen.add(i);
  }
  return true;
}
