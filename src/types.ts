/** ゲームモード */
export type ModeId = 'numberTouch' | 'lightMemory' | 'shapeMemory' | 'versus';

/** 記録を保存するモード */
export type RecordMode = 'numberTouch' | 'lightMemory' | 'shapeMemory';

/** localStorage に保存するデータ（キー tap25:v1） */
export type SaveData = {
  version: 1;
  best: {
    numberTouch: number | null; // ミリ秒
    lightMemory: number | null; // レベル
    shapeMemory: number | null; // レベル
  };
  settings: { sound: boolean; vibration: boolean };
};

/** 盤面の 1 マスの表示状態 */
export type CellState =
  | 'idle' // ふつう
  | 'done' // 押下済み（モード A）
  | 'lit' // 点灯（黄）
  | 'correct' // 正解（緑）
  | 'wrong' // 不正解（赤）
  | 'missed' // 答え合わせ：押し忘れ
  | 'extra'; // 答え合わせ：よけいに押した

/** 1 回のプレイ結果 */
export type GameResult =
  | { mode: 'numberTouch'; timeMs: number; misses: number }
  | { mode: 'lightMemory'; level: number }
  | { mode: 'shapeMemory'; level: number };
