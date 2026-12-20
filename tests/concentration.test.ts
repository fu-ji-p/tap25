import { describe, expect, it } from 'vitest';
import { cellCountOf, type Difficulty } from '../src/config';
import { createRng } from '../src/core/rng';
import {
  blankIndex,
  createConcentration,
  hidePending,
  isCleared,
  matchedPairs,
  tapConcentration,
  type ConcentrationState,
} from '../src/core/concentration';

/** 同じ数字のマスの組を返す */
function pairsOf(s: ConcentrationState): [number, number][] {
  const map = new Map<number, number[]>();
  s.cards.forEach((v, i) => {
    if (v !== null) map.set(v, [...(map.get(v) ?? []), i]);
  });
  return [...map.values()].map(([a, b]) => [a!, b!]);
}

function tap(s: ConcentrationState, i: number) {
  return tapConcentration(s, i);
}

describe('concentration', () => {
  it.each<[Difficulty, number, number | null]>([
    ['easy', 8, null],
    ['normal', 12, 12],
    ['hard', 18, null],
  ])('%s：ペア %i 組、使わないマスは %s', (d, pairs, blank) => {
    const s = createConcentration(createRng(1), cellCountOf(d));
    expect(s.cards).toHaveLength(cellCountOf(d));
    expect(s.pairs).toBe(pairs);
    expect(blankIndex(cellCountOf(d))).toBe(blank);
    if (blank !== null) expect(s.cards[blank]).toBeNull();
    expect(s.cards.filter((v) => v === null)).toHaveLength(blank === null ? 0 : 1);
    // 1〜pairs がちょうど 2 枚ずつ
    for (let n = 1; n <= pairs; n++) expect(s.cards.filter((v) => v === n)).toHaveLength(2);
  });

  it('同じシードなら同じ並び、ちがうシードならちがう並び', () => {
    expect(createConcentration(createRng(7), 36).cards).toEqual(createConcentration(createRng(7), 36).cards);
    expect(createConcentration(createRng(7), 36).cards).not.toEqual(createConcentration(createRng(8), 36).cards);
  });

  it('そろうと matched になり、てかずが 1 ふえる', () => {
    let s = createConcentration(createRng(2), 16);
    const [a, b] = pairsOf(s)[0]!;
    let r = tap(s, a);
    expect(r.event).toEqual({ type: 'flip', index: a });
    s = r.state;
    expect(s.turns).toBe(0);
    r = tap(s, b);
    expect(r.event).toEqual({ type: 'match', a, b, cleared: false });
    s = r.state;
    expect(s.turns).toBe(1);
    expect(s.matched[a] && s.matched[b]).toBe(true);
    expect(matchedPairs(s)).toBe(1);
    // そろったマスは押しても無視
    expect(tap(s, a).event.type).toBe('ignored');
  });

  it('そろわないと pending になり、次のタップで裏返る', () => {
    let s = createConcentration(createRng(3), 16);
    const [[a], [c]] = pairsOf(s) as [[number, number], [number, number]];
    s = tap(s, a).state;
    let r = tap(s, c);
    expect(r.event).toEqual({ type: 'mismatch', a, b: c });
    s = r.state;
    expect(s.pending).toEqual([a, c]);
    expect(s.turns).toBe(1);
    // 別のマスをめくると、前の 2 枚は裏返る
    const other = s.cards.findIndex((_, i) => i !== a && i !== c);
    r = tap(s, other);
    expect(r.hidden).toEqual([a, c]);
    expect(r.state.pending).toBeNull();
    expect(r.state.first).toBe(other);
  });

  it('pending の 1 枚をめくり直せる。時間切れの hidePending でも裏返る', () => {
    let s = createConcentration(createRng(4), 16);
    const [[a], [c]] = pairsOf(s) as [[number, number], [number, number]];
    s = tap(tap(s, a).state, c).state;
    const r = tap(s, a);
    expect(r.event).toEqual({ type: 'flip', index: a });
    expect(r.hidden).toEqual([a, c]);
    expect(hidePending(s).pending).toBeNull();
  });

  it('1 枚目をもう一度押す・使わないマス・範囲外は無視', () => {
    let s = createConcentration(createRng(5), 25);
    s = tap(s, 0).state;
    expect(tap(s, 0).event.type).toBe('ignored');
    expect(tap(s, 12).event.type).toBe('ignored');
    expect(tap(s, 25).event.type).toBe('ignored');
    expect(tap(s, -1).event.type).toBe('ignored');
  });

  it.each([16, 25, 36])('%i マス：最短（ペア数）のてかずで クリアできる', (cellCount) => {
    let s = createConcentration(createRng(6), cellCount);
    const pairs = pairsOf(s);
    pairs.forEach(([a, b], k) => {
      s = tap(s, a).state;
      const r = tap(s, b);
      expect(r.event).toEqual({ type: 'match', a, b, cleared: k === pairs.length - 1 });
      s = r.state;
    });
    expect(isCleared(s)).toBe(true);
    expect(s.turns).toBe(s.pairs);
    // クリア後は何を押しても無視
    expect(tap(s, 0).event.type).toBe('ignored');
  });
});
