import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, type Difficulty } from '../src/config';
import { createRng } from '../src/core/rng';
import { affected, createLightsOff, hintCell, isCleared, litCount, pressLight, toggled, type LightsOffState } from '../src/core/lightsOff';

const solveByPlan = (s: LightsOffState) => {
  let st = s;
  s.plan.forEach((p, i) => {
    if (p) st = pressLight(st, i).state;
  });
  return st;
};

describe('lightsOff', () => {
  it('押したマスと上下左右だけが反転する（角・辺・まん中）', () => {
    expect(affected(0, 5).sort((a, b) => a - b)).toEqual([0, 1, 5]);
    expect(affected(2, 5).sort((a, b) => a - b)).toEqual([1, 2, 3, 7]);
    expect(affected(12, 5).sort((a, b) => a - b)).toEqual([7, 11, 12, 13, 17]);
    expect(affected(24, 5).sort((a, b) => a - b)).toEqual([19, 23, 24]);
    const off = Array.from({ length: 16 }, () => false);
    const once = toggled(off, 5, 4);
    expect(once.map((v, i) => (v ? i : -1)).filter((i) => i >= 0)).toEqual([1, 4, 5, 6, 9]);
    expect(toggled(once, 5, 4)).toEqual(off);
  });

  it('むずかしさごとに問題を作るとき押す数は 4・6・8', () => {
    expect(DIFFICULTIES.easy.lightsPresses).toBe(4);
    expect(DIFFICULTIES.normal.lightsPresses).toBe(6);
    expect(DIFFICULTIES.hard.lightsPresses).toBe(8);
  });

  it.each<Difficulty>(['easy', 'normal', 'hard'])('%s：作った問題は点灯 3 つ以上、plan どおり押せば必ず消える', (d) => {
    const { size, lightsPresses } = DIFFICULTIES[d];
    for (let seed = 1; seed <= 50; seed++) {
      const s = createLightsOff(createRng(seed), size, lightsPresses);
      expect(s.lights).toHaveLength(size * size);
      expect(litCount(s)).toBeGreaterThanOrEqual(3);
      expect(s.plan.filter(Boolean)).toHaveLength(lightsPresses);
      expect(s.moves).toBe(0);
      const solved = solveByPlan(s);
      expect(isCleared(solved)).toBe(true);
    }
  });

  it('寄り道しても plan が更新され、ヒントをたどれば必ず消える', () => {
    let s = createLightsOff(createRng(77), 5, 6);
    // てきとうに押す
    for (const i of [0, 7, 7, 18, 24, 3]) s = pressLight(s, i).state;
    expect(s.moves).toBe(6);
    let guard = 0;
    while (!isCleared(s) && guard++ < 100) {
      const h = hintCell(s);
      expect(h).not.toBeNull();
      s = pressLight(s, h!).state;
    }
    expect(isCleared(s)).toBe(true);
    expect(hintCell(s)).toBeNull();
  });

  it('消えたら cleared、その後と範囲外は動かない', () => {
    const s0 = createLightsOff(createRng(5), 4, 4);
    const picks = s0.plan.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
    let s = s0;
    picks.forEach((i, k) => {
      const r = pressLight(s, i);
      expect(r.moved).toBe(true);
      expect(r.cleared).toBe(k === picks.length - 1);
      s = r.state;
    });
    expect(pressLight(s, 0).moved).toBe(false);
    expect(pressLight(s0, 16).moved).toBe(false);
    expect(pressLight(s0, -1).moved).toBe(false);
  });
});
