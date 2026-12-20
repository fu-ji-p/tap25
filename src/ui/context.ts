import type { Difficulty, GameResult, ModeId, SaveData } from '../types';
import type { Scope } from './scope';

/** 2 人対戦の 1 人分の結果 */
export type VersusEntry = { timeMs: number; misses: number };

/** 画面遷移の入口 */
export interface Nav {
  home(): void;
  /** いま選んでいる難易度で遊ぶ（resume があれば その難易度で 途中から 続ける） */
  play(mode: ModeId, resume?: { difficulty: Difficulty; data: unknown }): void;
  result(result: GameResult): void;
  versusResult(difficulty: Difficulty, p1: VersusEntry, p2: VersusEntry): void;
  settings(): void;
}

/** 各画面に渡す共通の道具 */
export interface AppContext {
  readonly nav: Nav;
  /** 現在の保存データ */
  getSave(): SaveData;
  /** 保存データを更新して書き込む */
  updateSave(fn: (data: SaveData) => SaveData): void;
}

/**
 * 画面 = ルート要素 + 後片付け用の Scope。
 * ゲーム画面は onHide（アプリが裏に回ったとき＝一時停止）と
 * snapshot（途中の状態。アプリが閉じられても あとで続きから遊べるよう保存する）を持つ。
 */
export type Screen = {
  el: HTMLElement;
  scope: Scope;
  title: string;
  onHide?(): void;
  snapshot?(): unknown;
};
