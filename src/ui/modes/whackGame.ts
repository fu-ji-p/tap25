import { feedback } from '../../audio';
import {
  COUNTDOWN_STEP_MS,
  DIFFICULTIES,
  WHACK_END_SPEED,
  WHACK_GAP_MS,
  WHACK_GO,
  WHACK_NOGO,
  cellCountOf,
  type Difficulty,
} from '../../config';
import { createRng, randInt, randomSeed } from '../../core/rng';
import {
  averageReactionMs,
  createWhack,
  expireMole,
  goTotal,
  isFinished,
  remaining,
  score,
  showDuration,
  showMole,
  tapWhack,
  type WhackState,
} from '../../core/whack';
import { h } from '../dom';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isNum, isObj } from '../resume';

/** 途中の状態（出ていた もぐらは 続きから もう一度 出す） */
type Snapshot = { state: WhackState };

function readSnapshot(v: unknown, cellCount: number, total: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state)) return null;
  const s = v.state;
  if (s.cellCount !== cellCount || !Array.isArray(s.schedule) || s.schedule.length !== total) return null;
  const okMole = (m: unknown) => isObj(m) && isCount(m.cell) && m.cell < cellCount && (m.kind === 'go' || m.kind === 'nogo');
  if (!s.schedule.every(okMole) || !isCount(s.next) || s.next > total) return null;
  for (const k of ['hits', 'nogoTaps', 'missed', 'avoided'] as const) if (!isCount(s[k])) return null;
  if (!isNum(s.reactionTotalMs) || s.reactionTotalMs < 0) return null;
  return { state: { ...(s as unknown as WhackState), active: null } };
}

export type WhackOutcome = { score: number; hits: number; goTotal: number; nogoTaps: number; avgMs: number | null };

/** もぐらたたき（押してはダメ付き）：きいろは すばやく タッチ、あかは おさない */
export function createWhackGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: WhackOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  let state: WhackState = createWhack(rng, cellCount, WHACK_GO, WHACK_NOGO);
  const total = state.schedule.length;
  const resumed = readSnapshot(opts.resume, cellCount, total);
  if (resumed) state = resumed.state;
  const baseMs = DIFFICULTIES[opts.difficulty].whackShowMs;
  let playing = false;
  let resolveTap: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'score', label: 'とくてん' },
      { key: 'left', label: 'あと' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => {
    if (!playing) return null;
    // 出ていた もぐらは まだ 出していない ことにする（続きから もう一度 出す）
    return { state: state.active ? { ...state, active: null, next: state.next - 1 } : state };
  });

  const showStats = () => {
    shell.setStat('score', String(score(state)));
    shell.setStat('left', String(remaining(state)));
  };

  function onTap(index: number): void {
    if (!playing) return;
    const { state: next, result } = tapWhack(state, index, scope.now());
    if (result === 'ignored') return;
    state = next;
    if (result === 'hit') {
      board.setCell(index, { state: 'correct' });
      feedback.correct();
    } else {
      board.setCell(index, { state: 'wrong' });
      board.pulse(index, 'wrong');
      shell.floatText('-1');
      feedback.wrong();
    }
    scope.timeout(() => board.setCell(index, { state: 'idle' }), 220);
    showStats();
    resolveTap?.();
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('score', '0');
    shell.setStat('left', String(total));
    shell.setMessage('きいろは タッチ、あかは がまん');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', {}, h('span', { class: 'whack-sample go', 'aria-hidden': 'true', text: '●' }), h('strong', { text: 'きいろ' }), 'に ひかったら すばやく タッチ'),
      h('p', {}, h('span', { class: 'whack-sample nogo', 'aria-hidden': 'true', text: '✕' }), h('strong', { text: 'あか' }), 'に ひかったら おしちゃ ダメ'),
      h('p', { class: 'math-kinds', text: `ぜんぶで ${total}かい でるよ  あかを おすと -1てん` }),
    );
    if (resumed) {
      showStats();
    } else {
      await waitForStart(shell, 'スタート', intro);
      await countdown(shell, COUNTDOWN_STEP_MS);
    }
    shell.setMessage('');
    playing = true;
    board.setLocked(false);
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
    await scope.wait(400);

    while (!isFinished(state)) {
      const index = state.next;
      state = showMole(state, scope.now());
      const mole = state.active;
      if (!mole) break;
      board.setCell(mole.cell, { state: mole.kind === 'go' ? 'lit' : 'nogo' });
      showStats();

      let timer = 0;
      const outcome = await new Promise<'tap' | 'timeout'>((resolve) => {
        resolveTap = () => resolve('tap');
        timer = scope.timeout(() => resolve('timeout'), showDuration(baseMs, index, total, WHACK_END_SPEED));
      });
      resolveTap = null;
      scope.clearTimeout(timer);

      if (outcome === 'timeout') {
        const { state: next } = expireMole(state);
        state = next;
        board.setCell(mole.cell, { state: 'idle' });
        showStats();
      }
      await scope.wait(WHACK_GAP_MS.min + randInt(rng, WHACK_GAP_MS.max - WHACK_GAP_MS.min + 1));
    }

    playing = false;
    shell.setPausable(false);
    board.setLocked(true);
    shell.setMessage('おしまい！', 'good');
    feedback.clear();
    await scope.wait(900);
    opts.onFinish({
      score: score(state),
      hits: state.hits,
      goTotal: goTotal(state),
      nogoTaps: state.nogoTaps,
      avgMs: averageReactionMs(state),
    });
  }

  void run();
  return shell;
}
