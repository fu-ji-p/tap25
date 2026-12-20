import { randInt, shuffle, type Rng } from './rng';

/**
 * もぐらたたき（押してはダメ付き）。
 * きいろ（go）は すばやく タッチで +1、あか（nogo）を タッチすると -1。
 * きいろを 見のがしても 減点は なし。とくてん = あたり − あかを おした数。
 */

export type MoleKind = 'go' | 'nogo';
export type Mole = { readonly cell: number; readonly kind: MoleKind };

export type WhackState = {
  readonly cellCount: number;
  readonly schedule: readonly Mole[];
  /** つぎに出す もぐら（0 始まり） */
  readonly next: number;
  /** いま出ている もぐら */
  readonly active: (Mole & { readonly shownAt: number }) | null;
  /** きいろを たたいた数 */
  readonly hits: number;
  /** あかを おしてしまった数 */
  readonly nogoTaps: number;
  /** きいろを 見のがした数 */
  readonly missed: number;
  /** あかを がまんできた数 */
  readonly avoided: number;
  /** きいろを たたくまでの時間の合計（ミリ秒） */
  readonly reactionTotalMs: number;
};

export type WhackTapResult = 'hit' | 'nogo' | 'ignored';
export type WhackExpireResult = 'missed' | 'avoided' | 'none';

/** 連続する あかは 2 ひきまで、さいしょの 2 ひきは きいろ */
function validKinds(kinds: readonly MoleKind[]): boolean {
  if (kinds[0] === 'nogo' || kinds[1] === 'nogo') return false;
  for (let i = 2; i < kinds.length; i++) {
    if (kinds[i] === 'nogo' && kinds[i - 1] === 'nogo' && kinds[i - 2] === 'nogo') return false;
  }
  return true;
}

/** 出る順番を作る。同じマスに 2 回続けては出さない */
export function createSchedule(rng: Rng, cellCount: number, goCount: number, nogoCount: number): Mole[] {
  const base: MoleKind[] = [...Array<MoleKind>(goCount).fill('go'), ...Array<MoleKind>(nogoCount).fill('nogo')];
  let kinds = shuffle(rng, base);
  for (let guard = 0; !validKinds(kinds) && guard < 1000; guard++) kinds = shuffle(rng, base);
  let prev = -1;
  return kinds.map((kind) => {
    let cell = randInt(rng, cellCount);
    while (cell === prev) cell = randInt(rng, cellCount);
    prev = cell;
    return { cell, kind };
  });
}

export function createWhack(rng: Rng, cellCount: number, goCount: number, nogoCount: number): WhackState {
  return {
    cellCount,
    schedule: createSchedule(rng, cellCount, goCount, nogoCount),
    next: 0,
    active: null,
    hits: 0,
    nogoTaps: 0,
    missed: 0,
    avoided: 0,
    reactionTotalMs: 0,
  };
}

/** つぎの もぐらを出す（もう出ているとき・ぜんぶ出たときは そのまま） */
export function showMole(s: WhackState, now: number): WhackState {
  const mole = s.schedule[s.next];
  if (s.active || !mole) return s;
  return { ...s, active: { ...mole, shownAt: now }, next: s.next + 1 };
}

export function tapWhack(s: WhackState, cell: number, now: number): { state: WhackState; result: WhackTapResult } {
  const a = s.active;
  if (!a || cell !== a.cell) return { state: s, result: 'ignored' };
  if (a.kind === 'go') {
    return {
      state: { ...s, active: null, hits: s.hits + 1, reactionTotalMs: s.reactionTotalMs + Math.max(0, now - a.shownAt) },
      result: 'hit',
    };
  }
  return { state: { ...s, active: null, nogoTaps: s.nogoTaps + 1 }, result: 'nogo' };
}

/** 出ている時間が終わった */
export function expireMole(s: WhackState): { state: WhackState; result: WhackExpireResult } {
  const a = s.active;
  if (!a) return { state: s, result: 'none' };
  if (a.kind === 'go') return { state: { ...s, active: null, missed: s.missed + 1 }, result: 'missed' };
  return { state: { ...s, active: null, avoided: s.avoided + 1 }, result: 'avoided' };
}

export const score = (s: WhackState): number => s.hits - s.nogoTaps;
export const remaining = (s: WhackState): number => s.schedule.length - s.next + (s.active ? 1 : 0);
export const isFinished = (s: WhackState): boolean => s.next >= s.schedule.length && s.active === null;
export const goTotal = (s: WhackState): number => s.schedule.filter((m) => m.kind === 'go').length;

/** たたくまでの へいきん時間（1 ぴきも たたいていなければ null） */
export const averageReactionMs = (s: WhackState): number | null =>
  s.hits > 0 ? Math.round(s.reactionTotalMs / s.hits) : null;

/** index ばんめ（0 始まり）の もぐらが出ている時間。さいごに向かって endSpeed 倍まで短くなる */
export function showDuration(baseMs: number, index: number, total: number, endSpeed: number): number {
  const progress = total > 1 ? Math.min(1, Math.max(0, index / (total - 1))) : 0;
  return Math.round(baseMs * (1 - (1 - endSpeed) * progress));
}
