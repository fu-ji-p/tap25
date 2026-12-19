import { feedback } from '../../audio';
import { DIFFICULTIES, cellCountOf, type Difficulty } from '../../config';
import {
  createLightMemory,
  lastClearedLevel,
  level,
  lightTiming,
  nextLevel,
  startInput,
  tapLightMemory,
  type LightMemoryState,
} from '../../core/lightMemory';
import { createRng, randomSeed } from '../../core/rng';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';

/** モード B（ひかりきおく） */
export function createLightMemoryGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  onQuit: () => void;
  onFinish: (level: number) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  let state: LightMemoryState = createLightMemory(rng, cellCountOf(opts.difficulty));
  let resolveInput: ((r: 'clear' | 'wrong') => void) | null = null;
  const flashTimers = new Map<number, number>();

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'level', label: 'レベル' },
      { key: 'left', label: 'のこり' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;

  /** 入力したマスを短く光らせる */
  const flash = (index: number) => {
    const prev = flashTimers.get(index);
    if (prev !== undefined) scope.clearTimeout(prev);
    board.setCell(index, { state: 'lit' });
    flashTimers.set(
      index,
      scope.timeout(() => {
        board.setCell(index, { state: 'idle' });
        flashTimers.delete(index);
      }, 180),
    );
  };

  const clearFlashes = () => {
    flashTimers.forEach((id, index) => {
      scope.clearTimeout(id);
      board.setCell(index, { state: 'idle' });
    });
    flashTimers.clear();
  };

  function onTap(index: number): void {
    const { state: next, result } = tapLightMemory(state, index);
    state = next;
    switch (result) {
      case 'correct':
        flash(index);
        feedback.correct();
        shell.setStat('left', String(state.sequence.length - state.inputIndex));
        break;
      case 'levelClear':
        board.setLocked(true);
        flash(index);
        feedback.correct();
        shell.setStat('left', '0');
        resolveInput?.('clear');
        break;
      case 'wrong':
        board.setLocked(true);
        clearFlashes();
        board.pulse(index, 'wrong');
        feedback.gameover();
        resolveInput?.('wrong');
        break;
      case 'ignored':
        break;
    }
  }

  /** 並びを順番に光らせる */
  async function playSequence(seq: readonly number[], lv: number): Promise<void> {
    const { onMs, gapMs } = lightTiming(lv);
    for (const index of seq) {
      board.setCell(index, { state: 'lit' });
      await scope.wait(onMs);
      board.setCell(index, { state: 'idle' });
      await scope.wait(gapMs);
    }
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('level', '1');
    shell.setStat('left', '—');
    shell.setMessage('ひかる じゅんばんを おぼえてね');
    await waitForStart(shell);

    for (;;) {
      const lv = level(state);
      shell.setStat('level', String(lv));
      shell.setStat('left', '—');
      shell.setMessage('よく みてね');
      board.setLocked(true);
      await scope.wait(700);
      await playSequence(state.sequence, lv);

      state = startInput(state);
      shell.setStat('left', String(state.sequence.length));
      shell.setMessage('どうぞ', 'good');
      const outcome = await new Promise<'clear' | 'wrong'>((resolve) => {
        resolveInput = resolve;
        board.setLocked(false);
      });
      resolveInput = null;

      if (outcome === 'clear') {
        shell.setMessage('せいかい！', 'good');
        await scope.wait(650);
        clearFlashes();
        state = nextLevel(state, rng);
        continue;
      }

      // ゲームオーバー：正しい並びをもう一度見せてからリザルトへ
      const record = lastClearedLevel(state);
      shell.setMessage('ざんねん！ こたえは こうだよ', 'bad');
      await scope.wait(1000);
      await playSequence(state.sequence, lv);
      await scope.wait(500);
      opts.onFinish(record);
      return;
    }
  }

  void run();
  return shell;
}
