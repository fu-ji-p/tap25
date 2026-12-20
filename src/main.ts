import './ui/styles.css';
import { APP_NAME } from './config';
import type { GameResult, SaveData } from './types';
import type { AppContext, Nav, Screen, VersusEntry } from './ui/context';
import { createNumberTouchGame } from './ui/modes/numberTouchGame';
import { createLightMemoryGame } from './ui/modes/lightMemoryGame';
import { createShapeMemoryGame } from './ui/modes/shapeMemoryGame';
import { createConcentrationGame } from './ui/modes/concentrationGame';
import { createSlidePuzzleGame } from './ui/modes/slidePuzzleGame';
import { createStroopGame } from './ui/modes/stroopGame';
import { createMathTouchGame } from './ui/modes/mathTouchGame';
import { createLightsOffGame } from './ui/modes/lightsOffGame';
import { createOddKanjiGame } from './ui/modes/oddKanjiGame';
import { createWhackGame } from './ui/modes/whackGame';
import { createBombShiritoriGame } from './ui/modes/bombShiritoriGame';
import { startVersus } from './ui/modes/versus';
import { createHome } from './ui/screens/home';
import { createResult, createVersusResult, recordOf } from './ui/screens/result';
import { titleWithDifficulty } from './ui/modes';
import { createSettings } from './ui/screens/settings';
import { applyRecord, loadSave, writeSave } from './storage';
import { initFeedback } from './audio';
import { registerSW } from 'virtual:pwa-register';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('#app がありません');
const app: HTMLDivElement = root;

let save: SaveData = loadSave();
// 旧形式から移行した場合も含め、読み込んだ内容を新しい形式で書き戻しておく
writeSave(save);

let current: Screen | null = null;

/** 画面を切り替える（URL は変えない） */
function mount(screen: Screen): void {
  current?.scope.dispose();
  current = screen;
  app.replaceChildren(screen.el);
  document.title = screen.title === APP_NAME ? APP_NAME : `${screen.title} | ${APP_NAME}`;
  window.scrollTo(0, 0);
  const heading = screen.el.querySelector<HTMLElement>('h1');
  heading?.focus({ preventScroll: true });
}

const nav: Nav = {
  home: () => mount(createHome(ctx)),
  play: (mode) => {
    const difficulty = save.settings.difficulty;
    const title = titleWithDifficulty(mode, difficulty);
    if (mode === 'numberTouch') {
      mount(
        createNumberTouchGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'numberTouch', difficulty, timeMs: o.timeMs, misses: o.misses }),
        }),
      );
    } else if (mode === 'lightMemory' || mode === 'reverseMemory') {
      mount(
        createLightMemoryGame({
          title,
          difficulty,
          reverse: mode === 'reverseMemory',
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode, difficulty, level }),
        }),
      );
    } else if (mode === 'shapeMemory') {
      mount(
        createShapeMemoryGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode: 'shapeMemory', difficulty, level }),
        }),
      );
    } else if (mode === 'concentration') {
      mount(
        createConcentrationGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'concentration', difficulty, turns: o.turns, timeMs: o.timeMs }),
        }),
      );
    } else if (mode === 'slidePuzzle') {
      mount(
        createSlidePuzzleGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'slidePuzzle', difficulty, ...o }),
        }),
      );
    } else if (mode === 'stroop') {
      mount(
        createStroopGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'stroop', difficulty, ...o }),
        }),
      );
    } else if (mode === 'mathTouch') {
      mount(
        createMathTouchGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'mathTouch', difficulty, ...o }),
        }),
      );
    } else if (mode === 'lightsOff') {
      mount(
        createLightsOffGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'lightsOff', difficulty, ...o }),
        }),
      );
    } else if (mode === 'oddKanji') {
      mount(
        createOddKanjiGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'oddKanji', difficulty, ...o }),
        }),
      );
    } else if (mode === 'whack') {
      mount(
        createWhackGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'whack', difficulty, ...o }),
        }),
      );
    } else if (mode === 'bombShiritori') {
      mount(
        createBombShiritoriGame({
          title,
          difficulty,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'bombShiritori', difficulty, ...o }),
        }),
      );
    } else {
      startVersus({ title, difficulty, nav, mount });
    }
  },
  result: (result: GameResult) => {
    // ばくだんしりとりは「ひとりで クリア」のときだけ記録する
    const recordable = result.mode !== 'bombShiritori' || (result.outcome === 'clear' && result.players === null);
    const { data, isNew } = recordable
      ? applyRecord(save, result.difficulty, result.mode, recordOf(result))
      : { data: save, isNew: false };
    if (isNew) ctx.updateSave(() => data);
    mount(createResult(ctx, result, { best: save.best[result.difficulty][result.mode], isNew }));
  },
  versusResult: (difficulty, p1: VersusEntry, p2: VersusEntry) =>
    mount(createVersusResult(ctx, difficulty, p1, p2)),
  settings: () => mount(createSettings(ctx)),
};

const ctx: AppContext = {
  nav,
  getSave: () => save,
  updateSave: (fn) => {
    save = fn(save);
    writeSave(save);
  },
};

initFeedback(() => save.settings);
nav.home();

// オフライン用の Service Worker。新しい版があれば自動で入れ替わる
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({ immediate: true });
}
