import { feedback } from '../../audio';
import {
  DIFFICULTIES,
  SPOT_BLANK_MS,
  SPOT_SHOW_BASE_MS,
  SPOT_SHOW_PER_PIECE_MS,
  cellCountOf,
  type Difficulty,
} from '../../config';
import { createRng, randomSeed } from '../../core/rng';
import { isChanged, makeRound, type Pattern, type SpotBoard, type SpotRound } from '../../core/spotChange';
import { createGameShell, waitForStart, type GameShell } from '../screens/game';
import { isCount, isObj } from '../resume';

/** もようの かたちと 色（かたちが ちがうので、色が 見分けにくくても わかる） */
const PIECES = [
  { mark: '●\uFE0E', color: '#d93a3a', name: 'あかい まる' },
  { mark: '▲\uFE0E', color: '#1f6fd1', name: 'あおい さんかく' },
  { mark: '■\uFE0E', color: '#1b8f45', name: 'みどりの しかく' },
  { mark: '★\uFE0E', color: '#c98400', name: 'きいろの ほし' },
  { mark: '◆\uFE0E', color: '#8a3fd1', name: 'むらさきの ひしがた' },
] as const;

/** 途中の状態：いまの レベルの もんだい（続きからは その レベルを 見せなおす） */
type Snapshot = { level: number; before: number[]; after: number[]; changed: number; kind: SpotRound['kind'] };

const toSaved = (p: Pattern) => p.map((k) => (k === null ? -1 : k));
const fromSaved = (p: number[]) => p.map((k) => (k < 0 ? null : k));

function readSnapshot(v: unknown, board: SpotBoard): SpotRound | null {
  if (!isObj(v) || !isCount(v.level) || v.level < 1 || !isCount(v.changed) || v.changed >= board.cellCount) return null;
  if (v.kind !== 'add' && v.kind !== 'remove' && v.kind !== 'swap') return null;
  const okPattern = (p: unknown): p is number[] =>
    Array.isArray(p) &&
    p.length === board.cellCount &&
    p.every((k) => Number.isInteger(k) && (k as number) >= -1 && (k as number) < board.kinds);
  if (!okPattern(v.before) || !okPattern(v.after)) return null;
  return { level: v.level, before: fromSaved(v.before), after: fromSaved(v.after), changed: v.changed, kind: v.kind };
}

/** どこがかわった？ */
export function createSpotChangeGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (level: number) => void;
}): GameShell {
  const rng = createRng(opts.seed ?? randomSeed());
  const d = DIFFICULTIES[opts.difficulty];
  const spot: SpotBoard = { cellCount: cellCountOf(opts.difficulty), start: d.spotStart, max: d.shapeMaxLit, kinds: d.spotKinds };
  const resumed = readSnapshot(opts.resume, spot);
  let round: SpotRound = resumed ?? makeRound(rng, 1, spot);
  let playing = false;
  let answering = false;
  let resolveTap: ((index: number) => void) | null = null;

  const shell = createGameShell({
    title: opts.title,
    size: d.size,
    stats: [
      { key: 'level', label: 'レベル' },
      { key: 'count', label: 'もよう' },
    ],
    onQuit: opts.onQuit,
    onTap: (i) => {
      if (answering) resolveTap?.(i);
    },
  });
  const { board, scope } = shell;
  shell.setSnapshot(() => {
    if (!playing) return null;
    const s: Snapshot = {
      level: round.level,
      before: toSaved(round.before),
      after: toSaved(round.after),
      changed: round.changed,
      kind: round.kind,
    };
    return s;
  });

  const paint = (p: Pattern | null) => {
    for (let i = 0; i < spot.cellCount; i++) {
      const k = p?.[i] ?? null;
      const piece = k === null ? null : PIECES[k];
      board.setCell(i, {
        state: 'piece',
        label: piece ? piece.mark : '',
        vars: { '--piece': piece ? piece.color : 'transparent' },
        ariaLabel: piece ? `マス ${i + 1} ${piece.name}` : `マス ${i + 1}`,
        pressed: null,
      });
    }
  };

  /** 答え：かわった マスを 点線で かこむ（もようは そのまま 見せる） */
  const markAnswer = (index: number, state: 'correct' | 'missed' | 'wrong') => {
    board.setCell(index, { state: `piece-${state}` as const });
  };

  async function run(): Promise<void> {
    board.setLocked(true);
    shell.setStat('level', String(round.level));
    shell.setStat('count', '—');
    shell.setMessage('もようを おぼえてね');
    paint(null);
    if (resumed) {
      shell.setPausable(true);
      shell.pause();
    } else {
      await waitForStart(shell);
    }
    playing = true;

    for (;;) {
      const pieces = round.before.filter((k) => k !== null).length;
      board.setLocked(true);
      shell.setStat('level', String(round.level));
      shell.setStat('count', String(pieces));
      shell.setMessage('よく みてね');
      paint(null);
      await scope.wait(600);

      paint(round.before);
      await scope.wait(SPOT_SHOW_BASE_MS + SPOT_SHOW_PER_PIECE_MS * pieces);
      paint(null);
      shell.setMessage('…');
      await scope.wait(SPOT_BLANK_MS);

      paint(round.after);
      shell.setMessage('かわった ところを タッチ', 'good');
      board.setLocked(false);
      answering = true;
      const tapped = await new Promise<number>((resolve) => {
        resolveTap = resolve;
      });
      answering = false;
      resolveTap = null;
      board.setLocked(true);

      if (isChanged(round, tapped)) {
        markAnswer(tapped, 'correct');
        board.pulse(tapped, 'tap');
        shell.setMessage('せいかい！', 'good');
        feedback.clear();
        await scope.wait(900);
        round = makeRound(rng, round.level + 1, spot);
        continue;
      }

      // ゲームオーバー：まちがえた マスと、かわった マスを 見せてから リザルトへ
      playing = false;
      shell.setPausable(false);
      feedback.gameover();
      board.pulse(tapped, 'wrong');
      markAnswer(tapped, 'wrong');
      markAnswer(round.changed, 'missed');
      const was = round.before[round.changed];
      if (round.kind === 'remove' && was != null) {
        // きえた もようを うすく 見せる
        const piece = PIECES[was];
        if (piece)
          board.setCell(round.changed, {
            label: piece.mark,
            vars: { '--piece': piece.color, '--piece-opacity': '0.35' },
            ariaLabel: `マス ${round.changed + 1} ${piece.name}が きえた`,
          });
      }
      const hint =
        round.kind === 'add' ? 'ここに ふえたよ' : round.kind === 'remove' ? 'ここが きえたよ' : 'ここが かわったよ';
      shell.setMessage(`ざんねん！ ${hint}`, 'bad');
      const record = round.level - 1;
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
