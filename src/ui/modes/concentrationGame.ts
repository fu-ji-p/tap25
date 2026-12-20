import { feedback, playSound } from '../../audio';
import { CONCENTRATION_MISMATCH_MS, DIFFICULTIES, cellCountOf, type Difficulty } from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import {
  createConcentration,
  hidePending,
  matchedPairs,
  tapConcentration,
  type ConcentrationState,
} from '../../core/concentration';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';

/** しんけいすいじゃく：数字のペアをそろえる。てかず（2 枚めくった回数）が少ないほど良い */
export function createConcentrationGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  onQuit: () => void;
  onFinish: (o: { turns: number; timeMs: number }) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  let state: ConcentrationState = createConcentration(rng, cellCount);
  let startedAt = 0;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'turns', label: 'てかず' },
      { key: 'left', label: 'のこり' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;

  const faceDown = (i: number) => board.setCell(i, { label: '', state: 'idle', ariaLabel: `カード ${i + 1} うら` });
  const faceUp = (i: number) => {
    const n = String(state.cards[i]);
    board.setCell(i, { label: n, state: 'open', ariaLabel: `カード ${i + 1} ${n}` });
  };
  const paired = (i: number) => {
    const n = String(state.cards[i]);
    board.setCell(i, { label: n, state: 'paired', ariaLabel: `カード ${i + 1} ${n} そろった` });
  };

  const updateStats = () => {
    shell.setStat('turns', String(state.turns));
    shell.setStat('left', `${state.pairs - matchedPairs(state)}くみ`);
  };

  const layout = () => {
    board.reset();
    state.cards.forEach((v, i) => {
      if (v === null) board.setCell(i, { state: 'blank', disabled: true, ariaLabel: 'つかわない マス' });
      else faceDown(i);
    });
  };

  function onTap(index: number): void {
    const { state: next, event, hidden } = tapConcentration(state, index);
    if (event.type === 'ignored') return;
    state = next;
    hidden?.forEach((i) => faceDown(i));

    switch (event.type) {
      case 'flip':
        faceUp(event.index);
        board.pulse(event.index, 'tap');
        shell.setMessage('もう 1まい めくってね');
        break;
      case 'match':
        paired(event.a);
        paired(event.b);
        board.pulse(event.b, 'tap');
        updateStats();
        if (event.cleared) {
          finish();
        } else {
          feedback.correct();
          shell.setMessage('そろった！', 'good');
        }
        break;
      case 'mismatch': {
        faceUp(event.b);
        board.pulse(event.b, 'tap');
        updateStats();
        // まちがいは よくあるので、振動はせず 音だけ
        playSound('wrong');
        shell.setMessage('ざんねん…', 'bad');
        const pending = state.pending;
        scope.timeout(() => {
          // 次のタップで すでに裏返っていたら何もしない
          if (state.pending !== pending || !pending) return;
          state = hidePending(state);
          pending.forEach((i) => faceDown(i));
          shell.setMessage('カードを めくってね');
        }, CONCENTRATION_MISMATCH_MS);
        break;
      }
    }
  }

  function finish(): void {
    const timeMs = Math.round(performance.now() - startedAt);
    board.setLocked(true);
    feedback.clear();
    shell.setMessage('ぜんぶ そろった！', 'good');
    scope.timeout(() => opts.onFinish({ turns: state.turns, timeMs }), 1000);
  }

  async function run(): Promise<void> {
    layout();
    board.setLocked(true);
    updateStats();
    shell.setMessage('おなじ かずを 2まい そろえよう');
    await waitForStart(shell);
    board.setLocked(false);
    startedAt = performance.now();
    shell.setMessage('カードを めくってね');
  }

  void run();
  return shell;
}
