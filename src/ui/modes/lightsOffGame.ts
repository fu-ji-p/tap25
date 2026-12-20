import { feedback } from '../../audio';
import { DIFFICULTIES, LIGHTS_HINT_PENALTY_MS, type Difficulty } from '../../config';
import { createLightsOff, hintCell, litCount, pressLight, type LightsOffState } from '../../core/lightsOff';
import { createRng, randomSeed } from '../../core/rng';
import { button, h } from '../dom';
import { formatClock } from '../modes';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isBoolArray, isCount, isElapsed, isObj } from '../resume';

type Snapshot = { initial: LightsOffState; state: LightsOffState; hints: number; elapsedMs: number };

function readLights(v: unknown, size: number): LightsOffState | null {
  if (!isObj(v) || v.size !== size || !isCount(v.moves)) return null;
  if (!isBoolArray(v.lights, size * size) || !isBoolArray(v.plan, size * size)) return null;
  return { size, lights: v.lights, plan: v.plan, moves: v.moves };
}

function readSnapshot(v: unknown, size: number): Snapshot | null {
  if (!isObj(v) || !isElapsed(v.elapsedMs) || !isCount(v.hints)) return null;
  const initial = readLights(v.initial, size);
  const state = readLights(v.state, size);
  if (!initial || !state) return null;
  return { initial, state, hints: v.hints, elapsedMs: v.elapsedMs };
}

export type LightsOffOutcome = { timeMs: number; moves: number; hints: number };

/** ひかりけし：押すと自分と上下左右が反転する。全部消せばクリア。タイム（ヒント 1 回 +10 秒） */
export function createLightsOffGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: LightsOffOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const { size, lightsPresses } = DIFFICULTIES[opts.difficulty];
  const resumed = readSnapshot(opts.resume, size);
  const initial: LightsOffState = resumed?.initial ?? createLightsOff(rng, size, lightsPresses);
  let state = resumed?.state ?? initial;
  let playing = false;
  let startAt = 0;
  let hints = resumed?.hints ?? 0;
  let stopLoop: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size,
    stats: [
      { key: 'time', label: 'タイム', wide: true },
      { key: 'left', label: 'あと' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => (playing ? { initial, state, hints, elapsedMs: scope.now() - startAt } : null));

  const elapsed = (now: number) => now - startAt + hints * LIGHTS_HINT_PENALTY_MS;

  const render = () => {
    state.lights.forEach((on, i) =>
      board.setCell(i, { label: '', state: on ? 'lit' : 'idle', ariaLabel: `マス ${i + 1} ${on ? 'ついている' : 'きえている'}` }),
    );
    shell.setStat('left', String(litCount(state)));
  };

  const hintBtn = button('ヒント', () => useHint(), { class: 'btn btn-secondary tool' });
  const resetBtn = button('はじめから', () => resetBoard(), { class: 'btn btn-secondary tool' });
  const tools = h('div', { class: 'puzzle-tools' }, hintBtn, resetBtn);

  function useHint(): void {
    if (!playing) return;
    const i = hintCell(state);
    if (i === null) return;
    hints++;
    shell.floatText(`+${LIGHTS_HINT_PENALTY_MS / 1000}`);
    board.pulse(i, 'hint');
    shell.setMessage('わくの マスを おそう');
  }

  function resetBoard(): void {
    if (!playing) return;
    // 手数は数えたまま、盤面だけ最初の問題に戻す
    state = { ...initial, moves: state.moves };
    render();
    shell.setMessage('はじめに もどしたよ');
  }

  function onTap(index: number): void {
    if (!playing) return;
    const r = pressLight(state, index);
    if (!r.moved) return;
    state = r.state;
    render();
    board.pulse(index, 'tap');
    shell.setMessage('');
    if (r.cleared) finish();
  }

  function finish(): void {
    playing = false;
    shell.setPausable(false);
    stopLoop?.();
    const timeMs = Math.round(elapsed(scope.now()));
    shell.setStat('time', formatClock(timeMs));
    board.setLocked(true);
    shell.setNote(null);
    shell.setMessage('ぜんぶ きえた！', 'good');
    feedback.clear();
    scope.timeout(() => opts.onFinish({ timeMs, moves: state.moves, hints }), 1000);
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('time', formatClock(0));
    shell.setStat('left', String(litCount(initial)));
    shell.setMessage('ひかりを ぜんぶ けそう');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', { text: 'マスを おすと、そのマスと' }),
      h('p', {}, h('strong', { text: 'うえ・した・ひだり・みぎ' }), 'の'),
      h('p', { text: 'ひかりが いれかわるよ' }),
      h('p', {}, h('strong', { text: 'ぜんぶ けせたら クリア' })),
      h('p', { class: 'math-kinds', text: `ヒントは 1かい +${LIGHTS_HINT_PENALTY_MS / 1000}びょう` }),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
    } else {
      await waitForStart(shell, 'スタート', intro);
      startAt = scope.now();
    }
    render();
    shell.setMessage('');
    shell.setNote(tools);
    shell.setStat('time', formatClock(elapsed(scope.now())));
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      if (playing) shell.setStat('time', formatClock(elapsed(now)));
    });
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
