import { feedback } from '../../audio';
import { DIFFICULTIES, type Difficulty } from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import { conflicts, createSudoku, isSolved, type SudokuPuzzle } from '../../core/sudoku';
import { button, h } from '../dom';
import { formatClock } from '../modes';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isElapsed, isNumArray, isObj } from '../resume';

/** かこみの 色（うすい色。四角い かこみは 2 色の いちまつ、5×5 は かこみごとに 色を かえる） */
const REGION_COLORS = ['#fbf6e9', '#d6e4fa', '#f9d6d0', '#d3eed8', '#e6d5f7', '#fff1c7'];

type Snapshot = { regions: number[]; givens: number[]; solution: number[]; entries: number[]; rewrites: number; elapsedMs: number };

function readSnapshot(v: unknown, size: number): Snapshot | null {
  const n = size * size;
  if (!isObj(v) || !isElapsed(v.elapsedMs) || !isCount(v.rewrites)) return null;
  const { regions, givens, solution, entries } = v;
  if (!isNumArray(regions, n) || !isNumArray(givens, n) || !isNumArray(solution, n) || !isNumArray(entries, n)) return null;
  if (!regions.every((r) => Number.isInteger(r) && r >= 0 && r < size)) return null;
  if (!isSolved(size, regions, solution)) return null;
  for (let i = 0; i < n; i++) {
    const g = givens[i] as number;
    const e = entries[i] as number;
    if (g !== 0 && (g !== solution[i] || e !== g)) return null;
    if (!Number.isInteger(e) || e < 0 || e > size) return null;
  }
  if (isSolved(size, regions, entries)) return null;
  return { regions, givens, solution, entries, rewrites: v.rewrites, elapsedMs: v.elapsedMs };
}

export type SudokuOutcome = { timeMs: number; rewrites: number };

/** ミニすうどく：たて・よこ・かこみに 同じ数字が 1 回ずつ。タイム */
export function createSudokuGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: SudokuOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const { size, sudokuGivens } = DIFFICULTIES[opts.difficulty];
  const n = size * size;
  const resumed = readSnapshot(opts.resume, size);
  const puzzle: SudokuPuzzle = resumed
    ? { size, regions: resumed.regions, givens: resumed.givens, solution: resumed.solution }
    : createSudoku(rng, size, sudokuGivens);
  const entries: number[] = resumed ? resumed.entries.slice() : puzzle.givens.slice();
  let rewrites = resumed?.rewrites ?? 0;
  let selected = -1;
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;

  // 四角い かこみは となりあう かこみが ちがう色に なるよう いちまつに、5×5 は かこみごとの 色
  const colorOf = (i: number): string => {
    const reg = puzzle.regions[i] as number;
    if (size === 5) return REGION_COLORS[reg] as string;
    // 4×4・6×6 とも かこみは よこに 2 こずつ ならぶ
    return REGION_COLORS[(Math.floor(reg / 2) + (reg % 2)) % 2] as string;
  };

  const shell = createGameShell({
    title: opts.title,
    size,
    stats: [
      { key: 'time', label: 'タイム', wide: true },
      { key: 'left', label: 'あと' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => select(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() =>
    playing
      ? {
          regions: [...puzzle.regions],
          givens: [...puzzle.givens],
          solution: [...puzzle.solution],
          entries: [...entries],
          rewrites,
          elapsedMs: scope.now() - startAt,
        }
      : null,
  );

  const isGiven = (i: number) => puzzle.givens[i] !== 0;

  const render = () => {
    const bad = conflicts(size, puzzle.regions, entries);
    for (let i = 0; i < n; i++) {
      const v = entries[i] as number;
      const given = isGiven(i);
      const state = given ? (bad.has(i) ? 'sd-given-bad' : 'sd-given') : v === 0 ? 'sd-empty' : bad.has(i) ? 'sd-entry-bad' : 'sd-entry';
      board.setCell(i, {
        label: v === 0 ? '' : String(v),
        state,
        vars: { '--region': colorOf(i), '--sel': i === selected ? 'var(--lit)' : 'transparent' },
        pressed: given ? null : i === selected,
        ariaLabel: `マス ${i + 1} ${v === 0 ? 'あき' : v}${given ? '（はじめから）' : ''}${bad.has(i) ? ' おなじ すうじが ある' : ''}`,
      });
    }
    shell.setStat('left', String(entries.filter((v) => v === 0).length));
    pad.forEach((b, k) => b.setAttribute('aria-pressed', String(selected >= 0 && entries[selected] === k + 1)));
  };

  function select(i: number): void {
    if (!playing) return;
    if (isGiven(i)) {
      shell.setMessage('はじめからの すうじは かえられないよ');
      return;
    }
    selected = i;
    render();
    shell.setMessage(entries[i] ? 'おなじ すうじを おすと けせるよ' : 'すうじを えらんでね');
  }

  function put(v: number): void {
    if (!playing) return;
    if (selected < 0) {
      shell.setMessage('さきに マスを えらんでね', 'bad');
      return;
    }
    const before = entries[selected] as number;
    if (before !== 0) rewrites++;
    entries[selected] = before === v ? 0 : v;
    render();
    board.pulse(selected, 'tap');
    if (isSolved(size, puzzle.regions, entries)) {
      finish();
      return;
    }
    if (conflicts(size, puzzle.regions, entries).has(selected)) {
      feedback.wrong();
      shell.setMessage('おなじ すうじが あるよ', 'bad');
    } else {
      feedback.correct();
      shell.setMessage(entries[selected] === 0 ? 'けしたよ' : '');
    }
  }

  const pad = Array.from({ length: size }, (_, k) =>
    button(String(k + 1), () => put(k + 1), { class: 'btn btn-secondary tool pad-num', 'aria-label': `${k + 1}を いれる` }),
  );
  const padRow = h('div', { class: 'puzzle-tools sudoku-pad', style: `--count:${size}` }, ...pad);

  function finish(): void {
    playing = false;
    shell.setPausable(false);
    stopLoop?.();
    selected = -1;
    render();
    const timeMs = Math.round(scope.now() - startAt);
    shell.setStat('time', formatClock(timeMs));
    board.setLocked(true);
    shell.setNote(null);
    shell.setMessage('できた！', 'good');
    feedback.clear();
    scope.timeout(() => opts.onFinish({ timeMs, rewrites }), 1000);
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('time', formatClock(resumed?.elapsedMs ?? 0));
    shell.setStat('left', String(entries.filter((v) => v === 0).length));
    shell.setMessage(`1〜${size}を いれよう`);
    const kakomi = size === 5 ? 'いろの かこみ' : 'いろの しかく';
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', { text: `あいた マスに 1〜${size}を いれよう` }),
      h('p', {}, h('strong', { text: `たて・よこ・${kakomi}` }), 'の'),
      h('p', { text: 'どこにも おなじ すうじは 1かいだけ' }),
      h('p', { class: 'math-kinds', text: 'マスを えらんでから、したの すうじを おしてね' }),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
    } else {
      await waitForStart(shell, 'スタート', intro);
      startAt = scope.now();
    }
    selected = entries.findIndex((v, i) => v === 0 && !isGiven(i));
    playing = true;
    render();
    shell.setMessage('すうじを えらんでね');
    shell.setNote(padRow);
    board.setLocked(false);
    stopLoop = scope.loop((now) => shell.setStat('time', formatClock(now - startAt)));
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
