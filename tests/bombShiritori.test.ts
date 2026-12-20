import WORDS_TXT from '../public/dict/words.txt?raw';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import {
  buildWordIndex,
  checkWord,
  createBombBoard,
  createShiritori,
  findSolution,
  isPlayable,
  nextCharAfter,
  nextFrom,
  ngMessage,
  pathToGrid,
  placeBombs,
  placeWord,
  remainingCells,
  startCharsFor,
  toHiragana,
  type BombBoard,
  type ShiritoriState,
  type WordCheck,
} from '../src/core/bombShiritori';

const DICT_WORDS = WORDS_TXT.split('\n').filter(Boolean);
const DICT = new Set(DICT_WORDS);
const INDEX = buildWordIndex(DICT_WORDS);

/** 10 マス、ばくだんは 3 マス目（インデックス 2）と 7 マス目（6）、はじめは「り」 */
const BOARD: BombBoard = {
  side: 0,
  cellCount: 10,
  bombs: [false, false, true, false, false, false, true, false, false, false],
  startChar: 'り',
};
const SMALL = new Set(['りかん', 'かし', 'りんご', 'りす', 'りか', 'すいか', 'かかし', 'しまうま', 'きしゃ', 'やかん', 'やま', 'みーてぃんぐ', 'すとーぶ', 'すー', 'りすく', 'くじら', 'らっぱ', 'うんどう', 'うさぎ', 'ぎんこう']);

function place(s: ShiritoriState, w: string): ShiritoriState {
  const c = checkWord(s, w, SMALL);
  if (!c.ok) throw new Error(`${w}: ${c.reason}`);
  return placeWord(s, c);
}

describe('ばくだんしりとり：もじの あつかい', () => {
  it('カタカナは ひらがなに、小さい文字と「ー」も 1 マス', () => {
    expect(toHiragana('ミーティング')).toBe('みーてぃんぐ');
    expect('みーてぃんぐ'.length).toBe(6);
    const s = createShiritori({ ...BOARD, cellCount: 20, bombs: Array(20).fill(false), startChar: 'み' });
    const c = checkWord(s, 'ミーティングす', new Set(['みーてぃんぐす']));
    expect(c.ok && c.to).toBe(6);
  });

  it('小さい文字で終わる単語の次は 大きい文字から', () => {
    expect(nextCharAfter('きしゃ')).toBe('や');
    expect(nextCharAfter('ちょうちょ')).toBe('よ');
    expect(nextCharAfter('らっぱ')).toBe('ぱ');
    expect(nextCharAfter('ぶぶ')).toBe('ぶ'); // 濁点は区別する
  });

  it('つながる文字は 前の単語の最後のマスに重なる（うんどう＋うさぎ＝うんどうさぎ）', () => {
    let s = createShiritori({ side: 0, cellCount: 20, bombs: Array(20).fill(false), startChar: 'う' });
    expect(nextFrom(s)).toBe(0);
    s = place(s, 'うんどう'); // 0-3
    expect(s.filled).toBe(4);
    expect(nextFrom(s)).toBe(3);
    const c = checkWord(s, 'うさぎ', SMALL);
    expect(c).toMatchObject({ ok: true, from: 3, to: 5 });
    s = placeWord(s, c as WordCheck & { ok: true });
    expect(s.filled).toBe(6); // う・ん・ど・う・さ・ぎ
    expect(remainingCells(s)).toBe(14);
    expect(s.words.map((w) => [w.from, w.to])).toEqual([
      [0, 3],
      [3, 5],
    ]);
  });

  it('小さい文字で終わったときも 同じマスに重ねる（きしゃ＋やま は 4 マス）', () => {
    let s = createShiritori({ side: 0, cellCount: 20, bombs: Array(20).fill(false), startChar: 'き' });
    s = place(s, 'きしゃ'); // 0-2
    expect(s.nextChar).toBe('や');
    expect(checkWord(s, 'やま', SMALL)).toMatchObject({ ok: true, from: 2, to: 3 });
  });

  it('一本道は へびのように折り返す', () => {
    expect([0, 1, 2, 3, 4, 5].map((k) => pathToGrid(3, k))).toEqual([0, 1, 2, 5, 4, 3]);
    expect(pathToGrid(3, 8)).toBe(8);
  });
});

