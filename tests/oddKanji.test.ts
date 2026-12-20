import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import {
  KANJI_PAIRS,
  charAt,
  createOddKanji,
  currentQuestion,
  tapOddKanji,
  totalTimeMs,
} from '../src/core/oddKanji';

describe('oddKanji', () => {
  it('漢字の組は 20 組、どれも 1 字ずつのちがう字で、画数の少ない順', () => {
    expect(KANJI_PAIRS).toHaveLength(20);
    const all = new Set<string>();
    KANJI_PAIRS.forEach((p, i) => {
      expect([...p.a]).toHaveLength(1);
      expect([...p.b]).toHaveLength(1);
      expect(p.a).not.toBe(p.b);
      all.add(p.a);
      all.add(p.b);
      if (i > 0) expect(p.strokes).toBeGreaterThanOrEqual(KANJI_PAIRS[i - 1]!.strokes);
    });
    // 同じ字が 2 つの組に出てこない
    expect(all.size).toBe(40);
    expect(KANJI_PAIRS[0]!.strokes).toBeLessThanOrEqual(3);
    expect(KANJI_PAIRS[19]!.strokes).toBeGreaterThanOrEqual(15);
  });

  it.each([16, 25, 36])('%i マス：盤面は 1 つだけちがう字、ちがう字のマスで正解、20 問で cleared', (cellCount) => {
    let s = createOddKanji(createRng(8), cellCount);
    expect(s.questions).toHaveLength(20);
    for (let lv = 0; lv < 20; lv++) {
      const q = currentQuestion(s)!;
      expect(q.oddCell).toBeGreaterThanOrEqual(0);
      expect(q.oddCell).toBeLessThan(cellCount);
      const chars = Array.from({ length: cellCount }, (_, i) => charAt(q, i));
      expect(chars.filter((c) => c === q.odd)).toHaveLength(1);
      expect(chars.filter((c) => c === q.base)).toHaveLength(cellCount - 1);
      const pair = KANJI_PAIRS[lv]!;
      expect([q.base, q.odd].sort()).toEqual([pair.a, pair.b].sort());
      const r = tapOddKanji(s, q.oddCell);
      expect(r.result).toBe(lv === 19 ? 'cleared' : 'correct');
      s = r.state;
    }
    expect(tapOddKanji(s, 0).result).toBe('ignored');
  });

  it('ちがう字のマス以外はまちがい（+1 秒、問題は進まない）。範囲外は無視', () => {
    let s = createOddKanji(createRng(2), 25);
    const q = currentQuestion(s)!;
    const wrong = (q.oddCell + 1) % 25;
    const r = tapOddKanji(s, wrong);
    expect(r.result).toBe('wrong');
    s = r.state;
    expect(s.misses).toBe(1);
    expect(s.index).toBe(0);
    expect(totalTimeMs(s, 8000, 1000)).toBe(9000);
    expect(tapOddKanji(s, 25).result).toBe('ignored');
    expect(tapOddKanji(s, -1).result).toBe('ignored');
  });

  it('どちらの字が ちがう字になるかは ランダム（両方出る）', () => {
    const odds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) odds.add(createOddKanji(createRng(seed), 25).questions[0]!.odd);
    expect([...odds].sort()).toEqual(['人', '入'].sort());
  });
});
