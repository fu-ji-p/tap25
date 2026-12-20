import { feedback } from '../../audio';
import { COUNTDOWN_STEP_MS, DIFFICULTIES, ODD_KANJI_PENALTY_MS, cellCountOf, type Difficulty } from '../../config';
import { charAt, createOddKanji, currentQuestion, tapOddKanji, totalTimeMs, type OddKanjiState } from '../../core/oddKanji';
import { createRng, randomSeed } from '../../core/rng';
import { h } from '../dom';
import { formatSeconds } from '../modes';
import { countdown, createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isElapsed, isObj } from '../resume';

type Snapshot = { state: OddKanjiState; elapsedMs: number };

function readSnapshot(v: unknown, cellCount: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.state) || !isElapsed(v.elapsedMs)) return null;
  const s = v.state;
  if (s.cellCount !== cellCount || !isCount(s.index) || !isCount(s.misses)) return null;
  if (!Array.isArray(s.questions) || s.index >= s.questions.length) return null;
  const ok = (q: unknown) =>
    isObj(q) && typeof q.base === 'string' && typeof q.odd === 'string' && isCount(q.oddCell) && q.oddCell < cellCount && isCount(q.strokes);
  if (!s.questions.every(ok)) return null;
  return { state: s as unknown as OddKanjiState, elapsedMs: v.elapsedMs };
}


export type OddKanjiOutcome = { timeMs: number; misses: number };

/** まちがいさがし：同じ漢字の中から 1 つだけ ちがう漢字を探してタッチ。20 レベルのタイム */
export function createOddKanjiGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: OddKanjiOutcome) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const cellCount = cellCountOf(opts.difficulty);
  const resumed = readSnapshot(opts.resume, cellCount);
  let state: OddKanjiState = resumed?.state ?? createOddKanji(rng, cellCount);
  const total = state.questions.length;
  let playing = false;
  let startAt = 0;
  let stopLoop: (() => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: DIFFICULTIES[opts.difficulty].size,
    stats: [
      { key: 'left', label: 'あと' },
      { key: 'time', label: 'タイム', wide: true },
      { key: 'miss', label: 'ミス' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => onTap(i),
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => (playing ? { state, elapsedMs: scope.now() - startAt } : null));
  board.el.classList.add('kanji-board');

  const levelCard = (lv: number, strokes: number) =>
    h(
      'div',
      { class: 'prompt-card kanji-card', 'aria-label': `レベル ${lv}。ちがう かんじは どれ？` },
      h('span', { class: 'kanji-level', 'aria-hidden': 'true' }, `レベル ${lv}`, h('small', { text: ` ${strokes}かく` })),
      h('span', { class: 'kanji-ask', 'aria-hidden': 'true', text: 'ちがう かんじは どれ？' }),
    );

  const showQuestion = () => {
    const q = currentQuestion(state);
    if (!q) return;
    for (let i = 0; i < cellCount; i++) {
      const c = charAt(q, i);
      board.setCell(i, { label: c, state: 'kanji', ariaLabel: c });
    }
    shell.setPrompt(levelCard(state.index + 1, q.strokes));
    shell.setStat('left', String(total - state.index));
  };

  const showTime = (now: number) =>
    shell.setStat('time', formatSeconds(totalTimeMs(state, now - startAt, ODD_KANJI_PENALTY_MS)));

  function onTap(index: number): void {
    if (!playing) return;
    const now = scope.now();
    const { state: next, result } = tapOddKanji(state, index);
    state = next;
    switch (result) {
      case 'correct':
        feedback.correct();
        showQuestion();
        board.pulse(index, 'tap');
        break;
      case 'wrong':
        board.pulse(index, 'wrong');
        shell.setStat('miss', String(state.misses));
        shell.floatText(`+${(ODD_KANJI_PENALTY_MS / 1000).toFixed(1)}`);
        showTime(now);
        feedback.wrong();
        break;
      case 'cleared': {
        playing = false;
        shell.setPausable(false);
        stopLoop?.();
        board.setLocked(true);
        const timeMs = Math.round(totalTimeMs(state, now - startAt, ODD_KANJI_PENALTY_MS));
        board.setCell(index, { state: 'correct' });
        shell.setStat('time', formatSeconds(timeMs));
        shell.setStat('left', '0');
        shell.setPrompt(null);
        shell.setMessage('クリア！', 'good');
        feedback.clear();
        scope.timeout(() => opts.onFinish({ timeMs, misses: state.misses }), 900);
        break;
      }
      case 'ignored':
        break;
    }
  }

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('left', String(total));
    shell.setStat('time', formatSeconds(0));
    shell.setStat('miss', '0');
    shell.setMessage('ひとつだけ ちがう かんじを タッチ');
    const intro = h(
      'div',
      { class: 'stroop-intro' },
      h('p', { text: 'おなじ かんじの なかに' }),
      h('p', {}, h('strong', { text: 'ひとつだけ ちがう かんじ' }), 'が あるよ'),
      h('p', {}, 'みつけたら すばやく タッチ'),
      h('p', { class: 'kanji-example' }, h('span', { class: 'kanji-sample', text: '人人入人' }), ' → 入'),
      h('p', { class: 'math-kinds', text: `ぜんぶで ${total}レベル  だんだん かくすうが ふえるよ` }),
    );
    if (resumed) {
      startAt = scope.now() - resumed.elapsedMs;
      shell.setStat('miss', String(state.misses));
    } else {
      await waitForStart(shell, 'スタート', intro);
      await countdown(shell, COUNTDOWN_STEP_MS);
      startAt = scope.now();
    }
    shell.setMessage('');
    showQuestion();
    showTime(scope.now());
    playing = true;
    board.setLocked(false);
    stopLoop = scope.loop((now) => {
      if (playing) showTime(now);
    });
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    }
  }

  void run();
  return shell;
}
