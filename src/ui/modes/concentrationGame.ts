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
import { isBoolArray, isCount, isElapsed, isObj } from '../resume';

type Snapshot = { state: ConcentrationState; elapsedMs: number };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state) || !isElapsed(v.elapsedMs)) return null;
  const s = v.state;
  const cards = s.cards;
  if (!Array.isArray(cards) || cards.length !== cellCount || !cards.every((c) => c === null || (isCount(c) && c > 0))) return null;
  if (!isBoolArray(s.matched, cellCount) || !isCount(s.turns) || !isCount(s.pairs)) return null;
  const first = isCount(s.first) && s.first < cellCount && cards[s.first] !== null && !s.matched[s.first] ? s.first : null;
  // そろわなかった 2 枚は 裏に戻した状態から 続ける
  return {
    state: { cards: cards as (number | null)[], matched: s.matched, first, pending: null, turns: s.turns, pairs: s.pairs },
    elapsedMs: v.elapsedMs,
  };
}

/** しんけいすいじゃく：数字のペアをそろえる。てかず（2 枚めくった回数）が少ないほど良い */
export function createConcentrationGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: { turns: number; timeMs: number }) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  const resumed = readSnapshot(opts.resume, cellCount);
  let state: ConcentrationState = resumed?.state ?? createConcentration(rng, cellCount);
  let startedAt = 0;
  let playing = false;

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
  shell.setSnapshot(() => (playing ? { state, elapsedMs: scope.now() - startedAt } : null));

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
    playing = false;
    shell.setPausable(false);
    const timeMs = Math.round(scope.now() - startedAt);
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
    if (resumed) {
      state.matched.forEach((m, i) => m && paired(i));
      if (state.first !== null) faceUp(state.first);
      startedAt = scope.now() - resumed.elapsedMs;
    } else {
      await waitForStart(shell);
      startedAt = scope.now();
    }
    board.setLocked(false);
    playing = true;
    shell.setMessage(state.first !== null ? 'もう 1まい めくってね' : 'カードを めくってね');
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
