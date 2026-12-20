import { feedback } from '../../audio';
import { DIFFICULTIES, SHAPE_MEMORY_SHOW_MS, cellCountOf, type Difficulty } from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import {
  createShapeMemory,
  lastClearedLevel,
  nextLevel,
  selectedCount,
  startInput,
  submitShapeMemory,
  toggleCell,
  type ShapeDiff,
  type ShapeMemoryState,
} from '../../core/shapeMemory';
import { h } from '../dom';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isNumArray, isObj } from '../resume';

/** 途中の状態：いまの レベルと 光る場所（続きからは その レベルを 見せなおす） */
type Snapshot = { level: number; target: number[] };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isCount(v.level) || v.level < 1 || !isNumArray(v.target) || v.target.length < 1) return null;
  if (!v.target.every((i) => isCount(i) && i < cellCount)) return null;
  return { level: v.level, target: v.target };
}

function legend(): HTMLElement {
  const item = (cls: string, mark: string, text: string) =>
    h('li', {}, h('span', { class: `legend-swatch ${cls}`, 'aria-hidden': 'true', text: mark }), text);
  return h(
    'ul',
    { class: 'legend', 'aria-label': 'いろの いみ' },
    item('correct', '○', 'あたり'),
    item('missed', '!', 'わすれ'),
    item('extra', '✕', 'よけい'),
  );
}

/** モード C（かたちきおく） */
export function createShapeMemoryGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (level: number) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  const maxLit = DIFFICULTIES[opts.difficulty].shapeMaxLit;
  const resumed = readSnapshot(opts.resume, cellCount);
  let state: ShapeMemoryState = resumed
    ? {
        cellCount,
        maxLit,
        level: resumed.level,
        target: resumed.target,
        answer: Array<boolean>(cellCount).fill(false),
        phase: 'showing',
      }
    : createShapeMemory(rng, { cellCount, maxLit });
  let playing = false;
  let resolveSubmit: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'level', label: 'レベル' },
      { key: 'count', label: 'えらんだ', wide: true },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => (playing ? { level: state.level, target: [...state.target] } : null));

  const updateCount = () => {
    const n = selectedCount(state);
    shell.setStat('count', `${n} / ${state.target.length}`);
    shell.setAction({ label: 'できた', onPress: () => resolveSubmit?.(), disabled: n === 0 });
  };

  function onTap(index: number): void {
    if (state.phase !== 'input') return;
    state = toggleCell(state, index);
    const on = state.answer[index] === true;
    board.setCell(index, { state: on ? 'lit' : 'idle', pressed: on });
    board.pulse(index, 'tap');
    feedback.correct();
    updateCount();
  }

  const showDiff = (diff: ShapeDiff) => {
    const set = (list: readonly number[], st: 'correct' | 'missed' | 'extra', word: string) =>
      list.forEach((i) => board.setCell(i, { state: st, pressed: null, ariaLabel: `マス ${i + 1} ${word}` }));
    for (let i = 0; i < cellCount; i++) board.setCell(i, { state: 'idle', pressed: null });
    set(diff.correct, 'correct', 'あたり');
    set(diff.missed, 'missed', 'わすれ');
    set(diff.extra, 'extra', 'よけい');
  };

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('level', '1');
    shell.setStat('count', '—');
    shell.setMessage('ひかった ばしょを おぼえてね');
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    } else {
      await waitForStart(shell);
    }
    playing = true;

    for (;;) {
      board.reset();
      board.setLocked(true);
      shell.setAction(null);
      shell.setStat('level', String(state.level));
      shell.setStat('count', `0 / ${state.target.length}`);
      shell.setMessage('よく みてね');
      await scope.wait(600);

      state.target.forEach((i) => board.setCell(i, { state: 'lit' }));
      await scope.wait(SHAPE_MEMORY_SHOW_MS);
      state.target.forEach((i) => board.setCell(i, { state: 'idle' }));

      state = startInput(state);
      for (let i = 0; i < cellCount; i++) board.setCell(i, { pressed: false });
      shell.setMessage('おなじ ところを タッチ', 'good');
      board.setLocked(false);
      await new Promise<void>((resolve) => {
        resolveSubmit = resolve;
        updateCount();
      });
      resolveSubmit = null;
      board.setLocked(true);
      shell.setAction(null);

      const { state: judged, result, diff } = submitShapeMemory(state);
      state = judged;
      if (result === 'success') {
        state.target.forEach((i) => board.setCell(i, { state: 'correct', pressed: null }));
        shell.setMessage('せいかい！', 'good');
        feedback.clear();
        await scope.wait(900);
        state = nextLevel(state, rng);
        continue;
      }

      // ゲームオーバー：答え合わせを見せてからリザルトへ
      playing = false;
      shell.setPausable(false);
      feedback.gameover();
      showDiff(diff);
      shell.setMessage('ざんねん！ こたえあわせ', 'bad');
      shell.setNote(legend());
      const record = lastClearedLevel(state);
      await new Promise<void>((resolve) => {
        shell.setAction({ label: 'けっかを みる', onPress: resolve });
      });
      opts.onFinish(record);
      return;
    }
  }

  void run();
  return shell;
}