describe('ばくだんしりとり：おけるか どうか', () => {
  it('最後の文字が ばくだん → NG、途中で通るのは OK', () => {
    const s = createShiritori(BOARD);
    // 「りす」は 0〜1、OK。「りか」も同じ。3 文字だと 2 マス目（ばくだん）で止まる
    expect(checkWord(s, 'りかん', SMALL)).toMatchObject({ ok: false, reason: 'endsN' });
    const s1 = place(s, 'りす'); // 0-1
    expect(checkWord(s1, 'すいか', SMALL)).toMatchObject({ ok: true, from: 1, to: 3 }); // 1 に重ねて 2 を通過、3 で止まる
    expect(checkWord(s1, 'すー', SMALL)).toMatchObject({ ok: false, reason: 'endsLong' });
    const s2 = createShiritori({ ...BOARD, startChar: 'り' });
    expect(checkWord(s2, 'りすく', SMALL)).toMatchObject({ ok: false, reason: 'bomb', to: 2 });
  });

  it('ゴール越え → NG、ぴったり → クリア', () => {
    let s = createShiritori(BOARD);
    s = place(s, 'りす'); // 0-1
    s = place(s, 'すいか'); // 1-3
    expect(checkWord(s, 'かかしま', new Set(['かかしま']))).toMatchObject({ ok: false, reason: 'bomb', to: 6 }); // 6 は ばくだん
    expect(checkWord(s, 'かかし', SMALL)).toMatchObject({ ok: true, from: 3, to: 5 });
    expect(checkWord(s, 'かかしまうまうま', new Set(['かかしまうまうま']))).toMatchObject({ ok: false, reason: 'overGoal' });
    const end = checkWord(s, 'かかしまうまう', new Set(['かかしまうまう'])); // 3-9、6 を通過
    expect(end).toMatchObject({ ok: true, from: 3, to: 9, cleared: true });
    const done = placeWord(s, end as WordCheck & { ok: true });
    expect(done.cleared).toBe(true);
    expect(remainingCells(done)).toBe(0);
    expect(done.words.map((w) => w.word)).toEqual(['りす', 'すいか', 'かかしまうまう']);
  });

  it('「ん」「ー」で終わる・辞書にない・使用済み・1 文字・つながらない は それぞれの理由で NG', () => {
    let s = createShiritori({ ...BOARD, bombs: Array(10).fill(false) });
    expect(checkWord(s, 'りかん', SMALL)).toMatchObject({ reason: 'endsN' });
    expect(checkWord(s, 'りんご', SMALL)).toMatchObject({ ok: true });
    expect(checkWord(s, 'りー', new Set(['りー']))).toMatchObject({ reason: 'endsLong' });
    expect(checkWord(s, 'りもこ', SMALL)).toMatchObject({ reason: 'notInDict' });
    expect(checkWord(s, 'り', SMALL)).toMatchObject({ reason: 'tooShort' });
    expect(checkWord(s, 'すいか', SMALL)).toMatchObject({ reason: 'wrongStart' });
    expect(checkWord(s, 'リス', SMALL)).toMatchObject({ ok: true, word: 'りす' });
    expect(checkWord(s, '栗鼠', SMALL)).toMatchObject({ reason: 'notKana' });
    s = place(s, 'りす');
    s = place(s, 'すいか');
    s = place(s, 'かかし');
    const s2 = { ...s, nextChar: 'り' };
    expect(checkWord(s2, 'りす', SMALL)).toMatchObject({ reason: 'used' });
  });

  it('みんなで OK（allowUnknown）は 辞書だけ ゆるめる', () => {
    const s = createShiritori({ ...BOARD, bombs: Array(10).fill(false) });
    expect(checkWord(s, 'りもこ', SMALL, { allowUnknown: true }).ok).toBe(true);
    expect(checkWord(s, 'りもこん', SMALL, { allowUnknown: true })).toMatchObject({ reason: 'endsN' });
    const b = createShiritori(BOARD);
    expect(checkWord(b, 'りもこ', SMALL, { allowUnknown: true })).toMatchObject({ reason: 'bomb' });
  });

  it('NG の ことば', () => {
    expect(ngMessage('endsN', 'みかん', 'み')).toBe('「みかん」は「ん」で おわるよ');
    expect(ngMessage('bomb', 'すいか', 'す')).toContain('ばくだん');
  });
});

describe('ばくだんしりとり：盤面づくり', () => {
  it('ばくだんは 1・2 マス目、ゴールとその 1 つ前に置かず、3 つ続けない', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = [16, 25, 36][seed % 3]!;
      const count = [2, 4, 6][seed % 3]!;
      const b = placeBombs(createRng(seed), n, count);
      expect(b.filter(Boolean)).toHaveLength(count);
      expect(b[0] || b[1] || b[n - 1] || b[n - 2]).toBe(false);
      for (let i = 2; i < n; i++) expect(b[i] && b[i - 1] && b[i - 2]).toBe(false);
    }
  });

  it('はじめの文字は 単語の多い文字だけ（ぬ・る は入らない）', () => {
    const chars = startCharsFor(INDEX);
    expect(chars.length).toBeGreaterThan(30);
    expect(chars).toContain('り');
    expect(chars).not.toContain('ぬ');
    expect(chars).not.toContain('る');
  });

  it.each([
    [4, 2],
    [5, 4],
    [6, 6],
  ])('%i×%i：作った盤面は すべて解ける（シードを変えて 100 回、ばくだん %i）', (side, bombs) => {
    for (let seed = 1; seed <= 100; seed++) {
      const { board, solution } = createBombBoard(createRng(seed * 7 + side), side, bombs, INDEX);
      expect(board.bombs.filter(Boolean)).toHaveLength(bombs);
      // 解を実際に置いて ぴったりゴールになるか確かめる
      let s = createShiritori(board);
      for (const w of solution) {
        expect(isPlayable(w)).toBe(true);
        const c = checkWord(s, w, DICT);
        expect(c.ok, `${w} ${!c.ok ? c.reason : ''}`).toBe(true);
        s = placeWord(s, c as WordCheck & { ok: true });
      }
      expect(s.cleared).toBe(true);
    }
  });

  it('同じシードなら同じ盤面', () => {
    const a = createBombBoard(createRng(42), 5, 4, INDEX).board;
    const b = createBombBoard(createRng(42), 5, 4, INDEX).board;
    expect(a).toEqual(b);
  });

  it('解けない盤面は null（ゴールの文字数に合う単語がない）', () => {
    const tiny = buildWordIndex(['りす', 'すいか']);
    expect(findSolution({ cellCount: 5, bombs: Array(5).fill(false), startChar: 'り' }, tiny)).toBeNull();
    // りす（0-1）＋ すいか（1-3）で 4 マス
    expect(findSolution({ cellCount: 4, bombs: Array(4).fill(false), startChar: 'り' }, tiny)).toEqual(['りす', 'すいか']);
  });
});
