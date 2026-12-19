import { createNumberTouch } from '../../core/numberTouch';
import { createRng, randomSeed } from '../../core/rng';
import type { Nav, Screen } from '../context';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { createNumberTouchGame, type NumberTouchOutcome } from './numberTouchGame';

/** プレイヤー 1 と違う配置になるシードを選ぶ */
function differentSeed(seed1: number): number {
  const layout1 = createNumberTouch(createRng(seed1)).layout.join(',');
  let seed2 = (seed1 + 1) >>> 0;
  while (createNumberTouch(createRng(seed2)).layout.join(',') === layout1) seed2 = (seed2 + 1) >>> 0;
  return seed2;
}

/**
 * モード D（2 人対戦）。モード A の画面を 2 回使い、交代の案内をスタート前に重ねて出す。
 * 記録は保存しない。
 */
export function startVersus(opts: { title: string; nav: Nav; mount: (s: Screen) => void }): void {
  const { title, nav, mount } = opts;
  const seed1 = randomSeed();
  const seed2 = differentSeed(seed1);

  const intro1 = h(
    'div',
    { class: 'handoff' },
    h('p', {}, h('strong', { text: 'プレイヤー1' }), ' の ばん'),
    h('p', { text: 'おわったら たんまつを わたしてね' }),
  );

  mount(
    createNumberTouchGame({
      title,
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
            who: 'プレイヤー2',
            startLabel: 'スタート',
            intro: intro2,
            seed: seed2,
            onQuit: () => nav.home(),
            onFinish: (p2) => nav.versusResult(p1, p2),
          }),
        );
      },
    }),
  );
}
