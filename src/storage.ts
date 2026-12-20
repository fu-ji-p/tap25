import { DEFAULT_DIFFICULTY, DIFFICULTIES, RESUME_KEY, RESUME_MAX_AGE_MS, STORAGE_KEY, type Difficulty } from './config';
import type { BestRecords, ModeId, RecordMode, SaveData } from './types';

const emptyBest = (): BestRecords => ({
  numberTouch: null,
  lightMemory: null,
  shapeMemory: null,
  concentration: null,
  slidePuzzle: null,
  stroop: null,
  mathTouch: null,
  lightsOff: null,
  reverseMemory: null,
  oddKanji: null,
  whack: null,
  bombShiritori: null,
  spotChange: null,
  oneStroke: null,
  sudoku: null,
});

/** 初期値 */
export function defaultSave(): SaveData {
  return {
    version: 2,
    best: { easy: emptyBest(), normal: emptyBest(), hard: emptyBest() },
    settings: { sound: true, vibration: true, difficulty: DEFAULT_DIFFICULTY },
  };
}

type Obj = Record<string, unknown>;

const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const asRecord = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

const asBool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const isDifficulty = (v: unknown): v is Difficulty => typeof v === 'string' && Object.hasOwn(DIFFICULTIES, v);

/** 1 難易度ぶんのベスト記録を読む。おかしい項目・ない項目（あとから増えたモード）だけ null にする */
function parseBest(v: unknown): BestRecords {
  const b = isObject(v) ? v : {};
  return {
    numberTouch: asRecord(b.numberTouch),
    lightMemory: asRecord(b.lightMemory),
    shapeMemory: asRecord(b.shapeMemory),
    concentration: asRecord(b.concentration),
    slidePuzzle: asRecord(b.slidePuzzle),
    stroop: asRecord(b.stroop),
    mathTouch: asRecord(b.mathTouch),
    lightsOff: asRecord(b.lightsOff),
    reverseMemory: asRecord(b.reverseMemory),
    oddKanji: asRecord(b.oddKanji),
    whack: asRecord(b.whack),
    bombShiritori: asRecord(b.bombShiritori),
    spotChange: asRecord(b.spotChange),
    oneStroke: asRecord(b.oneStroke),
    sudoku: asRecord(b.sudoku),
  };
}

function parseSettings(v: unknown): SaveData['settings'] {
  const base = defaultSave().settings;
  const s = isObject(v) ? v : {};
  return {
    sound: asBool(s.sound, base.sound),
    vibration: asBool(s.vibration, base.vibration),
    difficulty: isDifficulty(s.difficulty) ? s.difficulty : base.difficulty,
  };
}

/**
 * 旧形式（version 1：盤面は 5×5 のみ）を version 2 へ移行する。
 * 当時の記録はすべて「ふつう」の記録として残し、設定（音・振動）も引き継ぐ。
 */
export function migrateV1(data: Obj): SaveData {
  const base = defaultSave();
  return {
    version: 2,
    best: { ...base.best, normal: parseBest(data.best) },
    settings: { ...parseSettings(data.settings), difficulty: DEFAULT_DIFFICULTY },
  };
}

/**
 * 保存文字列を SaveData にする。壊れた JSON・形式違い・空のときは初期値を返す（例外を投げない）。
 * 一部の項目だけおかしい場合は、その項目だけ初期値にして残りは活かす。
 * 旧形式（version 1）は移行して返す。記録を黙って消さない。
 */
