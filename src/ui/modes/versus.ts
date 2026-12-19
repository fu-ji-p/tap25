import { cellCountOf, type Difficulty } from '../../config';
import { createNumberTouch } from '../../core/numberTouch';
import { createRng, randomSeed } from '../../core/rng';
import type { Nav, Screen } from '../context';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { createNumberTouchGame, type NumberTouchOutcome } from './numberTouchGame';

/** プレイヤー 1 と違う配置になるシードを選ぶ */
function differentSeed(seed1: number, cellCount: number): number {
  const layoutOf = (seed: number) => createNumberTouch(createRng(seed), cellCount).layout.join(',');
  const layout1 = layoutOf(seed1);
  let seed2 = (seed1 + 1) >>> 0;
  while (layoutOf(seed2) === layout1) seed2 = (seed2 + 1) >>> 0;
  return seed2;
}

/**
 * モード D（2 人対戦）。モード A の画面を 2 回使い、交代の案内をスタート前に重ねて出す。
 * 記録は保存しない。
 */
export function startVersus(opts: {
  title: string;
  difficulty: Difficulty;
  nav: Nav;
  mount: (s: Screen) => void;
}): void {
  const { title, difficulty, nav, mount } = opts;
  const seed1 = randomSeed();
  const seed2 = differentSeed(seed1, cellCountOf(difficulty));

  const intro1 = h(
    'div',
    { class: 'handoff' },
    h('p', {}, h('strong', { text: 'プレイヤー1' }), ' の ばん'),
    h('p', { text: 'おわったら たんまつを わたしてね' }),
  );

  mount(
    createNumberTouchGame({
      title,
      difficulty,
      who: 'プレイヤー1',
      startLabel: 'スタート',
      intro: intro1,
      seed: seed1,
      onQuit: () => nav.home(),
      onFinish: (p1: NumberTouchOutcome) => {
        const intro2 = h(
          'div',
          { class: 'handoff' },
          h('p', { class: 'handoff-sub', text: 'プレイヤー1 の きろく' }),
          h('p', { text: `${formatSeconds(p1.timeMs)} びょう・ミス ${p1.misses}` }),
          h('p', {}, 'つぎは ', h('strong', { text: 'プレイヤー2' }), ' の ばん'),
          h('p', { text: 'たんまつを わたしてね' }),
        );
        mount(
          createNumberTouchGame({
            title,
            difficulty,
            who: 'プレイヤー2',
            startLabel: 'スタート',
            intro: intro2,
            seed: seed2,
            onQuit: () => nav.home(),
            onFinish: (p2) => nav.versusResult(difficulty, p1, p2),
          }),
        );
      },
    }),
  );
}
