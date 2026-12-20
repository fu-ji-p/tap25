import './ui/styles.css';
import { APP_NAME } from './config';
import type { GameResult, ModeId, SaveData } from './types';
import type { Difficulty } from './config';
import type { AppContext, Nav, Screen, VersusEntry } from './ui/context';
import { createNumberTouchGame } from './ui/modes/numberTouchGame';
import { createLightMemoryGame } from './ui/modes/lightMemoryGame';
import { createShapeMemoryGame } from './ui/modes/shapeMemoryGame';
import { createSpotChangeGame } from './ui/modes/spotChangeGame';
import { createConcentrationGame } from './ui/modes/concentrationGame';
import { createSlidePuzzleGame } from './ui/modes/slidePuzzleGame';
import { createStroopGame } from './ui/modes/stroopGame';
import { createMathTouchGame } from './ui/modes/mathTouchGame';
import { createLightsOffGame } from './ui/modes/lightsOffGame';
import { createOneStrokeGame } from './ui/modes/oneStrokeGame';
import { createSudokuGame } from './ui/modes/sudokuGame';
import { createOddKanjiGame } from './ui/modes/oddKanjiGame';
import { createWhackGame } from './ui/modes/whackGame';
import { createBombShiritoriGame } from './ui/modes/bombShiritoriGame';
import { startVersus } from './ui/modes/versus';
import { createHome } from './ui/screens/home';
import { createResult, createVersusResult, recordOf } from './ui/screens/result';
import { titleWithDifficulty } from './ui/modes';
import { createSettings } from './ui/screens/settings';
import { applyRecord, clearResume, loadResume, loadSave, writeResume, writeSave } from './storage';
import { initFeedback } from './audio';
import { registerSW } from 'virtual:pwa-register';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('#app がありません');
const app: HTMLDivElement = root;

let save: SaveData = loadSave();
// 旧形式から移行した場合も含め、読み込んだ内容を新しい形式で書き戻しておく
writeSave(save);

let current: Screen | null = null;
/** いま遊んでいる ゲーム（途中の状態を 保存するときに使う） */
let currentGame: { mode: ModeId; difficulty: Difficulty } | null = null;
/** 新しい版が 入った。ゲーム中は 入れ替えず、ホームに 戻ったときに 読み込みなおす */
let needReload = false;
/** ホーム画面を 見ているか（新しい版への 入れ替えは ホームでだけ する） */
let atHome = false;

/** 画面を切り替える（URL は変えない）。game を渡すと「遊んでいる途中の ゲーム」として あつかう */
function mount(screen: Screen, game: { mode: ModeId; difficulty: Difficulty } | null = null): void {
  current?.scope.dispose();
  current = screen;
  currentGame = game;
  atHome = false;
  // 前の ゲームの 途中の状態は もう いらない（いまの ゲームは 裏に回ったときに あらためて書く）
  clearResume();
  app.replaceChildren(screen.el);
  document.title = screen.title === APP_NAME ? APP_NAME : `${screen.title} | ${APP_NAME}`;
  window.scrollTo(0, 0);
  const heading = screen.el.querySelector<HTMLElement>('h1');
  heading?.focus({ preventScroll: true });
}

const nav: Nav = {
  home: () => {
    if (needReload) {
      // 新しい版に 入れ替える（ホームに 戻る このときだけ）
      clearResume();
      window.location.reload();
      return;
    }
    mount(createHome(ctx));
    atHome = true;
  },
  play: (mode, resumeFrom) => {
    const difficulty = resumeFrom?.difficulty ?? save.settings.difficulty;
    const resume = resumeFrom?.data;
    const title = titleWithDifficulty(mode, difficulty);
    const game = { mode, difficulty };
    if (mode === 'numberTouch') {
      mount(
        createNumberTouchGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'numberTouch', difficulty, timeMs: o.timeMs, misses: o.misses }),
        }),
        game,
      );
    } else if (mode === 'lightMemory' || mode === 'reverseMemory') {
      mount(
        createLightMemoryGame({
          title,
          difficulty,
          resume,
          reverse: mode === 'reverseMemory',
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode, difficulty, level }),
        }),
        game,
      );
    } else if (mode === 'shapeMemory') {
      mount(
        createShapeMemoryGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode: 'shapeMemory', difficulty, level }),
        }),
        game,
      );
    } else if (mode === 'spotChange') {
      mount(
        createSpotChangeGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode: 'spotChange', difficulty, level }),
        }),
        game,
      );
    } else if (mode === 'concentration') {
      mount(
        createConcentrationGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'concentration', difficulty, turns: o.turns, timeMs: o.timeMs }),
        }),
        game,
      );
    } else if (mode === 'slidePuzzle') {
      mount(
        createSlidePuzzleGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'slidePuzzle', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'stroop') {
      mount(
        createStroopGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'stroop', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'mathTouch') {
      mount(
        createMathTouchGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'mathTouch', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'oneStroke') {
      mount(
        createOneStrokeGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'oneStroke', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'sudoku') {
      mount(
        createSudokuGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'sudoku', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'lightsOff') {
      mount(
        createLightsOffGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'lightsOff', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'oddKanji') {
      mount(
        createOddKanjiGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'oddKanji', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'whack') {
      mount(
        createWhackGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'whack', difficulty, ...o }),
        }),
        game,
      );
    } else if (mode === 'bombShiritori') {
      mount(
        createBombShiritoriGame({
          title,
          difficulty,
          resume,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'bombShiritori', difficulty, ...o }),
        }),
        game,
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

/** 遊んでいる途中なら その状態を書く（アプリが閉じられても 続きから遊べるように）。そうでなければ 消す */
function persistGame(): void {
  const data = currentGame ? current?.snapshot?.() : null;
  if (currentGame && data) {
    writeResume({ mode: currentGame.mode, difficulty: currentGame.difficulty, savedAt: Date.now(), data });
  } else {
    clearResume();
  }
}

// アプリが裏に回ったら（ホームに戻る・ほかのアプリに切り替える・画面を消す）その瞬間に 一時停止して 状態を書く
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    current?.onHide?.();
    persistGame();
  }
});
window.addEventListener('pagehide', () => persistGame());

// 途中の ゲームが 残っていれば（アプリが閉じられていた）その続きから。一時停止した状態で ひらく
const resumeRecord = loadResume();
if (resumeRecord) {
  try {
    nav.play(resumeRecord.mode, resumeRecord);
  } catch {
    clearResume();
    nav.home();
  }
} else {
  nav.home();
}

// オフライン用の Service Worker。新しい版は すぐ ダウンロードするが、
// ゲームの途中で 読み込みなおすと 遊んでいた ゲームが 消えるので、入れ替えは ホームに 戻ったときに する
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onNeedReload() {
      // ホームを 見ているなら すぐ。ゲーム中・けっか・せっていなら ホームに 戻ったときに
      if (atHome) window.location.reload();
      else needReload = true;
    },
  });
}
