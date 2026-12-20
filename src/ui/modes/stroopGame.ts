import { feedback } from '../../audio';
import { COUNTDOWN_STEP_MS, DIFFICULTIES, STROOP_COLORS, STROOP_PENALTY_MS, STROOP_QUESTIONS, cellCountOf, type Difficulty } from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import { createStroop, currentQuestion, tapStroop, totalTimeMs, type StroopState } from '../../core/stroop';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isElapsed, isNumArray, isObj } from '../resume';

type Snapshot = { state: StroopState; elapsedMs: number };

function readSnapshot(v: unknown, cellCount: number, colorCount: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state) || !isElapsed(v.elapsedMs)) return null;
  const s = v.state;
  if (s.cellCount !== cellCount || s.colorCount !== colorCount || !isCount(s.index) || !isCount(s.misses)) return null;
  if (!isNumArray(s.layout, cellCount) || !Array.isArray(s.questions) || s.index >= s.questions.length) return null;
  if (!s.questions.every((q) => isObj(q) && isCount(q.word) && isCount(q.ink) && q.word < colorCount && q.ink < colorCount)) return null;
  return { state: s as unknown as StroopState, elapsedMs: v.elapsedMs };
}


export type StroopOutcome = { timeMs: number; misses: number };

const colorOf = (i: number) => STROOP_COLORS[i] ?? STROOP_COLORS[0];

/** 色の名前を、指定した色の文字で書いたカード */
function wordCard(word: number, ink: number, opts: { small?: boolean } = {}): HTMLElement {
  const name = colorOf(word).name;
  return h(
    'div',
    { class: `prompt-card stroop-card${opts.small ? ' small' : ''}`, 'aria-label': `「${name}」という もじ。もじの いろは ${colorOf(ink).name}` },
    h('span', { class: 'stroop-word', style: `color:${colorOf(ink).hex}`, 'aria-hidden': 'true', text: name }),
  );
}

/** いろよみ（ストループ）：文字の意味ではなく、文字の色と同じ色のマスをタッチする。20 問のタイム */
export function createStroopGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: StroopOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  const colorCount = DIFFICULTIES[opts.difficulty].stroopColors;
  const resumed = readSnapshot(opts.resume, cellCount, colorCount);
  let state: StroopState = resumed?.state ?? createStroop(rng, { cellCount, colorCount });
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

  const paintBoard = () => {
    state.layout.forEach((c, i) => {
      const color = colorOf(c);
      board.setCell(i, { label: '', state: 'paint', vars: { '--paint': color.hex }, ariaLabel: `${color.name}の マス` });
    });
  };

  const showQuestion = () => {
    const q = currentQuestion(state);
    if (!q) return;
    shell.setPrompt(wordCard(q.word, q.ink));
    shell.setStat('left', String(STROOP_QUESTIONS - state.index));
    paintBoard();
  };

  const showTime = (now: number) => shell.setStat('time', formatSeconds(totalTimeMs(state, now - startAt)));

  function onTap(index: number): void {
    if (!playing) return;
    const now = scope.now();
    const { state: next, result } = tapStroop(state, index, rng);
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
        shell.floatText(`+${(STROOP_PENALTY_MS / 1000).toFixed(1)}`);
        showTime(now);
        feedback.wrong();
        break;
      case 'cleared': {
        playing = false;
        shell.setPausable(false);
        stopLoop?.();
        board.setLocked(true);
        const timeMs = Math.round(totalTimeMs(state, now - startAt));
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
    paintBoard();
    shell.setStat('left', String(STROOP_QUESTIONS));
    shell.setStat('time', formatSeconds(0));
    shell.setStat('miss', '0');
    // れい：あおい いろで かいた「あか」→ あおの マスが せいかい
    shell.setPrompt(wordCard(0, 1));
    shell.setMessage('もじの「いろ」の マスを タッチ');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', { text: 'もじの いみ では なく' }),
      h('p', {}, h('strong', { text: 'もじの「いろ」' }), 'と おなじ いろの マスを タッチ'),
      h(
        'p',
        { class: 'stroop-example' },
        'れい：うえの ',
        wordCard(0, 1, { small: true }),
        ' なら ',
        h('span', { class: 'stroop-chip', style: `background:${colorOf(1).hex}`, 'aria-hidden': 'true' }),
        h('strong', { text: 'あお' }),
      ),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
      shell.setStat('miss', String(state.misses));
    } else {
      await waitForStart(shell, 'スタート', intro);
      shell.setPrompt(null);
      await countdown(shell, COUNTDOWN_STEP_MS);
      startAt = scope.now();
    }
    // 遊んでいるあいだは盤面を大きく使うため、下のメッセージは消す（ルールはスタート前に表示済み）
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
