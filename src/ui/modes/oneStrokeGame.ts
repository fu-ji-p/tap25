import { feedback } from '../../audio';
import { DIFFICULTIES, STROKE_ROUNDS, type Difficulty } from '../../config';
import {
  createStrokePuzzle,
  isComplete,
  isStuck,
  isValidState,
  openCount,
  startStroke,
  stepStroke,
  undoStroke,
  type StrokeState,
} from '../../core/oneStroke';
import { createRng, randomSeed } from '../../core/rng';
import { button, h } from '../dom';
import { formatClock } from '../modes';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isElapsed, isNumArray, isObj } from '../resume';

/** 途中の状態：いまの もんだいと 通った道 */
type Snapshot = { round: number; walls: number[]; start: number; path: number[]; undos: number; elapsedMs: number };

function readSnapshot(v: unknown, size: number): Snapshot | null {
  if (!isObj(v) || !isCount(v.round) || v.round < 1 || v.round > STROKE_ROUNDS) return null;
  if (!isNumArray(v.walls) || !isCount(v.start) || !isNumArray(v.path) || !isCount(v.undos) || !isElapsed(v.elapsedMs)) return null;
  const s: StrokeState = { size, walls: v.walls, start: v.start, path: v.path };
  if (!isValidState(s) || isComplete(s)) return null;
  return { round: v.round, walls: v.walls, start: v.start, path: v.path, undos: v.undos, elapsedMs: v.elapsedMs };
}

export type OneStrokeOutcome = { timeMs: number; undos: number };

const SVG_NS = 'http://www.w3.org/2000/svg';

