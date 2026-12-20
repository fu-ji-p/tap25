import { describe, expect, it } from 'vitest';
import {
  applyRecord,
  defaultSave,
  isBetter,
  parseResume,
  parseSave,
  resetRecords,
  setDifficulty,
} from '../src/storage';

const empty = { numberTouch: null, lightMemory: null, shapeMemory: null, concentration: null, slidePuzzle: null, stroop: null, mathTouch: null, lightsOff: null, reverseMemory: null, oddKanji: null, whack: null, bombShiritori: null, spotChange: null, oneStroke: null, sudoku: null };

describe('parseSave', () => {
  it('空のときは初期値（難易度は ふつう）', () => {
    expect(parseSave(null)).toEqual(defaultSave());
    expect(parseSave('')).toEqual(defaultSave());
    expect(parseSave(undefined)).toEqual(defaultSave());
    expect(defaultSave().settings.difficulty).toBe('normal');
  });

  it('壊れた JSON は初期値', () => {
    expect(parseSave('{not json')).toEqual(defaultSave());
    expect(parseSave('null')).toEqual(defaultSave());
    expect(parseSave('[1,2,3]')).toEqual(defaultSave());
    expect(parseSave('"text"')).toEqual(defaultSave());
  });

  it('知らない形式（version が 1・2 以外）は初期値', () => {
    expect(parseSave(JSON.stringify({ best: 12345 }))).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: 0, best: { numberTouch: 1 } }))).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: '1' }))).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: 3 }))).toEqual(defaultSave());
  });

  it('正しい version 2 のデータはそのまま読める', () => {
    const data = {
      version: 2,
      best: {
        easy: { numberTouch: 8000, lightMemory: 4, shapeMemory: null, concentration: 11, slidePuzzle: 95000, stroop: 21000, mathTouch: 40000, lightsOff: 61000, reverseMemory: 5, oddKanji: 25000, whack: 20, bombShiritori: 150000, spotChange: 6, oneStroke: 42000, sudoku: 95000 },
        normal: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4, concentration: null, slidePuzzle: null, stroop: null, mathTouch: null, lightsOff: null, reverseMemory: null, oddKanji: null, whack: null, bombShiritori: null, spotChange: null, oneStroke: null, sudoku: null },
        hard: { numberTouch: null, lightMemory: null, shapeMemory: 2, concentration: 30, slidePuzzle: 1500000, stroop: 33000, mathTouch: null, lightsOff: null, reverseMemory: 9, oddKanji: null, whack: null, bombShiritori: null, spotChange: null, oneStroke: null, sudoku: null },
      },
      settings: { sound: false, vibration: true, difficulty: 'hard' },
    };
    expect(parseSave(JSON.stringify(data))).toEqual(data);
  });

  it('2.0 で保存したデータ（しんけいすいじゃく・スライドパズル なし）は、記録をそのまま残して読める', () => {
    const v20 = {
      version: 2,
      best: {
        easy: { numberTouch: 8000, lightMemory: 4, shapeMemory: null },
        normal: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
        hard: { numberTouch: null, lightMemory: null, shapeMemory: 2 },
      },
      settings: { sound: false, vibration: true, difficulty: 'hard' },
    };
    expect(parseSave(JSON.stringify(v20))).toEqual({
      ...v20,
      best: {
        easy: { ...empty, ...v20.best.easy },
        normal: { ...empty, ...v20.best.normal },
        hard: { ...empty, ...v20.best.hard },
      },
    });
  });

  it('version 2 で一部の項目がおかしいときは、その項目だけ初期値にする', () => {
    const raw = JSON.stringify({
      version: 2,
      best: { easy: 'x', normal: { numberTouch: 'fast', lightMemory: 5, shapeMemory: -3, concentration: 'x' } },
      settings: { sound: 'yes', difficulty: 'impossible' },
    });
    expect(parseSave(raw)).toEqual({
      version: 2,
      best: { easy: empty, normal: { ...empty, lightMemory: 5 }, hard: empty },
      settings: { sound: true, vibration: true, difficulty: 'normal' },
    });
  });

  it('初期値は毎回新しいオブジェクト', () => {
    const a = parseSave(null);
    a.best.normal.numberTouch = 1;
    expect(parseSave(null).best.normal.numberTouch).toBeNull();
  });
});

