import { feedback } from '../../audio';
import { DIFFICULTIES, type Difficulty } from '../../config';
import { createRng, randInt, randomSeed } from '../../core/rng';
import { shufflePuzzle, slide, solvedPuzzle, type SlidePuzzleState } from '../../core/slidePuzzle';
import { button, h } from '../dom';
import { formatClock } from '../modes';
import { PUZZLE_ARTS } from '../puzzleArt';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';

export type SlidePuzzleOutcome = { timeMs: number; moves: number };

/** スライドパズル：空きマスのとなり（同じ行・列）のタイルをタッチしてすべらせ、絵を完成させる */
export function createSlidePuzzleGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  onQuit: () => void;
  onFinish: (o: SlidePuzzleOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const size = DIFFICULTIES[opts.difficulty].size;
  const art = PUZZLE_ARTS[randInt(rng, PUZZLE_ARTS.length)] ?? PUZZLE_ARTS[0]!;
  const blankId = size * size - 1;
  let state: SlidePuzzleState = solvedPuzzle(size);
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;
  let showNumbers = true;
  let previewOpen = false;

  const shell = createGameShell({
    title: opts.title,
    size,
    stats: [
      { key: 'time', label: 'タイム', wide: true },
      { key: 'moves', label: 'てすう' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  board.el.style.setProperty('--art', `url("${art.url}")`);
  board.el.classList.add('puzzle');

  /** タイル id の絵の切り出し位置 */
  const tileVars = (id: number) => {
    const pct = (n: number) => (size > 1 ? `${(n / (size - 1)) * 100}%` : '0%');
    return { '--tx': pct(id % size), '--ty': pct(Math.floor(id / size)) };
  };

  const render = (pos: number, fillBlank = false) => {
    const id = state.tiles[pos] as number;
    if (id === blankId && !fillBlank) {
      board.setCell(pos, { label: '', state: 'hole', ariaLabel: 'あいている マス' });
      return;
    }
    const here = id === pos ? '（ただしい ばしょ）' : '';
    board.setCell(pos, {
      label: String(id + 1),
      state: 'tile',
      vars: tileVars(id),
      ariaLabel: `タイル ${id + 1}${here}`,
    });
  };
  const renderAll = () => state.tiles.forEach((_, i) => render(i));

  const updateMoves = () => shell.setStat('moves', `${state.moves}かい`);

  // 盤面の下の道具：おてほん・ばんごう
  const previewBtn = button('おてほん', () => togglePreview(), { class: 'btn btn-secondary tool', 'aria-pressed': 'false' });
  const numberBtn = button('ばんごう けす', () => toggleNumbers(), { class: 'btn btn-secondary tool', 'aria-pressed': 'true' });
  const tools = h('div', { class: 'puzzle-tools' }, previewBtn, numberBtn);

  function togglePreview(): void {
    if (!playing) return;
    previewOpen = !previewOpen;
    previewBtn.setAttribute('aria-pressed', String(previewOpen));
    previewBtn.textContent = previewOpen ? 'おてほんを とじる' : 'おてほん';
    if (previewOpen) {
      const img = h('img', { class: 'puzzle-preview', src: art.url, alt: `おてほん：${art.name}` });
      const close = button(img, () => togglePreview(), { class: 'puzzle-preview-btn', 'aria-label': 'おてほんを とじる' });
      shell.setOverlay(close);
    } else {
      shell.setOverlay(null);
    }
  }

  function toggleNumbers(): void {
    showNumbers = !showNumbers;
    board.el.classList.toggle('hide-numbers', !showNumbers);
    numberBtn.setAttribute('aria-pressed', String(showNumbers));
    numberBtn.textContent = showNumbers ? 'ばんごう けす' : 'ばんごう だす';
  }

  function onTap(index: number): void {
    if (!playing || previewOpen) return;
    const r = slide(state, index);
    if (r.moved.length === 0) return;
    state = r.state;
    render(index);
    for (const m of r.moved) {
      render(m.to);
      board.slide(m.to, m.from);
    }
    updateMoves();
    if (r.solved) finish();
  }

  function finish(): void {
    playing = false;
    stopLoop?.();
    const timeMs = Math.round(performance.now() - startAt);
    shell.setStat('time', formatClock(timeMs));
    board.setLocked(true);
    shell.setNote(null);
    // 空いていた右下にも最後のタイルを入れて、絵を完成させる
    scope.timeout(() => {
      render(blankId, true);
      board.el.classList.add('complete');
      feedback.clear();
      shell.setMessage(`かんせい！「${art.name}」`, 'good');
    }, 200);
    scope.timeout(() => {
      shell.setAction({
        label: 'けっかを みる',
        onPress: () => opts.onFinish({ timeMs, moves: state.moves }),
      });
    }, 900);
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    renderAll();
    shell.setStat('time', formatClock(0));
    updateMoves();
    shell.setMessage('この えを かんせい させよう');
    await waitForStart(shell);

    state = shufflePuzzle(rng, size);
    renderAll();
    shell.setMessage('あいた ところへ すべらせよう');
    shell.setNote(tools);
    startAt = performance.now();
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      if (playing) shell.setStat('time', formatClock(now - startAt));
    });
  }

  void run();
  return shell;
}
