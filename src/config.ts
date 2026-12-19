/** アプリ名（ここ 1 か所で管理する） */
export const APP_NAME = 'タップ25';

/** 盤面の一辺のマス数（5×5 固定。切り替え UI は作らない） */
export const BOARD_SIZE = 5;
export const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;

/** localStorage のキー */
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

/** モード C：表示時間と点灯数（レベル n で n + 2 個、上限 15 個） */
export const SHAPE_MEMORY_SHOW_MS = 1500;
export const SHAPE_MEMORY_OFFSET = 2;
export const SHAPE_MEMORY_MAX_LIT = 15;
