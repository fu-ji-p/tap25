import './ui/styles.css';
import { APP_NAME, CELL_COUNT } from './config';
import type { GameResult, ModeId, SaveData } from './types';
import type { AppContext, Nav, Screen, VersusEntry } from './ui/context';
import { createGameShell } from './ui/screens/game';
import { createNumberTouchGame } from './ui/modes/numberTouchGame';
import { createLightMemoryGame } from './ui/modes/lightMemoryGame';
import { createShapeMemoryGame } from './ui/modes/shapeMemoryGame';
import { createHome } from './ui/screens/home';
import { createResult, createVersusResult } from './ui/screens/result';
import { modeInfo } from './ui/modes';
import { createSettings } from './ui/screens/settings';
import { applyRecord, loadSave, writeSave } from './storage';
import { initFeedback } from './audio';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('#app がありません');
const app: HTMLDivElement = root;

let save: SaveData = loadSave();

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

/** フェーズ 1 の仮ゲーム：25 個のタップを確認するだけ */
function dummyGame(mode: ModeId): Screen {
  const shell = createGameShell({
    title: modeInfo(mode).title,
    stats: [{ key: 'taps', label: 'タップ' }],
    onQuit: () => nav.home(),
    onTap: (i) => {
      console.log('tap', i + 1);
      count++;
      shell.setStat('taps', String(count));
      shell.board.setCell(i, { state: 'done' });
      shell.board.pulse(i, 'tap');
    },
  });
  let count = 0;
  for (let i = 0; i < CELL_COUNT; i++) shell.board.setCell(i, { label: String(i + 1) });
  shell.setStat('taps', '0');
  shell.setMessage('タップを ためしてね');
  shell.setAction({
    label: 'けっかへ',
    onPress: () => nav.result({ mode: 'numberTouch', timeMs: 12345, misses: 0 }),
  });
  return shell;
}

const nav: Nav = {
  home: () => mount(createHome(ctx)),
  play: (mode) => {
    if (mode === 'numberTouch') {
      mount(
        createNumberTouchGame({
          title: modeInfo(mode).title,
          onQuit: () => nav.home(),
          onFinish: (o) => nav.result({ mode: 'numberTouch', timeMs: o.timeMs, misses: o.misses }),
        }),
      );
    } else if (mode === 'lightMemory') {
      mount(
        createLightMemoryGame({
          title: modeInfo(mode).title,
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode: 'lightMemory', level }),
        }),
      );
    } else if (mode === 'shapeMemory') {
      mount(
        createShapeMemoryGame({
          title: modeInfo(mode).title,
          onQuit: () => nav.home(),
          onFinish: (level) => nav.result({ mode: 'shapeMemory', level }),
        }),
      );
    } else {
      mount(dummyGame(mode));
    }
  },
  result: (result: GameResult) => {
    const value = result.mode === 'numberTouch' ? result.timeMs : result.level;
    const { data, isNew } = applyRecord(save, result.mode, value);
    if (isNew) ctx.updateSave(() => data);
    mount(createResult(ctx, result, { best: save.best[result.mode], isNew }));
  },
  versusResult: (p1: VersusEntry, p2: VersusEntry) => mount(createVersusResult(ctx, p1, p2)),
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
