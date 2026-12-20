/** アプリ名（ここ 1 か所で管理する） */
export const APP_NAME = 'タップ25';

/**
 * 難易度ごとの盤面（一辺のマス数）、かたちきおくの点灯数の上限（盤面の約 6 割）、
 * いろよみで使う色の数（STROOP_COLORS の先頭から）、けいさんタッチで出す計算の種類、
 * ひかりけしの問題を作るときに押すマスの数、もぐらたたきで 1 ぴきが出ている時間（ミリ秒、はじめ）、
 * ばくだんしりとりの ばくだんの数と制限時間（ミリ秒）
 * いっぴつがきの かべの数（strokeWalls）
 * ミニすうどくの はじめから 入っている 数字の数（sudokuGivens。答えが 1 つに 決まらないときは もっと 多くなる）
 * どこがかわった？の さいしょの もようの数（spotStart。上限は shapeMaxLit と おなじ）と もようの種類（spotKinds）
 */
export const DIFFICULTIES = {
  easy: { label: 'かんたん', size: 4, shapeMaxLit: 10, stroopColors: 4, mathOps: ['+'], lightsPresses: 4, whackShowMs: 1100, shiritoriBombs: 2, shiritoriTimeMs: 180_000, spotStart: 3, spotKinds: 3, strokeWalls: 2, sudokuGivens: 6 },
  normal: { label: 'ふつう', size: 5, shapeMaxLit: 15, stroopColors: 5, mathOps: ['+', '-'], lightsPresses: 6, whackShowMs: 950, shiritoriBombs: 4, shiritoriTimeMs: 240_000, spotStart: 4, spotKinds: 4, strokeWalls: 3, sudokuGivens: 10 },
  hard: { label: 'むずかしい', size: 6, shapeMaxLit: 22, stroopColors: 6, mathOps: ['+', '-', '×'], lightsPresses: 8, whackShowMs: 800, shiritoriBombs: 6, shiritoriTimeMs: 300_000, spotStart: 5, spotKinds: 5, strokeWalls: 4, sudokuGivens: 15 },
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
/** 遊んでいる途中の ゲーム（アプリが閉じられても 続きから遊べるように）の保存キー */
export const RESUME_KEY = 'tap25:resume';
/** 途中の ゲームを 続きから遊べる期間（これより前のものは 捨てる） */
export const RESUME_MAX_AGE_MS = 24 * 60 * 60 * 1000;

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

/** どこがかわった？：もようを 見せる時間 = BASE + もよう 1 こあたり PER（ミリ秒） */
export const SPOT_SHOW_BASE_MS = 1200;
export const SPOT_SHOW_PER_PIECE_MS = 200;
/** どこがかわった？：もようを 消して 何も ない 盤面を 見せる時間（ここで 消さないと 動きで すぐ分かってしまう） */
export const SPOT_BLANK_MS = 700;

/** いっぴつがき：1 回の あそびで とく もんだいの数 */
export const STROKE_ROUNDS = 3;
export const SHAPE_MEMORY_OFFSET = 2;

/** しんけいすいじゃく：そろわなかった 2 枚を表にしておく時間（次のタップで すぐ裏返る） */
export const CONCENTRATION_MISMATCH_MS = 1000;

/** いろよみ：使う色（名前はひらがな。マスと文字の色は同じ値を使う） */
export const STROOP_COLORS = [
  { name: 'あか', hex: '#e53935' },
  { name: 'あお', hex: '#1e6fe0' },
  { name: 'きいろ', hex: '#fdd835' },
  { name: 'みどり', hex: '#2e9e4f' },
  { name: 'むらさき', hex: '#8e44c9' },
  { name: 'ちゃいろ', hex: '#8d5a2b' },
] as const;

/** いろよみ：1 回の問題数 */
export const STROOP_QUESTIONS = 20;

/** いろよみ：そのうち、文字の意味と色が同じ問題の数 */
export const STROOP_CONGRUENT = 4;

/** いろよみ：まちがえたときに足す時間 */
export const STROOP_PENALTY_MS = 1000;

/** けいさんタッチ：1 回の問題数 */
export const MATH_QUESTIONS = 20;

/** けいさんタッチ：まちがえたときに足す時間 */
export const MATH_PENALTY_MS = 1000;

/** ひかりけし：ヒントを使うたびに足す時間 */
export const LIGHTS_HINT_PENALTY_MS = 10000;

/** まちがいさがし：まちがえたときに足す時間 */
export const ODD_KANJI_PENALTY_MS = 1000;

/** もぐらたたき：きいろ（たたく）と あか（たたかない）の数 */
export const WHACK_GO = 24;
export const WHACK_NOGO = 8;
/** もぐらたたき：さいごの 1 ぴきは はじめの この割合の時間だけ出る（だんだん速くなる） */
export const WHACK_END_SPEED = 0.7;
/** もぐらたたき：つぎが出るまでの間（ミリ秒、この範囲でランダム） */
export const WHACK_GAP_MS = { min: 250, max: 550 } as const;

/** ばくだんしりとり：みんなで あそぶときの人数 */
export const SHIRITORI_PLAYERS = { min: 2, max: 7 } as const;
/** ばくだんしりとり：名前の最大文字数 */
export const SHIRITORI_NAME_MAX = 8;
/** ばくだんしりとり：聞き取りを始めてから、結果もエラーも来ないときに止めるまでの時間 */
export const SPEECH_WATCHDOG_MS = 10_000;
/** audiostart が来ない端末で「どうぞ」を出すまでの時間（ミリ秒） */
export const SPEECH_READY_FALLBACK_MS = 700;
