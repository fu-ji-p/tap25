import { describe, expect, it } from 'vitest';
import { applyRecord, defaultSave, isBetter, parseSave, resetRecords } from '../src/storage';

describe('parseSave', () => {
  it('空のときは初期値', () => {
    expect(parseSave(null)).toEqual(defaultSave());
    expect(parseSave('')).toEqual(defaultSave());
    expect(parseSave(undefined)).toEqual(defaultSave());
  });

  it('壊れた JSON は初期値', () => {
    expect(parseSave('{not json')).toEqual(defaultSave());
    expect(parseSave('null')).toEqual(defaultSave());
    expect(parseSave('[1,2,3]')).toEqual(defaultSave());
    expect(parseSave('"text"')).toEqual(defaultSave());
  });

  it('旧形式・形式違い（version が 1 でない）は初期値', () => {
    expect(parseSave(JSON.stringify({ best: 12345 }))).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: 0, best: { numberTouch: 1 } }))).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: '1' }))).toEqual(defaultSave());
  });

  it('正しいデータはそのまま読める', () => {
    const data = {
      version: 1,
      best: { numberTouch: 15230, lightMemory: 7, shapeMemory: 4 },
      settings: { sound: false, vibration: true },
    };
    expect(parseSave(JSON.stringify(data))).toEqual(data);
  });

  it('一部の項目がおかしいときは、その項目だけ初期値にする', () => {
    const raw = JSON.stringify({
      version: 1,
      best: { numberTouch: 'fast', lightMemory: 5, shapeMemory: -3 },
      settings: { sound: 'yes' },
    });
    expect(parseSave(raw)).toEqual({
      version: 1,
      best: { numberTouch: null, lightMemory: 5, shapeMemory: null },
      settings: { sound: true, vibration: true },
    });
  });

  it('初期値は毎回新しいオブジェクト', () => {
    const a = parseSave(null);
    a.best.numberTouch = 1;
    expect(parseSave(null).best.numberTouch).toBeNull();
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

  it('applyRecord で新記録だけ更新される', () => {
    const d0 = defaultSave();
    const r1 = applyRecord(d0, 'numberTouch', 20000);
    expect(r1.isNew).toBe(true);
    expect(r1.data.best.numberTouch).toBe(20000);
    const r2 = applyRecord(r1.data, 'numberTouch', 25000);
    expect(r2.isNew).toBe(false);
    expect(r2.data.best.numberTouch).toBe(20000);
    expect(d0.best.numberTouch).toBeNull();
  });

  it('レベル 0 は記録しない', () => {
    expect(applyRecord(defaultSave(), 'lightMemory', 0).isNew).toBe(false);
  });

  it('resetRecords は記録だけ消し、設定は残す', () => {
    const d = { ...defaultSave(), settings: { sound: false, vibration: false } };
    const withBest = applyRecord(d, 'shapeMemory', 3).data;
    const reset = resetRecords(withBest);
    expect(reset.best).toEqual(defaultSave().best);
    expect(reset.settings).toEqual({ sound: false, vibration: false });
  });
});
