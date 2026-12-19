/** [0, 1) の乱数を返す関数。シードが同じなら同じ列を返す */
export type Rng = () => number;

/** シード付き乱数（mulberry32） */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 新しいゲーム用のシードを作る（ここだけが外部の乱数源に触れる） */
export function randomSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  }
  return Math.floor(Math.random() * 4294967296);
}

/** 0 以上 n 未満の整数 */
export function randInt(rng: Rng, n: number): number {
  return Math.floor(rng() * n);
}

/** 新しい配列としてシャッフルする（Fisher–Yates） */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

/** 1〜n の連番 */
export function range1(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

/** 0〜n-1 から重複なく k 個選び、昇順で返す */
export function sampleIndices(rng: Rng, n: number, k: number): number[] {
  const all = Array.from({ length: n }, (_, i) => i);
  return shuffle(rng, all)
    .slice(0, Math.min(k, n))
    .sort((x, y) => x - y);
}
