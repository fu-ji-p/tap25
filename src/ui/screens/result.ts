import { versusWinner } from '../../core/numberTouch';
import { DIFFICULTIES, type Difficulty } from '../../config';
import type { GameResult } from '../../types';
import type { AppContext, Screen, VersusEntry } from '../context';
import { button, h } from '../dom';
import { formatMinSec, formatSeconds, minSec, modeInfo } from '../modes';
import { Scope } from '../scope';

export type ResultInfo = {
  /** 今回を反映した後のベスト記録 */
  best: number | null;
  /** 今回が新記録か */
  isNew: boolean;
};

/** タイム（秒）とミス回数で記録するモード */
const isTimeMiss = (mode: GameResult['mode']): mode is 'numberTouch' | 'stroop' | 'mathTouch' | 'oddKanji' =>
  mode === 'numberTouch' || mode === 'stroop' || mode === 'mathTouch' || mode === 'oddKanji';

function recordText(mode: GameResult['mode'], value: number | null): string {
  if (value === null) return 'ー';
  if (isTimeMiss(mode)) return `${formatSeconds(value)} びょう`;
  if (mode === 'concentration') return `${value} かい`;
  if (mode === 'whack') return `${value} てん`;
  if (mode === 'slidePuzzle' || mode === 'lightsOff' || mode === 'oneStroke' || mode === 'sudoku' || mode === 'bombShiritori') return formatMinSec(value);
  return `レベル ${value}`;
}

/** 記録に使う値（タイム・てかず・レベル） */
export function recordOf(result: GameResult): number {
  switch (result.mode) {
    case 'numberTouch':
    case 'stroop':
    case 'mathTouch':
    case 'oddKanji':
      return result.timeMs;
    case 'concentration':
      return result.turns;
    case 'slidePuzzle':
    case 'lightsOff':
    case 'oneStroke':
    case 'sudoku':
      return result.timeMs;
    case 'whack':
      return result.score;
    case 'bombShiritori':
      return result.timeMs;
    default:
      return result.level;
  }
}

function resultSub(result: GameResult): string | null {
  if ('misses' in result) return `ミス ${result.misses}かい`;
  if (result.mode === 'concentration') return `タイム ${formatSeconds(result.timeMs)}びょう`;
  if (result.mode === 'slidePuzzle') return `${result.moves}かい うごかした`;
  if (result.mode === 'oneStroke') return `もどした ${result.undos}かい`;
  if (result.mode === 'sudoku') return `かきなおし ${result.rewrites}かい`;
  if (result.mode === 'bombShiritori') return `かきなおし ${result.rewrites}かい`;
  if (result.mode === 'whack') {
    const speed = result.avgMs === null ? '' : ` ・ はやさ ${formatSeconds(result.avgMs)}びょう`;
    return `あたり ${result.hits}/${result.goTotal} ・ あかを おした ${result.nogoTaps}かい${speed}`;
  }
  if (result.mode === 'lightsOff')
    return `${result.moves}かい おした${result.hints > 0 ? ` ・ ヒント ${result.hints}かい` : ''}`;
  return null;
}

/** 補足の行。「 ・ 」の区切りごとにまとめて、ことばの途中で折り返さない */
function subLine(text: string): HTMLElement {
  const parts = text.split(' ・ ');
  return h(
    'p',
    { class: 'result-sub' },
    ...parts.flatMap((t, i) => [i > 0 ? ' ・ ' : null, h('span', { class: 'nobr', text: t })]),
  );
}

/** 大きな記録表示（単位は小さく、折り返さない） */
function recordValue(mode: GameResult['mode'], value: number | null): HTMLElement {
  if (value === null) return h('p', { class: 'result-value', text: 'ー' });
  if (isTimeMiss(mode))
    return h('p', { class: 'result-value' }, formatSeconds(value), h('span', { class: 'unit', text: 'びょう' }));
  if (mode === 'concentration')
    return h('p', { class: 'result-value' }, String(value), h('span', { class: 'unit', text: 'かい' }));
  if (mode === 'whack')
    return h('p', { class: 'result-value' }, String(value), h('span', { class: 'unit', text: 'てん' }));
  if (mode === 'slidePuzzle' || mode === 'lightsOff' || mode === 'oneStroke' || mode === 'sudoku' || mode === 'bombShiritori') {
    const { m, s } = minSec(value);
    return h(
      'p',
      { class: 'result-value' },
      m > 0 ? String(m) : null,
      m > 0 ? h('span', { class: 'unit', text: 'ふん' }) : null,
      String(s),
      h('span', { class: 'unit', text: 'びょう' }),
    );
  }
  return h('p', { class: 'result-value' }, h('span', { class: 'unit', text: 'レベル' }), String(value));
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

/** ばくだんしりとりで使った単語の一覧（盤面と同じ並び。みんなで のときは言った人も） */
function shiritoriWords(result: GameResult & { mode: 'bombShiritori' }): HTMLElement | null {
  if (result.words.length === 0) return null;
  const list = h('ol', { class: 'shiritori-words', 'aria-label': 'つかった ことば' });
  result.words.forEach((w, i) => {
    const who = result.players && w.player !== undefined ? result.players[w.player] : null;
    list.append(
      h(
        'li',
        { class: i % 2 === 0 ? 'word-a' : 'word-b' },
        h('span', { class: 'shiritori-word', text: w.word }),
        who ? h('span', { class: 'shiritori-who', text: who }) : null,
      ),
    );
  });
  return list;
}

export function createResult(ctx: AppContext, result: GameResult, info: ResultInfo): Screen {
  const scope = new Scope();
  const title = modeInfo(result.mode).title;
  const value = recordOf(result);
  const sub = resultSub(result);
  const shiritori = result.mode === 'bombShiritori' ? result : null;
  const failed = shiritori !== null && shiritori.outcome !== 'clear';
  const group = shiritori?.players != null;

  const main = h(
    'section',
    { class: `result-card${info.isNew ? ' is-new' : ''}` },
    info.isNew ? h('p', { class: 'new-record' }, h('span', { 'aria-hidden': 'true', text: '★ ' }), 'あたらしい きろく！') : null,
    failed
      ? h('p', { class: 'result-fail', text: shiritori.outcome === 'timeup' ? 'じかんぎれ…' : 'あきらめた…' })
      : h('p', { class: 'result-label', text: shiritori ? 'クリア！ かかった じかん' : 'こんかいの きろく' }),
    failed ? null : recordValue(result.mode, value),
    sub ? subLine(sub) : null,
    shiritori ? shiritoriWords(shiritori) : null,
    group
      ? h('p', { class: 'result-best', text: 'みんなで あそんだ ときは きろくを のこしません' })
      : h('p', { class: 'result-best' }, 'ベスト ', h('strong', { text: recordText(result.mode, info.best) })),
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
