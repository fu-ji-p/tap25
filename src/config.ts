/** アプリ名（ここ 1 か所で管理する） */
export const APP_NAME = 'タップ25';

/** 難易度ごとの盤面（一辺のマス数）と、かたちきおくの点灯数の上限（盤面の約 6 割） */
export const DIFFICULTIES = {
  easy: { label: 'かんたん', size: 4, shapeMaxLit: 10 },
  normal: { label: 'ふつう', size: 5, shapeMaxLit: 15 },
  hard: { label: 'むずかしい', size: 6, shapeMaxLit: 22 },
} as const;

export type Difficulty = keyof typeof DIFFICULTIES;

/** 選べる順番 */
export const DIFFICULTY_ORDER: readonly Difficulty[] = ['easy', 'normal', 'hard'];

/** 初めて起動したときの難易度 */
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

/** 盤面のマス数 */
export function cellCountOf(d: Difficulty): number {
  const { size } = DIFFICULTIES[d];
  return size * size;
}

/** localStorage のキー（保存形式を変えてもキーは据え置き。形式は SaveData.version で区別する） */
export const STORAGE_KEY = 'tap25:v1';

/** カウントダウン 3・2・1 の 1 段の長さ */
export const COUNTDOWN_STEP_MS = 800;

/** モード A：ミス 1 回のペナルティ */
export const NUMBER_TOUCH_PENALTY_MS = 1000;

/** モード B：点灯時間と間隔（レベル 10 以降は速くなる） */
export const LIGHT_MEMORY_TIMING = {
  normal: { onMs: 500, gapMs: 250 },
  fast: { onMs: 350, gapMs: 150 },
  fastFromLevel: 10,
} as const;

/** モード C：表示時間と点灯数（レベル n で n + 2 個。上限は難易度ごと） */
export const SHAPE_MEMORY_SHOW_MS = 1500;
export const SHAPE_MEMORY_OFFSET = 2;

/** しんけいすいじゃく：そろわなかった 2 枚を表にしておく時間（次のタップで すぐ裏返る） */
export const CONCENTRATION_MISMATCH_MS = 1000;
