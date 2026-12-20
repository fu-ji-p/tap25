import { randInt, sampleIndices, type Rng } from './rng';

/**
 * どこがかわった？
 * もようを 覚えたあと、1 マスだけ かわる（ふえる・きえる・べつの もようになる）。かわった マスを 当てる。
 * もようは 0〜kinds-1 の番号、空きマスは null。
 */
export type Pattern = readonly (number | null)[];

/** add: 空きマスに ふえた / remove: きえた / swap: べつの もように かわった */
export type SpotChangeKind = 'add' | 'remove' | 'swap';

export type SpotRound = {
  readonly level: number;
  readonly before: Pattern;
  readonly after: Pattern;
  readonly changed: number;
  readonly kind: SpotChangeKind;
};

export type SpotBoard = {
  /** マス数（16 / 25 / 36） */
  readonly cellCount: number;
  /** レベル 1 の もようの数 */
  readonly start: number;
  /** もようの数の 上限 */
  readonly max: number;
  /** もようの 種類 */
  readonly kinds: number;
};

/** レベル n の もようの数（start + n - 1、上限 max。空きマスが 1 つは 残るように する） */
export function pieceCount(level: number, board: SpotBoard): number {
  return Math.min(board.start + Math.max(1, level) - 1, board.max, board.cellCount - 1);
}

/** 1 レベルぶんの もんだいを作る */
export function makeRound(rng: Rng, level: number, board: SpotBoard): SpotRound {
  const n = pieceCount(level, board);
  const before: (number | null)[] = Array.from({ length: board.cellCount }, () => null);
  for (const i of sampleIndices(rng, board.cellCount, n)) before[i] = randInt(rng, board.kinds);

  const filled = before.flatMap((k, i) => (k === null ? [] : [i]));
  const empty = before.flatMap((k, i) => (k === null ? [i] : []));
  const kinds: SpotChangeKind[] = ['add'];
  if (filled.length >= 2) kinds.push('remove');
  if (board.kinds >= 2) kinds.push('swap');
  const kind = kinds[randInt(rng, kinds.length)] as SpotChangeKind;

  const after = before.slice();
  let changed: number;
  if (kind === 'add') {
    changed = empty[randInt(rng, empty.length)] as number;
    after[changed] = randInt(rng, board.kinds);
  } else if (kind === 'remove') {
    changed = filled[randInt(rng, filled.length)] as number;
    after[changed] = null;
  } else {
    changed = filled[randInt(rng, filled.length)] as number;
    const old = before[changed] as number;
    // old 以外から えらぶ
    const k = randInt(rng, board.kinds - 1);
    after[changed] = k >= old ? k + 1 : k;
  }
  return { level, before, after, changed, kind };
}

/** タッチした マスが かわった マスか */
export function isChanged(round: SpotRound, index: number): boolean {
  return index === round.changed;
}

/** 2 つの もようで ちがう マス（テスト・確認用） */
export function diffCells(a: Pattern, b: Pattern): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? null) !== (b[i] ?? null)) out.push(i);
  return out;
}
