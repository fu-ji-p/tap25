import { describe, expect, it } from 'vitest';
import { checkWord, createShiritori } from '../src/core/bombShiritori';
import { candidatesFrom, cleanTranscript, parseSurfaceTsv, readingsOf } from '../src/core/speechToKana';

const SURFACE = parseSurfaceTsv('林檎\tりんご\n今日\tきょう,こんにち\n橋\tはし,ばし\n箸\tはし,ばし\n端\tはし,はじ\ncd\tしーでぃー\n');

describe('speechToKana', () => {
  it('「リンゴ」「りんご」「林檎」「林檎。」は すべて「りんご」', () => {
    for (const t of ['リンゴ', 'りんご', '林檎', '林檎。', ' 林檎です。']) expect(readingsOf(t, SURFACE)).toEqual(['りんご']);
  });

  it('読みが複数ある表記は すべての読みを返す', () => {
    expect(readingsOf('今日', SURFACE)).toEqual(['きょう', 'こんにち']);
  });

  it('対応表にない漢字だけの結果は 読めない（空）', () => {
    expect(readingsOf('鬱金香', SURFACE)).toEqual([]);
    expect(readingsOf('。', SURFACE)).toEqual([]);
  });

  it('英字は小文字にして引く。全角も半角にそろえる', () => {
    expect(readingsOf('CD', SURFACE)).toEqual(['しーでぃー']);
    expect(readingsOf('ＣＤ', SURFACE)).toEqual(['しーでぃー']);
    expect(cleanTranscript('ﾘﾝｺﾞ')).toBe('リンゴ');
  });

  it('候補が複数あるとき、ルール上置ける単語が先に並ぶ（重複は除く）', () => {
    const board = { side: 3, cellCount: 9, bombs: Array<boolean>(9).fill(false), startChar: 'は' };
    const s = createShiritori(board);
    const dict = new Set(['はし', 'はじ', 'ばし', 'こんにち']);
    const list = candidatesFrom(['橋', '端', '箸'], SURFACE, (w) => checkWord(s, w, dict));
    expect(list.map((c) => c.word)).toEqual(['はし', 'はじ', 'ばし']);
    expect(list.map((c) => c.check.ok)).toEqual([true, true, false]);
    expect(list[2]!.check).toMatchObject({ reason: 'wrongStart' });
  });

  it('置けない候補だけのときは 理由つきで返す。読めなければ空', () => {
    const s = createShiritori({ side: 3, cellCount: 9, bombs: Array<boolean>(9).fill(false), startChar: 'み' });
    const list = candidatesFrom(['みかん'], SURFACE, (w) => checkWord(s, w, new Set(['みかん'])));
    expect(list).toHaveLength(1);
    expect(list[0]!.check).toMatchObject({ ok: false, reason: 'endsN' });
    expect(candidatesFrom(['鬱金香'], SURFACE, (w) => checkWord(s, w, new Set()))).toEqual([]);
  });
});

describe('speechToKana：結果の中から 単語を拾い出す', () => {
  const board = (startChar: string, bombs: number[] = []) => {
    const b = Array<boolean>(9).fill(false);
    for (const i of bombs) b[i] = true;
    return { side: 3, cellCount: 9, bombs: b, startChar };
  };
  const DICT = new Set(['うさぎ', 'うさ', 'うま', 'りんご', 'さぎ', 'えっと']);
  const run = (alts: string[], startChar: string, bombs: number[] = []) => {
    const s = createShiritori(board(startChar, bombs));
    return candidatesFrom(alts, SURFACE, (w) => checkWord(s, w, DICT), (w) => DICT.has(w));
  };

  it('「えっとうさぎ」から「うさぎ」を拾う（うしろの部分だけ）', () => {
    const list = run(['えっとうさぎ'], 'う');
    expect(list[0]).toMatchObject({ word: 'うさぎ', check: { ok: true } });
    // 「うさ」は とちゅうで 切った 部分なので 拾わない
    expect(list.filter((c) => c.check.ok).map((c) => c.word)).toEqual(['うさぎ']);
  });

  it('漢字まじりの結果からも拾う（「えっと林檎です」→「りんご」）', () => {
    const list = run(['えっと林檎です'], 'り');
    expect(list[0]).toMatchObject({ word: 'りんご', check: { ok: true } });
  });

  it('つながらない文字で始まる単語は 拾わない', () => {
    const list = run(['えっとうさぎ'], 'う');
    expect(list.map((c) => c.word)).not.toContain('さぎ');
    expect(list.map((c) => c.word)).not.toContain('えっと');
  });

  it('結果まるごとで置けるなら 拾い出しはしない', () => {
    const list = run(['うさぎ'], 'う');
    expect(list.map((c) => c.word)).toEqual(['うさぎ']);
  });

  it('「マントヒヒ」が 辞書になくても「マント」には しない（辞書にない、と伝える）', () => {
    const s = createShiritori(board('ま'));
    const dict = new Set(['まんと', 'ひひ']);
    const list = candidatesFrom(['マントヒヒ'], SURFACE, (w) => checkWord(s, w, dict), (w) => dict.has(w));
    expect(list.map((c) => c.word)).toEqual(['まんとひひ']);
    expect(list[0]!.check).toMatchObject({ ok: false, reason: 'notInDict' });
    // 前に「えっと」が ついても、とちゅうで 切った「まんと」は 拾わない
    const withFiller = candidatesFrom(['えっとマントヒヒ'], SURFACE, (w) => checkWord(s, w, dict), (w) => dict.has(w));
    expect(withFiller.map((c) => c.word)).not.toContain('まんと');
  });

  it('拾った単語が ばくだんに止まるなら、その理由を出す', () => {
    // うさぎ は 0〜2（2 が ばくだん）
    const list = run(['えっとうさぎだよ'], 'う', [2]);
    expect(list[0]).toMatchObject({ word: 'うさぎ', check: { ok: false, reason: 'bomb' } });
  });

  it('辞書を渡さなければ（文字入力）拾い出しはしない', () => {
    const s = createShiritori(board('う'));
    const list = candidatesFrom(['えっとうさぎ'], SURFACE, (w) => checkWord(s, w, DICT));
    expect(list.map((c) => c.word)).toEqual(['えっとうさぎ']);
  });
});
