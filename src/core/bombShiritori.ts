import { randInt, shuffle, type Rng } from './rng';

/**
 * ばくだんしりとり。マスが一本道（へびのように折り返す）につながった盤面を、
 * しりとりの単語で 1 文字 1 マスずつ埋め、ゴールのマスに ぴったり止まればクリア。
 * つながる文字は 前の単語の最後のマスに重ねる（「うんどう」→「うさぎ」は「うんどうさぎ」で 6 マス）。
 * 単語の最後の文字が ばくだんマスに止まる単語は使えない（途中で通るのは OK）。
 */

/** 単語の文字数の上限（辞書も同じ） */
export const MAX_WORD_LEN = 10;

/** 小さい文字 → 大きい文字（小さい文字で終わったら、次は大きい文字から） */
const SMALL_TO_LARGE: Readonly<Record<string, string>> = {
  ぁ: 'あ',
  ぃ: 'い',
  ぅ: 'う',
  ぇ: 'え',
  ぉ: 'お',
  っ: 'つ',
  ゃ: 'や',
  ゅ: 'ゆ',
  ょ: 'よ',
  ゎ: 'わ',
  ゕ: 'か',
  ゖ: 'け',
};

/** カタカナ → ひらがな（ー はそのまま） */
export function toHiragana(s: string): string {
  return s.replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** ひらがな（と ー）だけでできているか */
export function isKanaWord(s: string): boolean {
  return /^[\u3041-\u3096\u30FC]+$/.test(s);
}

/** この単語の次は どの文字から始めるか（最後の文字。小さい文字は大きい文字に） */
export function nextCharAfter(word: string): string {
  const last = word.slice(-1);
  return SMALL_TO_LARGE[last] ?? last;
}

/** しりとりで使える形の単語か（2〜10 文字、ひらがな、「ん」「ー」で終わらない） */
export function isPlayable(word: string): boolean {
  return (
    word.length >= 2 &&
    word.length <= MAX_WORD_LEN &&
    isKanaWord(word) &&
    !word.endsWith('ん') &&
    !word.endsWith('ー')
  );
}

/** 一本道の k ばんめ（0 始まり）のマスが、盤面（行ごとに左から）の何ばんめか */
export function pathToGrid(side: number, k: number): number {
  const row = Math.floor(k / side);
  const col = k % side;
  return row * side + (row % 2 === 0 ? col : side - 1 - col);
}

export type BombBoard = {
  /** 盤面の一辺 */
  readonly side: number;
  /** マスの数（ゴール = cellCount - 1） */
  readonly cellCount: number;
  /** 一本道の順で、ばくだんマスか */
  readonly bombs: readonly boolean[];
  /** さいしょの単語の はじめの文字 */
  readonly startChar: string;
};

export type PlacedWord = {
  readonly word: string;
  /** 一本道の何マス目から何マス目まで（0 始まり、両端を含む） */
  readonly from: number;
  readonly to: number;
  /** みんなで あそぶときの 言った人（0 始まり） */
  readonly player?: number;
};

export type ShiritoriState = {
  readonly board: BombBoard;
  readonly words: readonly PlacedWord[];
  /** うまっているマスの数（つながる文字は重なるので、単語の文字数の合計より少ない） */
  readonly filled: number;
  readonly nextChar: string;
  readonly used: ReadonlySet<string>;
  readonly cleared: boolean;
};

export function createShiritori(board: BombBoard): ShiritoriState {
  return { board, words: [], filled: 0, nextChar: board.startChar, used: new Set(), cleared: false };
}

export type NgReason =
  | 'notKana'
  | 'tooShort'
  | 'wrongStart'
  | 'endsN'
  | 'endsLong'
  | 'used'
  | 'overGoal'
  | 'bomb'
  | 'notInDict';

export type WordCheck =
  | { readonly ok: true; readonly word: string; readonly from: number; readonly to: number; readonly cleared: boolean }
  | { readonly ok: false; readonly reason: NgReason; readonly word: string; readonly from: number; readonly to: number };

export type WordSet = { has(word: string): boolean };

/**
 * 単語を置けるか調べる。理由の順番：ひらがな → 文字数 → つながり → 「ん」「ー」 → 使用済み →
 * ゴール越え → ばくだん → 辞書（allowUnknown なら辞書は見ない。「みんなで OK」用）
 */
export function checkWord(s: ShiritoriState, raw: string, dict: WordSet, opts: { allowUnknown?: boolean } = {}): WordCheck {
  const word = toHiragana(raw.trim());
  const from = nextFrom(s);
  const to = from + word.length - 1;
  const ng = (reason: NgReason): WordCheck => ({ ok: false, reason, word, from, to });
  if (!word || !isKanaWord(word)) return ng('notKana');
  if (word.length < 2) return ng('tooShort');
  if (word[0] !== s.nextChar) return ng('wrongStart');
  if (word.endsWith('ん')) return ng('endsN');
  if (word.endsWith('ー')) return ng('endsLong');
  if (s.used.has(word)) return ng('used');
  if (to >= s.board.cellCount) return ng('overGoal');
  if (s.board.bombs[to]) return ng('bomb');
  if (!opts.allowUnknown && !dict.has(word)) return ng('notInDict');
  return { ok: true, word, from, to, cleared: to === s.board.cellCount - 1 };
}

/** 次の単語が始まるマス。2 つ目からは 前の単語の最後のマスに重ねる */
export const nextFrom = (s: ShiritoriState): number => (s.words.length === 0 ? 0 : s.filled - 1);

/** checkWord で ok だった単語を置く */
export function placeWord(s: ShiritoriState, check: WordCheck & { ok: true }, player?: number): ShiritoriState {
  if (s.cleared || check.from !== nextFrom(s)) return s;
  const used = new Set(s.used);
  used.add(check.word);
  const placed: PlacedWord = player === undefined ? { word: check.word, from: check.from, to: check.to } : { word: check.word, from: check.from, to: check.to, player };
  return {
    ...s,
    words: [...s.words, placed],
    filled: check.to + 1,
    nextChar: nextCharAfter(check.word),
    used,
    cleared: check.cleared,
  };
}

export const remainingCells = (s: ShiritoriState): number => s.board.cellCount - s.filled;

/** NG の理由を ことばで */
export function ngMessage(reason: NgReason, word: string, nextChar: string): string {
  switch (reason) {
    case 'notKana':
      return 'ひらがなで いれてね';
    case 'tooShort':
      return '2もじ いじょうの ことばに してね';
    case 'wrongStart':
      return `「${word}」は「${nextChar}」から はじまって いないよ`;
    case 'endsN':
      return `「${word}」は「ん」で おわるよ`;
    case 'endsLong':
      return `「${word}」は「ー」で おわるよ`;
    case 'used':
      return `「${word}」は もう つかったよ`;
    case 'overGoal':
      return `「${word}」は ゴールを こえちゃうよ`;
    case 'bomb':
      return `「${word}」は ばくだんに とまっちゃうよ`;
    case 'notInDict':
      return `「${word}」は じしょに ないよ`;
  }
}

/* ===== 盤面づくり（かならず解ける盤面にする） ===== */

/** はじめの文字 → 文字数 → 次の文字 → 単語 の索引（しりとりで使える形の単語だけ） */
export type WordIndex = ReadonlyMap<string, ReadonlyMap<number, ReadonlyMap<string, readonly string[]>>>;

export function buildWordIndex(words: Iterable<string>): WordIndex {
  const index = new Map<string, Map<number, Map<string, string[]>>>();
  for (const w of words) {
    if (!isPlayable(w)) continue;
    const first = w[0]!;
    let byLen = index.get(first);
    if (!byLen) index.set(first, (byLen = new Map()));
    let byNext = byLen.get(w.length);
    if (!byNext) byLen.set(w.length, (byNext = new Map()));
    const next = nextCharAfter(w);
    let list = byNext.get(next);
    if (!list) byNext.set(next, (list = []));
    list.push(w);
  }
  return index;
}

/** その文字から始まる、しりとりで使える単語の数 */
export function countStartingWith(index: WordIndex, ch: string): number {
  let n = 0;
  index.get(ch)?.forEach((byNext) => byNext.forEach((list) => (n += list.length)));
  return n;
}

/** はじめの文字の候補（「ぬ」「る」などの むずかしい文字は入れない） */
export const START_CHAR_CANDIDATES = [...'あいうえおかきくけこさしすせそたちつてとなにのはひふへほまみむめもやゆよらりれわがぎぐげござじずぜぞだでどばびぶべぼぱぴぷぺぽ'];

/** 辞書で十分たくさんの単語が始まる文字だけを はじめの文字にする */
export function startCharsFor(index: WordIndex, minWords = 300): string[] {
  return START_CHAR_CANDIDATES.filter((c) => countStartingWith(index, c) >= minWords);
}

class SearchTimeout extends Error {}

/**
 * はじめの文字から ゴールに ぴったり止まる単語の並びを 1 つ探す（つながる文字は重ねる）。
 * 見つかれば単語の並び、ないことが分かれば null、時間切れなら 'timeout'。
 */
export function findSolution(
  board: Pick<BombBoard, 'cellCount' | 'bombs' | 'startChar'>,
  index: WordIndex,
  opts: { now?: () => number; timeLimitMs?: number } = {},
): string[] | null | 'timeout' {
  const now = opts.now ?? (() => Date.now());
  const deadline = now() + (opts.timeLimitMs ?? 300);
  const n = board.cellCount;
  const failed = new Set<string>();
  const used = new Set<string>();
  const path: string[] = [];
  let steps = 0;

  const dfs = (pos: number, ch: string): boolean => {
    if (++steps % 256 === 0 && now() > deadline) throw new SearchTimeout();
    const key = `${pos}:${ch}`;
    if (failed.has(key)) return false;
    const byLen = index.get(ch);
    if (byLen) {
      for (let len = Math.min(MAX_WORD_LEN, n - pos); len >= 2; len--) {
        const end = pos + len - 1;
        if (board.bombs[end]) continue;
        const byNext = byLen.get(len);
        if (!byNext) continue;
        for (const [next, list] of byNext) {
          const w = list.find((x) => !used.has(x));
          if (!w) continue;
          if (end === n - 1) {
            path.push(w);
            return true;
          }
          used.add(w);
          path.push(w);
          // 次の単語は この単語の最後のマスから始まる
          if (dfs(end, next)) return true;
          path.pop();
          used.delete(w);
        }
      }
    }
    failed.add(key);
    return false;
  };

  try {
    return dfs(0, board.startChar) ? path : null;
  } catch (e) {
    if (e instanceof SearchTimeout) return 'timeout';
    throw e;
  }
}

/**
 * ばくだんの位置を決める。1・2 マス目、ゴール、ゴールの 1 つ前には置かない。3 つ以上は続けない
 */
export function placeBombs(rng: Rng, cellCount: number, count: number): boolean[] {
  const allowed: number[] = [];
  for (let i = 2; i <= cellCount - 3; i++) allowed.push(i);
  for (let guard = 0; guard < 1000; guard++) {
    const bombs = Array<boolean>(cellCount).fill(false);
    for (const i of shuffle(rng, allowed).slice(0, count)) bombs[i] = true;
    if (!hasThreeInRow(bombs)) return bombs;
  }
  throw new Error('ばくだんを置けません');
}

function hasThreeInRow(bombs: readonly boolean[]): boolean {
  for (let i = 2; i < bombs.length; i++) if (bombs[i] && bombs[i - 1] && bombs[i - 2]) return true;
  return false;
}

/** かならず解ける盤面を作る（解けない・探索が時間切れなら作り直す） */
export function createBombBoard(
  rng: Rng,
  side: number,
  bombCount: number,
  index: WordIndex,
  opts: { now?: () => number; timeLimitMs?: number; startChars?: readonly string[]; maxTries?: number } = {},
): { board: BombBoard; solution: string[] } {
  const cellCount = side * side;
  const chars = opts.startChars ?? startCharsFor(index);
  if (chars.length === 0) throw new Error('はじめの文字が ありません');
  const maxTries = opts.maxTries ?? 200;
  for (let t = 0; t < maxTries; t++) {
    const board: BombBoard = {
      side,
      cellCount,
      bombs: placeBombs(rng, cellCount, bombCount),
      startChar: chars[randInt(rng, chars.length)]!,
    };
    const sol = findSolution(board, index, opts);
    if (Array.isArray(sol)) return { board, solution: sol };
  }
  throw new Error('解ける盤面が作れませんでした');
}