/** いっぴつがき：かべ以外の 全マスを 1 回ずつ 通る道を なぞる。STROKE_ROUNDS 問の タイム */
export function createOneStrokeGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: OneStrokeOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const { size, strokeWalls } = DIFFICULTIES[opts.difficulty];
  const resumed = readSnapshot(opts.resume, size);
  const newPuzzle = () => startStroke(createStrokePuzzle(rng, size, strokeWalls));
  let state: StrokeState = resumed
    ? { size, walls: resumed.walls, start: resumed.start, path: resumed.path }
    : newPuzzle();
  let round = resumed?.round ?? 1;
  let undos = resumed?.undos ?? 0;
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size,
    stats: [
      { key: 'round', label: 'もん' },
      { key: 'time', label: 'タイム', wide: true },
      { key: 'left', label: 'あと' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => select(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() =>
    playing
      ? { round, walls: [...state.walls], start: state.start, path: [...state.path], undos, elapsedMs: scope.now() - startAt }
      : null,
  );

  // 道の線（マスの まん中を むすぶ）。盤面の上に 重ね、タッチは 下の マスへ 通す
  const line = document.createElementNS(SVG_NS, 'polyline');
  line.setAttribute('class', 'stroke-line');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'stroke-svg');
  svg.setAttribute('viewBox', '0 0 1 1');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(line);
  // マスの まん中の いち（盤面の すきまは 一辺の 11% を size でわった ぶん。CSS の .board と そろえる）
  const gap = 0.11 / size;
  const pitch = (1 + gap) / size;
  const center = (k: number) => k * pitch + (pitch - gap) / 2;
  const point = (i: number) => `${center(i % size).toFixed(4)},${center(Math.floor(i / size)).toFixed(4)}`;

  const render = () => {
    const head = state.path[state.path.length - 1] as number;
    const order = new Map(state.path.map((i, k) => [i, k]));
    for (let i = 0; i < size * size; i++) {
      if (state.walls.includes(i)) {
        board.setCell(i, { label: '', state: 'wall', disabled: true, ariaLabel: `マス ${i + 1} かべ` });
        continue;
      }
      const k = order.get(i);
      const isStart = i === state.start;
      board.setCell(i, {
        label: isStart ? '★' : '',
        state: i === head ? 'trail-head' : k !== undefined ? 'trail' : 'idle',
        disabled: false,
        ariaLabel: `マス ${i + 1}${isStart ? ' スタート' : ''}${k !== undefined ? ` ${k + 1}ばんめ` : ''}`,
      });
    }
    line.setAttribute('points', state.path.map(point).join(' '));
    shell.setStat('left', String(openCount(state) - state.path.length));
  };

  const elapsed = (now: number) => now - startAt;

  function select(index: number): void {
    if (!playing) return;
    const r = stepStroke(state, index);
    if (r.move.kind === 'ignored') return;
    if (r.move.kind === 'far') {
      board.pulse(index, 'wrong');
      shell.setMessage('となりの マスへ すすんでね', 'bad');
      return;
    }
    state = r.state;
    if (r.move.kind === 'back') undos++;
    render();
    afterMove();
  }

  function afterMove(): void {
    if (isComplete(state)) {
      void solved();
      return;
    }
    if (isStuck(state)) {
      feedback.wrong();
      shell.setMessage('いきどまり！ とおった マスを おして もどろう', 'bad');
    } else {
      shell.setMessage('');
    }
  }

  // なぞる：指を すべらせた先の マスを えらぶ（となりへ すすむ／ひとつ前へ もどる）
  let dragging = false;
  let lastDrag = -1;
  const cellAt = (x: number, y: number): number => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('button.cell');
    return el && board.el.contains(el) ? Number(el.dataset.index) : -1;
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    lastDrag = cellAt(e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging || !playing || scope.paused) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === lastDrag) return;
    lastDrag = i;
    const prev = state.path[state.path.length - 2];
    // なぞりでは となりへ すすむか、ひとつ前へ もどる だけ（遠くの マスに ふれても とばない）
    if (i === prev) {
      state = undoStroke(state);
      undos++;
    } else if (!state.path.includes(i) && !state.walls.includes(i) && stepStroke(state, i).move.kind === 'extend') {
      state = stepStroke(state, i).state;
    } else return;
    render();
    afterMove();
  };
  const onUp = () => {
    dragging = false;
  };
  board.el.addEventListener('pointerdown', onDown);
  board.el.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  scope.onDispose(() => {
    board.el.removeEventListener('pointerdown', onDown);
    board.el.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  });

  const undoBtn = button('1つ もどす', () => {
    if (!playing || state.path.length < 2) return;
    state = undoStroke(state);
    undos++;
    render();
    afterMove();
  }, { class: 'btn btn-secondary tool' });
  const resetBtn = button('はじめから', () => {
    if (!playing || state.path.length < 2) return;
    state = startStroke(state);
    undos++;
    render();
    shell.setMessage('スタートに もどったよ');
  }, { class: 'btn btn-secondary tool' });
  const tools = h('div', { class: 'puzzle-tools' }, undoBtn, resetBtn);

  async function solved(): Promise<void> {
    playing = false;
    board.setLocked(true);
    feedback.clear();
    if (round >= STROKE_ROUNDS) {
      shell.setPausable(false);
      stopLoop?.();
      const timeMs = Math.round(elapsed(scope.now()));
      shell.setStat('time', formatClock(timeMs));
      shell.setNote(null);
      shell.setMessage('ぜんぶ できた！', 'good');
      scope.timeout(() => opts.onFinish({ timeMs, undos }), 1000);
      return;
    }
    shell.setMessage('できた！', 'good');
    await scope.wait(900);
    round++;
    state = newPuzzle();
    board.reset();
    shell.setStat('round', `${round}/${STROKE_ROUNDS}`);
    render();
    shell.setMessage('つぎの もんだい');
    playing = true;
    board.setLocked(false);
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    board.el.parentElement?.append(svg);
    shell.setStat('round', `${round}/${STROKE_ROUNDS}`);
    shell.setStat('time', formatClock(resumed?.elapsedMs ?? 0));
    shell.setStat('left', String(openCount(state) - 1));
    shell.setMessage('ぜんぶの マスを 1かいずつ とおろう');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', {}, h('strong', { text: '★' }), 'から スタート'),
      h('p', { text: 'となりの マスへ なぞって すすもう' }),
      h('p', {}, h('strong', { text: 'ぜんぶの マスを 1かいずつ' }), ' とおれたら クリア'),
      h('p', { class: 'math-kinds', text: `とおった マスを おすと そこまで もどれるよ（${STROKE_ROUNDS}もん）` }),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
    } else {
      await waitForStart(shell, 'スタート', intro);
      startAt = scope.now();
    }
    render();
    shell.setMessage(resumed ? '' : '★から なぞってね');
    shell.setNote(tools);
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      shell.setStat('time', formatClock(elapsed(now)));
    });
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
