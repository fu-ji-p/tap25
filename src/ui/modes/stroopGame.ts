import { feedback } from '../../audio';
import { COUNTDOWN_STEP_MS, DIFFICULTIES, STROOP_COLORS, STROOP_PENALTY_MS, STROOP_QUESTIONS, cellCountOf, type Difficulty } from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import { createStroop, currentQuestion, tapStroop, totalTimeMs, type StroopState } from '../../core/stroop';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';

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
  onQuit: () => void;
  onFinish: (o: StroopOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  let state: StroopState = createStroop(rng, { cellCount, colorCount: DIFFICULTIES[opts.difficulty].stroopColors });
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
    const now = performance.now();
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
    await waitForStart(shell, 'スタート', intro);
    shell.setPrompt(null);
    await countdown(shell, COUNTDOWN_STEP_MS);
    // 遊んでいるあいだは盤面を大きく使うため、下のメッセージは消す（ルールはスタート前に表示済み）
    shell.setMessage('');
    showQuestion();
    startAt = performance.now();
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      if (playing) showTime(now);
    });
  }

  void run();
  return shell;
}
