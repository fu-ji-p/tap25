import { shuffle, type Rng } from './rng';

/**
 * しんけいすいじゃく。数字のペア（1・1、2・2 …）を裏向きに並べ、2 枚ずつめくって そろえる。
 * マス数が奇数（5×5）のときは、まん中の 1 マスを使わない（blank）。
 */
export type ConcentrationState = {
  /** 各マスの数字。null は使わないマス */
  readonly cards: readonly (number | null)[];
  /** そろったマス */
  readonly matched: readonly boolean[];
  /** 1 枚目としてめくってあるマス */
  readonly first: number | null;
  /** そろわなかった 2 枚（表のまま。時間がたつか次のタップで裏返る） */
  readonly pending: readonly [number, number] | null;
  /** 2 枚めくった回数（てかず） */
  readonly turns: number;
  /** ペアの数 */
  readonly pairs: number;
};

export type ConcentrationEvent =
  | { readonly type: 'ignored' }
  | { readonly type: 'flip'; readonly index: number }
  | { readonly type: 'match'; readonly a: number; readonly b: number; readonly cleared: boolean }
  | { readonly type: 'mismatch'; readonly a: number; readonly b: number };

export type ConcentrationTap = {
  readonly state: ConcentrationState;
  readonly event: ConcentrationEvent;
  /** このタップで裏返した（そろわなかった）2 枚。なければ null */
  readonly hidden: readonly [number, number] | null;
};

/** 使わないマスの位置（奇数のときだけ、まん中） */
export function blankIndex(cellCount: number): number | null {
  return cellCount % 2 === 1 ? Math.floor(cellCount / 2) : null;
}

export function createConcentration(rng: Rng, cellCount: number): ConcentrationState {
  const pairs = Math.floor(cellCount / 2);
  const values: number[] = [];
  for (let n = 1; n <= pairs; n++) values.push(n, n);
  const deck = shuffle(rng, values);
  const blank = blankIndex(cellCount);
  const cards: (number | null)[] = [];
  for (let i = 0; i < cellCount; i++) cards.push(i === blank ? null : (deck.shift() ?? null));
  return {
    cards,
    matched: cards.map(() => false),
    first: null,
    pending: null,
    turns: 0,
    pairs,
  };
}

export function matchedPairs(s: ConcentrationState): number {
  return s.matched.filter(Boolean).length / 2;
}

export function isCleared(s: ConcentrationState): boolean {
  return matchedPairs(s) === s.pairs;
}

/** そろわなかった 2 枚を裏返す */
export function hidePending(s: ConcentrationState): ConcentrationState {
  return s.pending ? { ...s, pending: null } : s;
}

/** マスをタップする。表になっているマス・そろったマス・使わないマスは無視する */
export function tapConcentration(s: ConcentrationState, index: number): ConcentrationTap {
  const ignored: ConcentrationTap = { state: s, event: { type: 'ignored' }, hidden: null };
  const card = s.cards[index];
  if (card === undefined || card === null || s.matched[index] || isCleared(s)) return ignored;
  if (index === s.first) return ignored;

  // 前のそろわなかった 2 枚を先に裏返す（そのうちの 1 枚をめくり直すのも OK）
  const hidden = s.pending;
  const base = hidePending(s);

  if (base.first === null) {
    return { state: { ...base, first: index }, event: { type: 'flip', index }, hidden };
  }

  const a = base.first;
  const turns = base.turns + 1;
  if (base.cards[a] === card) {
    const matched = base.matched.slice();
    matched[a] = true;
    matched[index] = true;
    const next = { ...base, matched, first: null, turns };
    return { state: next, event: { type: 'match', a, b: index, cleared: isCleared(next) }, hidden };
  }
  return {
    state: { ...base, first: null, pending: [a, index], turns },
    event: { type: 'mismatch', a, b: index },
    hidden,
  };
}
