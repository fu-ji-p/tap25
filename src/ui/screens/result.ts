import { versusWinner } from '../../core/numberTouch';
import { DIFFICULTIES, type Difficulty } from '../../config';
import type { GameResult } from '../../types';
import type { AppContext, Screen, VersusEntry } from '../context';
import { button, h } from '../dom';
import { formatSeconds, modeInfo } from '../modes';
import { Scope } from '../scope';

export type ResultInfo = {
  /** 今回を反映した後のベスト記録 */
  best: number | null;
  /** 今回が新記録か */
  isNew: boolean;
};

function recordText(mode: GameResult['mode'], value: number | null): string {
  if (value === null) return 'ー';
  return mode === 'numberTouch' ? `${formatSeconds(value)} びょう` : `レベル ${value}`;
}

/** 大きな記録表示（単位は小さく、折り返さない） */
function recordValue(mode: GameResult['mode'], value: number | null): HTMLElement {
  if (value === null) return h('p', { class: 'result-value', text: 'ー' });
  return mode === 'numberTouch'
    ? h('p', { class: 'result-value' }, formatSeconds(value), h('span', { class: 'unit', text: 'びょう' }))
    : h('p', { class: 'result-value' }, h('span', { class: 'unit', text: 'レベル' }), String(value));
}

/** 難易度の札（「かんたん 4×4」） */
function difficultyBadge(d: Difficulty): HTMLElement {
  const { label, size } = DIFFICULTIES[d];
  return h('p', { class: `difficulty-badge difficulty-${d}`, text: `${label}（${size}×${size}）` });
}

function actions(ctx: AppContext, mode: Parameters<AppContext['nav']['play']>[0]): HTMLElement {
  const again = button('もういちど', () => ctx.nav.play(mode), { class: 'btn btn-primary' });
  const home = button('ホームへ', () => ctx.nav.home(), { class: 'btn btn-secondary' });
  return h('div', { class: 'result-actions' }, again, home);
}

export function createResult(ctx: AppContext, result: GameResult, info: ResultInfo): Screen {
  const scope = new Scope();
  const title = modeInfo(result.mode).title;
  const value = result.mode === 'numberTouch' ? result.timeMs : result.level;

  const main = h(
    'section',
    { class: `result-card${info.isNew ? ' is-new' : ''}` },
    info.isNew ? h('p', { class: 'new-record' }, h('span', { 'aria-hidden': 'true', text: '★ ' }), 'あたらしい きろく！') : null,
    h('p', { class: 'result-label', text: 'こんかいの きろく' }),
    recordValue(result.mode, value),
    result.mode === 'numberTouch' ? h('p', { class: 'result-sub', text: `ミス ${result.misses}かい` }) : null,
    h('p', { class: 'result-best' }, 'ベスト ', h('strong', { text: recordText(result.mode, info.best) })),
  );

  const el = h(
    'main',
    { class: 'screen result' },
    h('h1', { class: 'screen-title', text: `${title} けっか`, tabindex: '-1' }),
    difficultyBadge(result.difficulty),
    main,
    actions(ctx, result.mode),
  );
  return { el, scope, title: `${title} けっか` };
}

/** 2 人対戦の比較リザルト */
export function createVersusResult(
  ctx: AppContext,
  difficulty: Difficulty,
  p1: VersusEntry,
  p2: VersusEntry,
): Screen {
  const scope = new Scope();
  const winner = versusWinner(p1.timeMs, p2.timeMs);

  const card = (n: 1 | 2, e: VersusEntry) =>
    h(
      'section',
      { class: `versus-card${winner === n ? ' winner' : ''}` },
      h('p', { class: 'versus-name', text: `プレイヤー${n}` }),
      winner === n ? h('p', { class: 'versus-win' }, h('span', { 'aria-hidden': 'true', text: '♛\uFE0E ' }), 'かち！') : null,
      recordValue('numberTouch', e.timeMs),
      h('p', { class: 'result-sub', text: `ミス ${e.misses}かい` }),
    );

  const verdict = winner === 0 ? 'ひきわけ！' : `プレイヤー${winner} の かち！`;
  const el = h(
    'main',
    { class: 'screen result versus' },
    h('h1', { class: 'screen-title', text: 'たいせん けっか', tabindex: '-1' }),
    difficultyBadge(difficulty),
    h('p', { class: `versus-verdict${winner === 0 ? ' draw' : ''}`, text: verdict }),
    h('div', { class: 'versus-cards' }, card(1, p1), card(2, p2)),
    actions(ctx, 'versus'),
  );
  return { el, scope, title: 'たいせん けっか' };
}
