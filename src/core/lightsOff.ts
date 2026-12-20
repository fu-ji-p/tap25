import { sampleIndices, type Rng } from './rng';

/**
 * ひかりけし。マスを押すと、そのマスと上下左右のマスの点灯が反転する。全部消せばクリア。
 * 問題は「全部消えた盤面から、いくつかのマスを押した状態」として作るので、必ず解ける。
 * plan には「あとどのマスを押せば消えるか」を持つ（同じマスを 2 回押すと元に戻るので、押すたびに反転させる）。
 */
export type LightsOffState = {
  readonly size: number;
  readonly lights: readonly boolean[];
  /** このマスたちを 1 回ずつ押せば全部消える */
  readonly plan: readonly boolean[];
  /** 押した回数 */
  readonly moves: number;
};

/** index のマスとその上下左右（盤面の中だけ） */
export function affected(index: number, size: number): number[] {
  const r = Math.floor(index / size);
  const c = index % size;
  const out = [index];
  if (r > 0) out.push(index - size);
  if (r < size - 1) out.push(index + size);
  if (c > 0) out.push(index - 1);
  if (c < size - 1) out.push(index + 1);
  return out;
}

/** 点灯の配列に、index を押した効果を加えた新しい配列 */
export function toggled(lights: readonly boolean[], index: number, size: number): boolean[] {
  const next = lights.slice();
  for (const i of affected(index, size)) next[i] = !next[i];
  return next;
}

export const litCount = (s: Pick<LightsOffState, 'lights'>) => s.lights.filter(Boolean).length;

export const isCleared = (s: Pick<LightsOffState, 'lights'>) => s.lights.every((v) => !v);

/**
 * 問題を作る。消えた盤面から presses 個のちがうマスを押す。
 * 点灯が 3 つ未満になったとき（押した効果が打ち消し合ったときなど）は作り直す。
 */
export function createLightsOff(rng: Rng, size: number, presses: number): LightsOffState {
  const n = size * size;
  for (;;) {
    const picks = sampleIndices(rng, n, Math.min(presses, n));
    let lights: boolean[] = Array.from({ length: n }, () => false);
    const plan: boolean[] = Array.from({ length: n }, () => false);
    for (const i of picks) {
      lights = toggled(lights, i, size);
      plan[i] = true;
    }
    if (lights.filter(Boolean).length >= 3) return { size, lights, plan, moves: 0 };
  }
}

/** マスを押す。範囲外は無視（moved=false） */
export function pressLight(s: LightsOffState, index: number): { state: LightsOffState; moved: boolean; cleared: boolean } {
  if (!Number.isInteger(index) || index < 0 || index >= s.lights.length || isCleared(s)) {
    return { state: s, moved: false, cleared: isCleared(s) };
  }
  const plan = s.plan.slice();
  plan[index] = !plan[index];
  const state = { ...s, lights: toggled(s.lights, index, s.size), plan, moves: s.moves + 1 };
  return { state, moved: true, cleared: isCleared(state) };
}

/** ヒント：次に押すとよいマス（解き方の 1 つ）。消えていれば null */
export function hintCell(s: LightsOffState): number | null {
  if (isCleared(s)) return null;
  const i = s.plan.indexOf(true);
  return i < 0 ? null : i;
}
