import { STORAGE_KEY } from './config';
import type { RecordMode, SaveData } from './types';

/** 初期値 */
export function defaultSave(): SaveData {
  return {
    version: 1,
    best: { numberTouch: null, lightMemory: null, shapeMemory: null },
    settings: { sound: true, vibration: true },
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const asRecord = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

const asBool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/**
 * 保存文字列を SaveData にする。壊れた JSON・形式違い・空のときは初期値を返す（例外を投げない）。
 * version 1 の中で一部の項目だけおかしい場合は、その項目だけ初期値にして残りは活かす。
 * 将来 SaveData.version を上げるときは、ここに旧形式からの移行処理を書く。
 */
export function parseSave(raw: string | null | undefined): SaveData {
  const base = defaultSave();
  if (!raw) return base;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!isObject(data) || data.version !== 1) return base;
  const best = isObject(data.best) ? data.best : {};
  const settings = isObject(data.settings) ? data.settings : {};
  return {
    version: 1,
    best: {
      numberTouch: asRecord(best.numberTouch),
      lightMemory: asRecord(best.lightMemory),
      shapeMemory: asRecord(best.shapeMemory),
    },
    settings: {
      sound: asBool(settings.sound, base.settings.sound),
      vibration: asBool(settings.vibration, base.settings.vibration),
    },
  };
}

/** localStorage から読む。使えない環境（プライベートモード等）でも初期値で動く */
export function loadSave(): SaveData {
  try {
    return parseSave(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return defaultSave();
  }
}

/** localStorage へ書く。失敗してもゲームは続ける */
export function writeSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* 容量不足・無効化などは無視する */
  }
}

/** 記録が良いほうか（タイムは小さいほど、レベルは大きいほど良い） */
export function isBetter(mode: RecordMode, value: number, best: number | null): boolean {
  if (best === null) return true;
  return mode === 'numberTouch' ? value < best : value > best;
}

/**
 * 今回の記録でベストを更新する。レベル 0（1 問目で失敗）は記録しない。
 */
export function applyRecord(
  data: SaveData,
  mode: RecordMode,
  value: number,
): { data: SaveData; isNew: boolean } {
  const valid = Number.isFinite(value) && (mode === 'numberTouch' ? value > 0 : value >= 1);
  if (!valid || !isBetter(mode, value, data.best[mode])) return { data, isNew: false };
  return { data: { ...data, best: { ...data.best, [mode]: value } }, isNew: true };
}

/** 記録だけを消す（設定は残す） */
export function resetRecords(data: SaveData): SaveData {
  return { ...data, best: defaultSave().best };
}
