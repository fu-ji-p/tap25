import type { ModeId } from '../types';

export type ModeInfo = { id: ModeId; title: string; desc: string; icon: string };

/** ホームに並べるモード（ボタン名はひらがな中心） */
export const MODES: readonly ModeInfo[] = [
  { id: 'numberTouch', title: 'ナンバータッチ', desc: '1から25を じゅんばんに タッチ', icon: '123' },
  { id: 'lightMemory', title: 'ひかりきおく', desc: 'ひかった じゅんばんを おぼえよう', icon: '✦\uFE0E' },
  { id: 'shapeMemory', title: 'かたちきおく', desc: 'ひかった かたちを おぼえよう', icon: '◆\uFE0E' },
  { id: 'versus', title: 'ふたりで たいせん', desc: 'ナンバータッチで タイムを くらべよう', icon: '⚑\uFE0E' },
];

export function modeInfo(id: ModeId): ModeInfo {
  const m = MODES.find((x) => x.id === id);
  if (!m) throw new Error(`unknown mode: ${id}`);
  return m;
}

/** ミリ秒を「12.34」形式（0.01 秒単位、切り捨て）にする */
export function formatSeconds(ms: number): string {
  const cs = Math.max(0, Math.floor(ms / 10));
  return `${Math.floor(cs / 100)}.${String(cs % 100).padStart(2, '0')}`;
}
