import { COUNTDOWN_STEP_MS, DIFFICULTIES, NUMBER_TOUCH_PENALTY_MS, cellCountOf, type Difficulty } from '../../config';
import { createNumberTouch, tapNumberTouch, totalTimeMs, type NumberTouchState } from '../../core/numberTouch';
import { createRng, randomSeed } from '../../core/rng';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';
import { formatSeconds } from '../modes';
import { feedback } from '../../audio';
import { isCount, isElapsed, isNumArray, isObj } from '../resume';

export type NumberTouchOutcome = { timeMs: number; misses: number };

/** 途中の状態（アプリが閉じられても 続きから遊べるよう保存する） */
type Snapshot = { state: NumberTouchState; elapsedMs: number };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state) || !isElapsed(v.elapsedMs)) return null;
  const s = v.state;
  if (!isNumArray(s.layout, cellCount) || !isCount(s.next) || s.next < 1 || s.next > cellCount) return null;
  if (!isCount(s.misses) || !isCount(s.penaltyMs)) return null;
  return { state: { layout: s.layout, next: s.next, misses: s.misses, penaltyMs: s.penaltyMs, cleared: false }, elapsedMs: v.elapsedMs };
}

/**
 * モード A（ナンバータッチ）を 1 回プレイする画面。
 * 2 人対戦でもこの画面をそのまま使う（startLabel で誰の番かを示す）。
 */
export function createNumberTouchGame(opts: {
  title: string;
  difficulty: Difficulty;
  startLabel?: string;
  /** スタートボタンの上に出す説明（2 人対戦の交代画面など） */
  intro?: Node | string;
  /** 誰の番か（2 人対戦用。メッセージに出す） */
  who?: string;
  seed?: number;
  /** 途中から 続ける（アプリが閉じられる前の状態） */
  resume?: unknown;
  onQuit: () => void;
  onFinish: (outcome: NumberTouchOutcome) => void;
}): GameShell {
  const cellCount = cellCountOf(opts.difficulty);
  // 2 人対戦（who あり）は 続きからには しない
  const resumed = opts.who ? null : readSnapshot(opts.resume, cellCount);
  let state: NumberTouchState = createNumberTouch(createRng(opts.seed ?? randomSeed()), cellCount);
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'next', label: 'つぎ' },
      { key: 'time', label: 'タイム', wide: true },
      { key: 'miss', label: 'ミス' },
    ],
    onQuit: opts.onQuit,
    onTap: (index) => onTap(index),
  });
  const { board, scope } = shell;
  if (!opts.who) shell.setSnapshot(() => (playing ? { state, elapsedMs: scope.now() - startAt } : null));

  const showTime = (now: number) => shell.setStat('time', formatSeconds(totalTimeMs(state, now - startAt)));

  function onTap(index: number): void {
    if (!playing) return;
    const now = scope.now();
    const { state: next, result } = tapNumberTouch(state, index);
    state = next;
    switch (result) {
      case 'correct':
        board.setCell(index, { state: 'done' });
        board.pulse(index, 'tap');
        shell.setStat('next', String(state.next));
        feedback.correct();
        break;
      case 'wrong':
        board.pulse(index, 'wrong');
        shell.setStat('miss', String(state.misses));
        shell.floatText(`+${(NUMBER_TOUCH_PENALTY_MS / 1000).toFixed(1)}`);
        showTime(now);
        feedback.wrong();
        break;
      case 'cleared': {
        playing = false;
        shell.setPausable(false);
        stopLoop?.();
        board.setCell(index, { state: 'done' });
        board.setLocked(true);
        const timeMs = Math.round(totalTimeMs(state, now - startAt));
        shell.setStat('next', '—');
        shell.setStat('time', formatSeconds(timeMs));
        shell.setMessage('クリア！', 'good');
        feedback.clear();
        scope.timeout(() => opts.onFinish({ timeMs, misses: state.misses }), 900);
        break;
      }
      case 'ignored':
        break;
    }
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('next', '1');
    shell.setStat('time', formatSeconds(0));
    shell.setStat('miss', '0');
    shell.setMessage(opts.who ? `${opts.who} の ばん` : '1から じゅんばんに タッチしてね');
    if (resumed) {
      state = resumed.state;
      startAt = scope.now() - resumed.elapsedMs;
      shell.setStat('next', String(state.next));
      shell.setStat('miss', String(state.misses));
      showTime(scope.now());
    } else {
      await waitForStart(shell, opts.startLabel, opts.intro);
      await countdown(shell, COUNTDOWN_STEP_MS);
    }
    for (let i = 0; i < cellCount; i++) {
      const n = state.layout[i] ?? 0;
      board.setCell(i, { label: String(n), state: n < state.next ? 'done' : 'idle' });
    }
    shell.setMessage(opts.who ? `${opts.who} の ばん` : '');
    if (!resumed) startAt = scope.now();
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      if (playing) showTime(now);
    });
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
