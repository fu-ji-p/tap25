import { describe, expect, it } from 'vitest';
import {
  applyRecord,
  defaultSave,
  isBetter,
  parseSave,
  resetRecords,
  setDifficulty,
} from '../src/storage';

const empty = { numberTouch: null, lightMemory: null, shapeMemory: null };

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
        easy: { numberTouch: 8000, lightMemory: 4, shapeMemory: null },
        normal: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
        hard: { numberTouch: null, lightMemory: null, shapeMemory: 2 },
      },
      settings: { sound: false, vibration: true, difficulty: 'hard' },
    };
    expect(parseSave(JSON.stringify(data))).toEqual(data);
  });

  it('version 2 で一部の項目がおかしいときは、その項目だけ初期値にする', () => {
    const raw = JSON.stringify({
      version: 2,
      best: { easy: 'x', normal: { numberTouch: 'fast', lightMemory: 5, shapeMemory: -3 } },
      settings: { sound: 'yes', difficulty: 'impossible' },
    });
    expect(parseSave(raw)).toEqual({
      version: 2,
      best: { easy: empty, normal: { numberTouch: null, lightMemory: 5, shapeMemory: null }, hard: empty },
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
        normal: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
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
    expect(r.best.normal).toEqual({ numberTouch: null, lightMemory: 9, shapeMemory: null });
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
