import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import {
  averageReactionMs,
  createSchedule,
  createWhack,
  expireMole,
  goTotal,
  isFinished,
  remaining,
  score,
  showDuration,
  showMole,
  tapWhack,
} from '../src/core/whack';

describe('whack（もぐらたたき）', () => {
  it.each([16, 25, 36])('%i マス：きいろ 24・あか 8、同じマスは続かない、あかは 3 連続しない、さいしょ 2 ひきは きいろ', (n) => {
    for (let seed = 1; seed <= 40; seed++) {
      const sch = createSchedule(createRng(seed), n, 24, 8);
      expect(sch).toHaveLength(32);
      expect(sch.filter((m) => m.kind === 'go')).toHaveLength(24);
      expect(sch.filter((m) => m.kind === 'nogo')).toHaveLength(8);
      expect(sch[0]!.kind).toBe('go');
      expect(sch[1]!.kind).toBe('go');
      sch.forEach((m, i) => {
        expect(m.cell).toBeGreaterThanOrEqual(0);
        expect(m.cell).toBeLessThan(n);
        if (i > 0) expect(m.cell).not.toBe(sch[i - 1]!.cell);
        if (i > 1) expect([m.kind, sch[i - 1]!.kind, sch[i - 2]!.kind]).not.toEqual(['nogo', 'nogo', 'nogo']);
      });
    }
  });

  it('きいろを ぜんぶ たたいて あかを がまんすると まんてん（24）', () => {
    let s = createWhack(createRng(3), 25, 24, 8);
    expect(goTotal(s)).toBe(24);
    let t = 0;
    while (!isFinished(s)) {
      s = showMole(s, t);
      const a = s.active!;
      if (a.kind === 'go') s = tapWhack(s, a.cell, t + 400).state;
      else s = expireMole(s).state;
      t += 1000;
    }
    expect(score(s)).toBe(24);
    expect(s.avoided).toBe(8);
    expect(averageReactionMs(s)).toBe(400);
    expect(remaining(s)).toBe(0);
  });

  it('あかを おすと -1、きいろを 見のがしても 減点なし、ちがうマスは無視', () => {
    let s = createWhack(createRng(5), 16, 24, 8);
    s = showMole(s, 0);
    const first = s.active!;
    expect(first.kind).toBe('go');
    expect(tapWhack(s, (first.cell + 1) % 16, 100).result).toBe('ignored');
    const ex = expireMole(s);
    expect(ex.result).toBe('missed');
    s = ex.state;
    expect(score(s)).toBe(0);
    // あかが出るまで すすめる
    while (s.schedule[s.next]!.kind !== 'nogo') {
      s = showMole(s, 0);
      s = tapWhack(s, s.active!.cell, 300).state;
    }
    const before = score(s);
    s = showMole(s, 0);
    const r = tapWhack(s, s.active!.cell, 200);
    expect(r.result).toBe('nogo');
    expect(score(r.state)).toBe(before - 1);
    expect(r.state.active).toBeNull();
    // 出ていないときの タップは無視
    expect(tapWhack(r.state, 0, 0).result).toBe('ignored');
    expect(expireMole(r.state).result).toBe('none');
  });

  it('出ている時間は さいごに向かって 0.7 倍まで短くなる', () => {
    expect(showDuration(1000, 0, 32, 0.7)).toBe(1000);
    expect(showDuration(1000, 31, 32, 0.7)).toBe(700);
    const mid = showDuration(1000, 15, 32, 0.7);
    expect(mid).toBeLessThan(1000);
    expect(mid).toBeGreaterThan(700);
  });

  it('1 ぴきも たたかないと へいきん時間は null', () => {
    expect(averageReactionMs(createWhack(createRng(1), 25, 24, 8))).toBeNull();
  });
});