describe('旧形式（version 1）からの移行', () => {
  it('記録はすべて「ふつう」に残り、設定も引き継がれる', () => {
    const v1 = {
      version: 1,
      best: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
      settings: { sound: false, vibration: false },
    };
    expect(parseSave(JSON.stringify(v1))).toEqual({
      version: 2,
      best: {
        easy: empty,
        normal: { ...empty, numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
        hard: empty,
      },
      settings: { sound: false, vibration: false, difficulty: 'normal' },
    });
  });

  it('記録のない version 1 も移行できる', () => {
    const v1 = { version: 1, best: empty, settings: { sound: true, vibration: true } };
    expect(parseSave(JSON.stringify(v1))).toEqual(defaultSave());
  });

  it('version 1 の一部が壊れていても、使える記録は ふつう に残す', () => {
    const v1 = { version: 1, best: { numberTouch: 'x', lightMemory: 9 }, settings: null };
    const r = parseSave(JSON.stringify(v1));
    expect(r.best.normal).toEqual({ ...empty, lightMemory: 9 });
    expect(r.settings).toEqual(defaultSave().settings);
  });

  it('移行後に保存し直したデータを読んでも同じ', () => {
    const v1 = { version: 1, best: { numberTouch: 12000, lightMemory: 3, shapeMemory: 2 }, settings: {} };
    const migrated = parseSave(JSON.stringify(v1));
    expect(parseSave(JSON.stringify(migrated))).toEqual(migrated);
  });
});

describe('records', () => {
  it('タイムは小さいほど、レベルは大きいほど良い', () => {
    expect(isBetter('numberTouch', 10000, 12000)).toBe(true);
    expect(isBetter('numberTouch', 13000, 12000)).toBe(false);
    expect(isBetter('lightMemory', 6, 5)).toBe(true);
    expect(isBetter('shapeMemory', 5, 5)).toBe(false);
    expect(isBetter('lightMemory', 1, null)).toBe(true);
  });

  it('しんけいすいじゃくは てかずが少ないほど良い', () => {
    expect(isBetter('concentration', 10, 12)).toBe(true);
    expect(isBetter('concentration', 12, 12)).toBe(false);
    expect(isBetter('concentration', 14, 12)).toBe(false);
    const r = applyRecord(defaultSave(), 'easy', 'concentration', 13);
    expect(r.isNew).toBe(true);
    expect(r.data.best.easy.concentration).toBe(13);
    expect(r.data.best.normal.concentration).toBeNull();
    expect(applyRecord(r.data, 'easy', 'concentration', 15).isNew).toBe(false);
    expect(applyRecord(r.data, 'easy', 'concentration', 9).data.best.easy.concentration).toBe(9);
    expect(applyRecord(defaultSave(), 'easy', 'concentration', 0).isNew).toBe(false);
  });

  it('スライドパズルは タイムが短いほど良い。2.1 のデータに足しても ほかの記録は消えない', () => {
    const v21 = parseSave(
      JSON.stringify({
        version: 2,
        best: { normal: { numberTouch: 15230, concentration: 14 } },
        settings: { sound: true, vibration: true, difficulty: 'normal' },
      }),
    );
    expect(v21.best.normal).toEqual({ ...empty, numberTouch: 15230, concentration: 14 });
    const r = applyRecord(v21, 'normal', 'slidePuzzle', 300000);
    expect(r.isNew).toBe(true);
    expect(r.data.best.normal).toEqual({ ...empty, numberTouch: 15230, concentration: 14, slidePuzzle: 300000 });
    expect(applyRecord(r.data, 'normal', 'slidePuzzle', 310000).isNew).toBe(false);
    expect(applyRecord(r.data, 'normal', 'slidePuzzle', 250000).isNew).toBe(true);
    expect(applyRecord(defaultSave(), 'normal', 'slidePuzzle', 0).isNew).toBe(false);
  });

  it('いろよみは タイムが短いほど良い。ほかの記録は消えない', () => {
    let d = applyRecord(defaultSave(), 'hard', 'numberTouch', 30000).data;
    const r = applyRecord(d, 'hard', 'stroop', 25000);
    expect(r.isNew).toBe(true);
    d = r.data;
    expect(d.best.hard).toEqual({ ...empty, numberTouch: 30000, stroop: 25000 });
    expect(applyRecord(d, 'hard', 'stroop', 26000).isNew).toBe(false);
    expect(applyRecord(d, 'hard', 'stroop', 24000).isNew).toBe(true);
    expect(applyRecord(defaultSave(), 'hard', 'stroop', 0).isNew).toBe(false);
  });

  it('けいさんタッチは タイムが短いほど良い。2.3 のデータ（mathTouch なし）も そのまま読める', () => {
    const v23 = parseSave(
      JSON.stringify({ version: 2, best: { easy: { stroop: 20000 } }, settings: { sound: true, vibration: true, difficulty: 'easy' } }),
    );
    expect(v23.best.easy).toEqual({ ...empty, stroop: 20000 });
    const r = applyRecord(v23, 'easy', 'mathTouch', 30000);
    expect(r.isNew).toBe(true);
    expect(r.data.best.easy).toEqual({ ...empty, stroop: 20000, mathTouch: 30000 });
    expect(applyRecord(r.data, 'easy', 'mathTouch', 31000).isNew).toBe(false);
    expect(applyRecord(r.data, 'easy', 'mathTouch', 29000).isNew).toBe(true);
  });

  it('ひかりけしは タイムが短いほど良い。ほかの記録は消えない', () => {
    let d = applyRecord(defaultSave(), 'normal', 'mathTouch', 30000).data;
    const r = applyRecord(d, 'normal', 'lightsOff', 90000);
    expect(r.isNew).toBe(true);
    d = r.data;
    expect(d.best.normal).toEqual({ ...empty, mathTouch: 30000, lightsOff: 90000 });
    expect(applyRecord(d, 'normal', 'lightsOff', 95000).isNew).toBe(false);
    expect(applyRecord(d, 'normal', 'lightsOff', 80000).isNew).toBe(true);
  });

  it('ぎゃくじゅん きおくは レベルが大きいほど良い。レベル 0 は記録しない', () => {
    expect(isBetter('reverseMemory', 5, 4)).toBe(true);
    expect(isBetter('reverseMemory', 4, 5)).toBe(false);
    const r = applyRecord(defaultSave(), 'easy', 'reverseMemory', 4);
    expect(r.isNew).toBe(true);
    expect(r.data.best.easy).toEqual({ ...empty, reverseMemory: 4 });
    expect(applyRecord(r.data, 'easy', 'reverseMemory', 3).isNew).toBe(false);
    expect(applyRecord(r.data, 'easy', 'reverseMemory', 6).isNew).toBe(true);
    expect(applyRecord(defaultSave(), 'easy', 'reverseMemory', 0).isNew).toBe(false);
    // ひかりきおくの記録とは別
    expect(r.data.best.easy.lightMemory).toBeNull();
  });

  it('まちがいさがしは タイムが短いほど良い。ほかの記録は消えない', () => {
    let d = applyRecord(defaultSave(), 'hard', 'reverseMemory', 6).data;
    const r = applyRecord(d, 'hard', 'oddKanji', 30000);
    expect(r.isNew).toBe(true);
    d = r.data;
    expect(d.best.hard).toEqual({ ...empty, reverseMemory: 6, oddKanji: 30000 });
    expect(applyRecord(d, 'hard', 'oddKanji', 31000).isNew).toBe(false);
    expect(applyRecord(d, 'hard', 'oddKanji', 29000).isNew).toBe(true);
  });

  it('もぐらたたきは とくてんが大きいほど良い。0 てん以下は記録しない', () => {
    expect(isBetter('whack', 20, 18)).toBe(true);
    expect(isBetter('whack', 18, 20)).toBe(false);
    const r = applyRecord(defaultSave(), 'normal', 'whack', 18);
    expect(r.isNew).toBe(true);
    expect(r.data.best.normal).toEqual({ ...empty, whack: 18 });
    expect(applyRecord(r.data, 'normal', 'whack', 18).isNew).toBe(false);
    expect(applyRecord(r.data, 'normal', 'whack', 22).isNew).toBe(true);
    expect(applyRecord(defaultSave(), 'normal', 'whack', 0).isNew).toBe(false);
    expect(applyRecord(defaultSave(), 'normal', 'whack', -2).isNew).toBe(false);
  });

  it('ばくだんしりとりは タイムが短いほど良い。ほかの記録は消えない', () => {
    let d = applyRecord(defaultSave(), 'easy', 'whack', 12).data;
    const r = applyRecord(d, 'easy', 'bombShiritori', 95000);
    expect(r.isNew).toBe(true);
    d = r.data;
    expect(d.best.easy).toEqual({ ...empty, whack: 12, bombShiritori: 95000 });
    expect(applyRecord(d, 'easy', 'bombShiritori', 99000).isNew).toBe(false);
    expect(applyRecord(d, 'easy', 'bombShiritori', 80000).isNew).toBe(true);
  });

  it('applyRecord はその難易度だけ更新する', () => {
    const d0 = defaultSave();
    const r1 = applyRecord(d0, 'easy', 'numberTouch', 20000);
    expect(r1.isNew).toBe(true);
    expect(r1.data.best.easy.numberTouch).toBe(20000);
    expect(r1.data.best.normal.numberTouch).toBeNull();
    expect(r1.data.best.hard.numberTouch).toBeNull();
    const r2 = applyRecord(r1.data, 'easy', 'numberTouch', 25000);
    expect(r2.isNew).toBe(false);
    expect(r2.data.best.easy.numberTouch).toBe(20000);
    const r3 = applyRecord(r1.data, 'hard', 'numberTouch', 25000);
    expect(r3.isNew).toBe(true);
    expect(d0.best.easy.numberTouch).toBeNull();
  });

  it('レベル 0 は記録しない', () => {
    expect(applyRecord(defaultSave(), 'normal', 'lightMemory', 0).isNew).toBe(false);
  });

  it('resetRecords は全難易度の記録だけ消し、設定は残す', () => {
    let d = setDifficulty({ ...defaultSave(), settings: { sound: false, vibration: false, difficulty: 'normal' } }, 'hard');
    d = applyRecord(d, 'hard', 'shapeMemory', 3).data;
    d = applyRecord(d, 'easy', 'lightMemory', 5).data;
    const reset = resetRecords(d);
    expect(reset.best).toEqual(defaultSave().best);
    expect(reset.settings).toEqual({ sound: false, vibration: false, difficulty: 'hard' });
  });
});

describe('とちゅうの ゲーム（parseResume）', () => {
  const now = 1_800_000_000_000;
  const rec = { mode: 'numberTouch', difficulty: 'normal', savedAt: now - 1000, data: { state: {}, elapsedMs: 0 } };

  it('正しい形なら 読める', () => {
    expect(parseResume(JSON.stringify(rec), now)).toEqual(rec);
  });

  it('24 時間より前のもの・形が おかしいもの・対戦は 読まない', () => {
    expect(parseResume(JSON.stringify({ ...rec, savedAt: now - 25 * 60 * 60 * 1000 }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...rec, mode: 'versus' }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...rec, mode: 'nope' }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...rec, difficulty: 'super' }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...rec, data: 3 }), now)).toBeNull();
    expect(parseResume('{', now)).toBeNull();
    expect(parseResume(null, now)).toBeNull();
  });
});
