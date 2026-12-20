import { cellCountOf, DIFFICULTIES, type Difficulty } from '../config';
import type { ModeId } from '../types';

export type ModeInfo = { id: ModeId; title: string; desc: string; icon: string };

/** ホームに並べるモード（ボタン名はひらがな中心）。desc の {n} はマス数に置き換える */
export const MODES: readonly ModeInfo[] = [
  { id: 'numberTouch', title: 'ナンバータッチ', desc: '1から{n}を じゅんばんに タッチ', icon: '123' },
  { id: 'lightMemory', title: 'ひかりきおく', desc: 'ひかった じゅんばんを おぼえよう', icon: '✦\uFE0E' },
  { id: 'shapeMemory', title: 'かたちきおく', desc: 'ひかった かたちを おぼえよう', icon: '◆\uFE0E' },
  { id: 'concentration', title: 'しんけいすいじゃく', desc: 'おなじ かずの ペアを さがそう', icon: '♠\uFE0E' },
  { id: 'versus', title: 'ふたりで たいせん', desc: 'ナンバータッチで タイムを くらべよう', icon: '⚑\uFE0E' },
];

export function modeInfo(id: ModeId): ModeInfo {
  const m = MODES.find((x) => x.id === id);
  if (!m) throw new Error(`unknown mode: ${id}`);
  return m;
}

/** 難易度に合わせたモードの説明 */
export function modeDesc(m: ModeInfo, d: Difficulty): string {
  return m.desc.replace('{n}', String(cellCountOf(d)));
}

/** 「ナンバータッチ（かんたん）」のような表示名 */
export function titleWithDifficulty(id: ModeId, d: Difficulty): string {
  return `${modeInfo(id).title}（${DIFFICULTIES[d].label}）`;
}

/** ミリ秒を「12.34」形式（0.01 秒単位、切り捨て）にする */
export function formatSeconds(ms: number): string {
  const cs = Math.max(0, Math.floor(ms / 10));
  return `${Math.floor(cs / 100)}.${String(cs % 100).padStart(2, '0')}`;
}
