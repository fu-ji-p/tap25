/**
 * 途中の ゲーム（ResumeRecord.data）を 読むときの 小さな確認道具。
 * 保存したものは 自分で書いたものだが、版が変わったときなどに 形が合わなければ 使わない（最初から遊ぶ）。
 */

export type Obj = Record<string, unknown>;

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 0 以上の 整数 */
export const isCount = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 0;

/** 長さ len（省略なら いくつでも）の 数の配列 */
export const isNumArray = (v: unknown, len?: number): v is number[] =>
  Array.isArray(v) && (len === undefined || v.length === len) && v.every(isNum);

export const isBoolArray = (v: unknown, len?: number): v is boolean[] =>
  Array.isArray(v) && (len === undefined || v.length === len) && v.every((x) => typeof x === 'boolean');

/** 経過時間（ミリ秒）。0 以上で、1 日より短い */
export const isElapsed = (v: unknown): v is number => isNum(v) && v >= 0 && v < 24 * 60 * 60 * 1000;
