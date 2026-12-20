import { feedback } from '../../audio';
import { DIFFICULTIES, cellCountOf, type Difficulty } from '../../config';
import {
  answerOrder,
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
import { h } from '../dom';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isNumArray, isObj } from '../resume';

/** 途中の状態：いまの レベルの 光る順番（続きからは その レベルを 見せなおす） */
type Snapshot = { sequence: number[] };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isNumArray(v.sequence) || v.sequence.length < 1) return null;
  if (!v.sequence.every((i) => isCount(i) && i < cellCount)) return null;
  return { sequence: v.sequence };
}

/** モード B（ひかりきおく）。reverse なら「ぎゃくじゅん きおく」（光った順番の逆にタッチ） */
export function createLightMemoryGame(opts: {
  title: string;
  difficulty: Difficulty;
  /** 逆の順番で答える */
  reverse?: boolean;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (level: number) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const reverse = opts.reverse === true;
  const cellCount = cellCountOf(opts.difficulty);
  const resumed = readSnapshot(opts.resume, cellCount);
  let state: LightMemoryState = resumed
    ? { cellCount, sequence: resumed.sequence, inputIndex: 0, phase: 'showing', reverse }
    : createLightMemory(rng, cellCount, reverse);
  let playing = false;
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
  shell.setSnapshot(() => (playing ? { sequence: [...state.sequence] } : null));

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
    shell.setMessage(reverse ? 'ぎゃくの じゅんばんで こたえてね' : 'ひかる じゅんばんを おぼえてね');
    const intro = reverse
      ? h(
          'div',
          { class: 'stroop-intro' },
          h('p', { text: 'ひかった じゅんばんを おぼえて' }),
          h('p', {}, h('strong', { text: 'さいごに ひかった マス' }), 'から'),
          h('p', {}, h('strong', { text: 'ぎゃくの じゅんばん' }), 'に タッチ'),
          h('p', { class: 'math-kinds', text: 'れい：A→B→C と ひかったら C→B→A' }),
        )
      : undefined;
    if (resumed) {
      // 続きから：いまの レベルを はじめから 見せなおす（「つづける」を押すまで 止めておく）
      shell.setPausable(true);
      shell.pause();
    } else {
      await waitForStart(shell, 'スタート', intro);
    }
    playing = true;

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
      shell.setMessage(reverse ? 'ぎゃくから どうぞ' : 'どうぞ', 'good');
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

      // ゲームオーバー：正しい答えの順番をもう一度見せてからリザルトへ（逆順モードは逆順で）
      playing = false;
      shell.setPausable(false);
      const record = lastClearedLevel(state);
      shell.setMessage('ざんねん！ こたえは こうだよ', 'bad');
      await scope.wait(1000);
      await playSequence(answerOrder(state), lv);
      await scope.wait(500);
      opts.onFinish(record);
      return;
    }
  }

  void run();
  return shell;
}
