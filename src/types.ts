import type { Difficulty } from './config';

export type { Difficulty } from './config';

/** ゲームモード */
export type ModeId = 'numberTouch' | 'lightMemory' | 'shapeMemory' | 'concentration' | 'slidePuzzle' | 'stroop' | 'mathTouch' | 'lightsOff' | 'reverseMemory' | 'oddKanji' | 'whack' | 'versus';

/** 記録を保存するモード */
export type RecordMode = 'numberTouch' | 'lightMemory' | 'shapeMemory' | 'concentration' | 'slidePuzzle' | 'stroop' | 'mathTouch' | 'lightsOff' | 'reverseMemory' | 'oddKanji' | 'whack';

/** 1 つの難易度のベスト記録 */
export type BestRecords = {
  numberTouch: number | null; // ミリ秒
  lightMemory: number | null; // レベル
  shapeMemory: number | null; // レベル
  concentration: number | null; // てかず（2.1.0 で追加）
  slidePuzzle: number | null; // ミリ秒（2.2.0 で追加）
  stroop: number | null; // ミリ秒（2.3.0 で追加）
  mathTouch: number | null; // ミリ秒（2.4.0 で追加）
  lightsOff: number | null; // ミリ秒（2.5.0 で追加）
  reverseMemory: number | null; // レベル（2.6.0 で追加）
  oddKanji: number | null; // ミリ秒（2.7.0 で追加）
  whack: number | null; // とくてん（2.8.0 で追加）
};

/** localStorage に保存するデータ（キー tap25:v1、形式 version 2） */
export type SaveData = {
  version: 2;
  best: Record<Difficulty, BestRecords>;
  settings: { sound: boolean; vibration: boolean; difficulty: Difficulty };
};

/** 旧形式（バージョン 1.x）。読み込み時に version 2 へ移行する */
export type SaveDataV1 = {
  version: 1;
  best: Omit<BestRecords, 'concentration' | 'slidePuzzle' | 'stroop' | 'mathTouch' | 'lightsOff' | 'reverseMemory' | 'oddKanji' | 'whack'>;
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
  | 'extra' // 答え合わせ：よけいに押した
  | 'open' // しんけいすいじゃく：表
  | 'paired' // しんけいすいじゃく：そろった
  | 'blank' // 使わないマス（5×5 のしんけいすいじゃくの まん中）
  | 'tile' // スライドパズル：絵のタイル
  | 'hole' // スライドパズル：空きマス
  | 'paint' // いろよみ：色のマス（色は --paint）
  | 'kanji' // まちがいさがし：漢字のマス（明朝体）
  | 'nogo'; // もぐらたたき：あかい もぐら（押してはダメ）

/** 1 回のプレイ結果 */
export type GameResult =
  | { mode: 'numberTouch'; difficulty: Difficulty; timeMs: number; misses: number }
  | { mode: 'lightMemory'; difficulty: Difficulty; level: number }
  | { mode: 'shapeMemory'; difficulty: Difficulty; level: number }
  | { mode: 'concentration'; difficulty: Difficulty; turns: number; timeMs: number }
  | { mode: 'slidePuzzle'; difficulty: Difficulty; timeMs: number; moves: number }
  | { mode: 'stroop'; difficulty: Difficulty; timeMs: number; misses: number }
  | { mode: 'mathTouch'; difficulty: Difficulty; timeMs: number; misses: number }
  | { mode: 'lightsOff'; difficulty: Difficulty; timeMs: number; moves: number; hints: number }
  | { mode: 'reverseMemory'; difficulty: Difficulty; level: number }
  | { mode: 'oddKanji'; difficulty: Difficulty; timeMs: number; misses: number }
  | {
      mode: 'whack';
      difficulty: Difficulty;
      score: number;
      hits: number;
      goTotal: number;
      nogoTaps: number;
      avgMs: number | null;
    };
