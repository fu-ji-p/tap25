import { feedback } from '../../audio';
import { COUNTDOWN_STEP_MS, DIFFICULTIES, MATH_PENALTY_MS, MATH_QUESTIONS, cellCountOf, type Difficulty } from '../../config';
import {
  createMathTouch,
  currentQuestion,
  formatQuestion,
  speakQuestion,
  tapMathTouch,
  totalTimeMs,
  type MathOp,
  type MathQuestion,
  type MathTouchState,
} from '../../core/mathTouch';
import { createRng, randomSeed } from '../../core/rng';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isElapsed, isNumArray, isObj } from '../resume';

type Snapshot = { state: MathTouchState; elapsedMs: number };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state) || !isElapsed(v.elapsedMs)) return null;
  const s = v.state;
  if (s.cellCount !== cellCount || !isCount(s.index) || !isCount(s.misses)) return null;
  if (!isNumArray(s.layout, cellCount) || !Array.isArray(s.questions) || s.index >= s.questions.length) return null;
  const ops = ['+', '-', '×'];
  if (!s.questions.every((q) => isObj(q) && isCount(q.a) && isCount(q.b) && isCount(q.answer) && ops.includes(q.op as string))) return null;
  return { state: s as unknown as MathTouchState, elapsedMs: v.elapsedMs };
}


export type MathTouchOutcome = { timeMs: number; misses: number };

function exprCard(q: MathQuestion): HTMLElement {
  return h(
    'div',
    { class: 'prompt-card math-card', role: 'img', 'aria-label': speakQuestion(q) },
    h('span', { class: 'math-expr', 'aria-hidden': 'true' }, formatQuestion(q), h('span', { class: 'math-eq', text: '＝？' })),
  );
}

/** けいさんタッチ：式の答えの数字を盤面から探してタッチする。20 問のタイム */
export function createMathTouchGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: MathTouchOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  const ops = DIFFICULTIES[opts.difficulty].mathOps as readonly MathOp[];
  const resumed = readSnapshot(opts.resume, cellCount);
  let state: MathTouchState = resumed?.state ?? createMathTouch(rng, { cellCount, ops });
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'left', label: 'あと' },
      { key: 'time', label: 'タイム', wide: true },
      { key: 'miss', label: 'ミス' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => (playing ? { state, elapsedMs: scope.now() - startAt } : null));

  const fillBoard = () => state.layout.forEach((n, i) => board.setCell(i, { label: String(n), state: 'idle' }));

  const showQuestion = () => {
    const q = currentQuestion(state);
    if (!q) return;
    shell.setPrompt(exprCard(q));
    shell.setStat('left', String(MATH_QUESTIONS - state.index));
    fillBoard();
  };

  const showTime = (now: number) => shell.setStat('time', formatSeconds(totalTimeMs(state, now - startAt)));

  function onTap(index: number): void {
    if (!playing) return;
    const now = scope.now();
    const { state: next, result } = tapMathTouch(state, index, rng);
    state = next;
    switch (result) {
      case 'correct':
        feedback.correct();
        showQuestion();
        board.pulse(index, 'tap');
        break;
      case 'wrong':
        board.pulse(index, 'wrong');
        shell.setStat('miss', String(state.misses));
        shell.floatText(`+${(MATH_PENALTY_MS / 1000).toFixed(1)}`);
        showTime(now);
        feedback.wrong();
        break;
      case 'cleared': {
        playing = false;
        shell.setPausable(false);
        stopLoop?.();
        board.setLocked(true);
        const timeMs = Math.round(totalTimeMs(state, now - startAt));
        board.setCell(index, { state: 'correct' });
        shell.setStat('time', formatSeconds(timeMs));
        shell.setStat('left', '0');
        shell.setPrompt(null);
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
    shell.setStat('left', String(MATH_QUESTIONS));
    shell.setStat('time', formatSeconds(0));
    shell.setStat('miss', '0');
    shell.setMessage('しきの こたえを さがして タッチ');
    const kinds = ops.map((op) => (op === '+' ? 'たしざん' : op === '-' ? 'ひきざん' : 'かけざん')).join('・');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', {}, 'うえに でる ', h('strong', { text: 'しきの こたえ' }), 'を'),
      h('p', { text: 'ばんの なかから さがして タッチ' }),
      h('p', { class: 'math-kinds', text: `${kinds}  ${MATH_QUESTIONS}もん` }),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
      shell.setStat('miss', String(state.misses));
    } else {
      await waitForStart(shell, 'スタート', intro);
      await countdown(shell, COUNTDOWN_STEP_MS);
      startAt = scope.now();
    }
    // 遊んでいるあいだは盤面を大きく使うため、下のメッセージは消す
    shell.setMessage('');
    showQuestion();
    showTime(scope.now());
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