export function parseSave(raw: string | null | undefined): SaveData {
  if (!raw) return defaultSave();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return defaultSave();
  }
  if (!isObject(data)) return defaultSave();
  if (data.version === 1) return migrateV1(data);
  if (data.version !== 2) return defaultSave();
  const best = isObject(data.best) ? data.best : {};
  return {
    version: 2,
    best: { easy: parseBest(best.easy), normal: parseBest(best.normal), hard: parseBest(best.hard) },
    settings: parseSettings(data.settings),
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

/** 大きいほど良い記録のモード（レベル・とくてん） */
const LEVEL_MODES: readonly RecordMode[] = ['lightMemory', 'shapeMemory', 'reverseMemory', 'whack', 'spotChange'];

/** 小さいほど良い記録か（タイム・てかず）。レベルは大きいほど良い */
export const lowerIsBetter = (mode: RecordMode): boolean => !LEVEL_MODES.includes(mode);

/** 記録が良いほうか */
export function isBetter(mode: RecordMode, value: number, best: number | null): boolean {
  if (best === null) return true;
  return lowerIsBetter(mode) ? value < best : value > best;
}

/**
 * 今回の記録で、その難易度のベストを更新する。レベル 0（1 問目で失敗）・てかず 0 は記録しない。
 */
export function applyRecord(
  data: SaveData,
  difficulty: Difficulty,
  mode: RecordMode,
  value: number,
): { data: SaveData; isNew: boolean } {
  // タイム・てかずは 0 より大きく、レベルは 1 以上
  const valid = Number.isFinite(value) && (lowerIsBetter(mode) ? value > 0 : value >= 1);
  if (!valid || !isBetter(mode, value, data.best[difficulty][mode])) return { data, isNew: false };
  return {
    data: { ...data, best: { ...data.best, [difficulty]: { ...data.best[difficulty], [mode]: value } } },
    isNew: true,
  };
}

/** 記録だけを消す（すべての難易度。設定は残す） */
export function resetRecords(data: SaveData): SaveData {
  return { ...data, best: defaultSave().best };
}

/** 選んでいる難易度を変える */
export function setDifficulty(data: SaveData, difficulty: Difficulty): SaveData {
  return { ...data, settings: { ...data.settings, difficulty } };
}

/* ===== とちゅうの ゲーム（アプリが閉じられても 続きから遊べるように） ===== */

/** 遊んでいる途中の ゲーム。アプリが裏に回ったときに書き、ゲームが終わる・やめると消す */
export type ResumeRecord = {
  readonly mode: ModeId;
  readonly difficulty: Difficulty;
  /** 書いた時刻（Date.now()） */
  readonly savedAt: number;
  /** モードごとの 途中の状態 */
  readonly data: unknown;
};

const RESUME_MODES: readonly ModeId[] = [
  'numberTouch',
  'lightMemory',
  'reverseMemory',
  'shapeMemory',
  'concentration',
  'slidePuzzle',
  'stroop',
  'mathTouch',
  'lightsOff',
  'oddKanji',
  'whack',
  'bombShiritori',
  'spotChange',
  'oneStroke',
  'sudoku',
];

/** 文字列から 途中の ゲームを読む。形が おかしい・古すぎる（RESUME_MAX_AGE_MS より前）なら null */
export function parseResume(raw: string | null | undefined, now: number): ResumeRecord | null {
  if (!raw) return null;
  try {
    const o: unknown = JSON.parse(raw);
    if (!isObject(o)) return null;
    const { mode, difficulty, savedAt, data } = o;
    if (typeof mode !== 'string' || !RESUME_MODES.includes(mode as ModeId)) return null;
    if (typeof difficulty !== 'string' || !(difficulty in DIFFICULTIES)) return null;
    if (typeof savedAt !== 'number' || now - savedAt > RESUME_MAX_AGE_MS || savedAt > now + 60_000) return null;
    if (!isObject(data)) return null;
    return { mode: mode as ModeId, difficulty: difficulty as Difficulty, savedAt, data };
  } catch {
    return null;
  }
}

export function loadResume(): ResumeRecord | null {
  try {
    return parseResume(window.localStorage.getItem(RESUME_KEY), Date.now());
  } catch {
    return null;
  }
}

export function writeResume(record: ResumeRecord): void {
  try {
    window.localStorage.setItem(RESUME_KEY, JSON.stringify(record));
  } catch {
    // 書けなくても ゲームは続ける
  }
}

export function clearResume(): void {
  try {
    window.localStorage.removeItem(RESUME_KEY);
  } catch {
    // 何もしない
  }
}
