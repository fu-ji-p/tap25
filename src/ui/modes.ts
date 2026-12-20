import { cellCountOf, DIFFICULTIES, type Difficulty } from '../config';
import type { ModeId } from '../types';

export type ModeInfo = { id: ModeId; title: string; desc: string; icon: string };

/** ホームに並べるモード（ボタン名はひらがな中心）。desc の {n} はマス数に置き換える */
export const MODES: readonly ModeInfo[] = [
  { id: 'numberTouch', title: 'ナンバータッチ', desc: '1から{n}を じゅんばんに タッチ', icon: '123' },
  { id: 'lightMemory', title: 'ひかりきおく', desc: 'ひかった じゅんばんを おぼえよう', icon: '✦\uFE0E' },
  { id: 'reverseMemory', title: 'ぎゃくじゅん きおく', desc: 'ひかった じゅんばんの ぎゃくに タッチ', icon: '↺\uFE0E' },
  { id: 'shapeMemory', title: 'かたちきおく', desc: 'ひかった かたちを おぼえよう', icon: '◆\uFE0E' },
  { id: 'spotChange', title: 'どこがかわった？', desc: 'もようを おぼえて、かわった マスを さがそう', icon: '◇\uFE0E' },
  { id: 'concentration', title: 'しんけいすいじゃく', desc: 'おなじ かずの ペアを さがそう', icon: '♠\uFE0E' },
  { id: 'slidePuzzle', title: 'スライドパズル', desc: 'タイルを うごかして えを かんせい', icon: '▦\uFE0E' },
  { id: 'stroop', title: 'いろよみ', desc: 'もじの「いろ」の マスを タッチ', icon: 'あ' },
  { id: 'whack', title: 'もぐらたたき', desc: 'きいろは タッチ、あかは がまん', icon: '◉\uFE0E' },
  { id: 'mathTouch', title: 'けいさんタッチ', desc: 'しきの こたえを さがして タッチ', icon: '＋' },
  { id: 'oddKanji', title: 'まちがいさがし', desc: 'ひとつだけ ちがう かんじを さがそう', icon: '漢' },
  { id: 'bombShiritori', title: 'ばくだんしりとり', desc: 'こえで しりとり。ゴールに ぴったり', icon: '💣' },
  { id: 'oneStroke', title: 'いっぴつがき', desc: 'ぜんぶの マスを 1かいずつ とおろう', icon: '✎\uFE0E' },
  { id: 'sudoku', title: 'ミニすうどく', desc: 'たて・よこ・かこみに おなじ すうじは 1つ', icon: '数' },
  { id: 'lightsOff', title: 'ひかりけし', desc: 'おすと まわりも かわる。ぜんぶ けそう', icon: '◐\uFE0E' },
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

/** ミリ秒を分と秒に分ける（秒は切り捨て） */
export function minSec(ms: number): { m: number; s: number } {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { m: Math.floor(total / 60), s: total % 60 };
}

/** 「3ふん21びょう」「45びょう」 */
export function formatMinSec(ms: number): string {
  const { m, s } = minSec(ms);
  return m > 0 ? `${m}ふん${s}びょう` : `${s}びょう`;
}

/** プレイ中の時計「3:21」 */
export function formatClock(ms: number): string {
  const { m, s } = minSec(ms);
  return `${m}:${String(s).padStart(2, '0')}`;
}
