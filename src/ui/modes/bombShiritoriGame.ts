import { feedback } from '../../audio';
import { DIFFICULTIES, SHIRITORI_NAME_MAX, SHIRITORI_PLAYERS, type Difficulty } from '../../config';
import {
  checkWord,
  createBombBoard,
  createShiritori,
  ngMessage,
  pathToGrid,
  placeWord,
  remainingCells,
  type ShiritoriState,
  type WordCheck,
} from '../../core/bombShiritori';
import { createRng, randomSeed } from '../../core/rng';
import { candidatesFrom, cleanTranscript, type Candidate } from '../../core/speechToKana';
import type { CellState } from '../../types';
import { confirmDialog } from '../dialog';
import { button, h } from '../dom';
import { formatClock } from '../modes';
import { createGameShell, type GameShell } from '../screens/game';
import { loadShiritoriDict, type ShiritoriDict } from '../shiritoriDict';
import { createListener, speechAvailable, speechErrorInfo, type Listener } from '../speech';
import { isBoolArray, isCount, isElapsed, isObj } from '../resume';

/** メッセージで見せる ことばの 文字数の上限（「〇〇と きこえたけど」など） */
const HEARD_MAX = 10;
/** 長い ことばは メッセージが あふれないよう 縮める */
const shorten = (t: string): string => (t.length > HEARD_MAX ? `${t.slice(0, HEARD_MAX)}…` : t);

export type ShiritoriOutcome = {
  outcome: 'clear' | 'timeup' | 'giveup';
  timeMs: number;
  words: { word: string; player?: number }[];
  rewrites: number;
  players: string[] | null;
};

type Setup = { group: boolean; names: string[] };

/** 途中の状態（アプリが閉じられても 続きから遊べるよう保存する） */
type Snapshot = {
  board: ShiritoriState['board'];
  words: { word: string; from: number; to: number; player?: number }[];
  filled: number;
  nextChar: string;
  used: string[];
  players: string[] | null;
  turn: number;
  rewrites: number;
  elapsedMs: number;
};

function readSnapshot(v: unknown, side: number, limitMs: number): Snapshot | null {
  if (!isObj(v) || !isObj(v.board) || !isElapsed(v.elapsedMs) || v.elapsedMs >= limitMs) return null;
  const b = v.board;
  const n = side * side;
  if (b.side !== side || b.cellCount !== n || !isBoolArray(b.bombs, n) || typeof b.startChar !== 'string') return null;
  if (!isCount(v.filled) || v.filled >= n || typeof v.nextChar !== 'string' || !isCount(v.turn) || !isCount(v.rewrites)) return null;
  if (!Array.isArray(v.used) || !v.used.every((w) => typeof w === 'string')) return null;
  const okWord = (w: unknown) =>
    isObj(w) && typeof w.word === 'string' && isCount(w.from) && isCount(w.to) && w.to < n && (w.player === undefined || isCount(w.player));
  if (!Array.isArray(v.words) || !v.words.every(okWord)) return null;
  const players = v.players === null ? null : Array.isArray(v.players) && v.players.every((p) => typeof p === 'string') ? v.players : undefined;
  if (players === undefined || (players && (players.length < 2 || v.turn >= players.length))) return null;
  return {
    board: { side, cellCount: n, bombs: b.bombs, startChar: b.startChar },
    words: v.words as Snapshot['words'],
    filled: v.filled,
    nextChar: v.nextChar,
    used: v.used as string[],
    players: players as string[] | null,
    turn: v.turn,
    rewrites: v.rewrites,
    elapsedMs: v.elapsedMs,
  };
}

/** 「もういちど」のときに 前回の人数・名前を出す */
let lastSetup: Setup | null = null;

/**
 * ばくだんしりとり：しりとりの単語で一本道のマスを埋め、ゴールに ぴったり止まればクリア。
 * 入力は音声（使えない端末だけ ひらがなキーボード）。ひとりで（タイムを記録）と みんなで（1 台を回して協力）。
 */
export function createBombShiritoriGame(opts: {
  title: string;
  difficulty: Difficulty;
  seed?: number;
  resume?: unknown;
  onQuit: () => void;
  onFinish: (o: ShiritoriOutcome) => void;
}): GameShell {
  const cfg = DIFFICULTIES[opts.difficulty];
  const side = cfg.size;
  const limitMs = cfg.shiritoriTimeMs;
  const resumed = readSnapshot(opts.resume, side, limitMs);

  const shell = createGameShell({
    title: opts.title,
    size: side,
    stats: [
      { key: 'time', label: 'のこり', wide: true },
      { key: 'left', label: 'マス' },
      { key: 'next', label: 'つぎ' },
    ],
    onQuit: opts.onQuit,
    onTap: () => undefined,
  });
  const { board, scope } = shell;
  board.el.classList.add('shiritori-board');
  board.setLocked(true);

  let dict: ShiritoriDict | null = null;
  let state: ShiritoriState | null = null;
  let players: string[] | null = null;
  let turn = 0;
  let rewrites = 0;
  let startAt = 0;
  let finished = false;
  let started = false;
  let stopTimer: (() => void) | null = null;

  /** ready: マイク待ち / listening: 聞き取り中 / choosing: 候補えらび / preview: きめる？ / groupOk: みんなで OK？ */
  let phase: 'ready' | 'listening' | 'choosing' | 'preview' | 'groupOk' = 'ready';
  let preview: WordCheck | null = null;
  let choices: Candidate[] = [];
  let pendingWord: string | null = null;
  let silentFails = 0;
  /** 聞き取り中に マイクが 音を拾い始めたか（それまでは「じゅんびちゅう」） */
  let micReady = false;

  let listener: Listener | null = speechAvailable() ? createListener() : null;
  let keyboard = listener === null;
  /** 文字入力欄に 打ちかけの ことば（画面を作り直しても 消さない） */
  let draft = '';
  /** さいごに 文字で 入れたか（それなら 次も 入力欄に カーソルを置く） */
  let preferTyping = false;
  scope.onDispose(() => listener?.abort());
  // 一時停止したら 聞き取りは やめる
  shell.onPauseChange((paused) => {
    if (paused) listener?.abort();
  });
  shell.setSnapshot(() =>
    started && !finished && state
      ? {
          board: state.board,
          words: state.words.map((w) => ({ ...w })),
          filled: state.filled,
          nextChar: state.nextChar,
          used: [...state.used],
          players,
          turn,
          rewrites,
          elapsedMs: scope.now() - startAt,
        }
      : null,
  );

  /* ===== 表示 ===== */

  const interimEl = h('span', { class: 'shiritori-interim' });
  const turnEl = h('span', { class: 'shiritori-turn' });

  const paint = () => {
    if (!state) return;
    const n = state.board.cellCount;
    const chars: (string | null)[] = Array<string | null>(n).fill(null);
    const wordOf: number[] = Array<number>(n).fill(-1);
    const joint: boolean[] = Array<boolean>(n).fill(false);
    state.words.forEach((w, wi) => {
      for (let k = w.from; k <= w.to; k++) {
        // つながる文字のマスは 前の単語の文字のまま（「きしゃ」→「やま」なら「ゃ」）
        if (chars[k] !== null) {
          joint[k] = true;
          continue;
        }
        chars[k] = w.word[k - w.from] ?? '';
        wordOf[k] = wi;
      }
    });
    for (let k = 0; k < n; k++) {
      const bomb = state.board.bombs[k] === true;
      const goal = k === n - 1;
      const mark = bomb ? '💣' : goal ? '🏁' : '';
      let ch = chars[k];
      let st: CellState;
      const wi = wordOf[k] ?? -1;
      if (joint[k]) st = 'word-joint';
      else if (wi >= 0) st = wi % 2 === 0 ? 'word-a' : 'word-b';
      else st = bomb ? 'bomb' : goal ? 'goal' : 'idle';
      if (preview && k >= preview.from && k <= Math.min(preview.to, n - 1)) {
        // つながる文字のマス（もう うまっている）は 文字を変えずに 枠だけ つける
        if (ch === null) ch = preview.word[k - preview.from] ?? '';
        const end = k === preview.to;
        if (preview.ok) st = end ? 'preview-end' : 'preview';
        else st = preview.reason === 'overGoal' || end ? 'preview-bad' : 'preview';
      }
      // うまっていない ばくだん・ゴールは 印を大きく、うまったら 角に小さく
      const label = ch ?? mark;
      const badge = ch !== null ? mark : '';
      const desc = `${k + 1}ばんめ${bomb ? ' ばくだん' : ''}${goal ? ' ゴール' : ''}${ch ? `「${ch}」` : ''}`;
      board.setCell(pathToGrid(side, k), {
        label,
        state: st,
        ariaLabel: desc,
        vars: { '--num': `"${k + 1}"`, '--badge': badge ? `"${badge}"` : '""' },
      });
    }
  };

  const showStats = () => {
    if (!state) return;
    shell.setStat('left', String(remainingCells(state)));
    shell.setStat('next', state.nextChar);
  };

  const setInterim = (text: string) => {
    interimEl.textContent = text || (state ? `「${state.nextChar}」から はじまる ことば` : '');
    interimEl.classList.toggle('is-interim', text !== '');
  };

  const renderPrompt = () => {
    turnEl.replaceChildren();
    if (players) turnEl.append('いまの ばん：', h('strong', { text: players[turn] ?? '' }));
    setInterim('');
    shell.setPrompt(h('div', { class: 'prompt-card shiritori-card' }, players ? turnEl : null, interimEl));
  };

  const row = (...items: Node[]) => h('div', { class: 'shiritori-row' }, ...items);

  const micButton = () => {
    const listening = phase === 'listening';
    const icon = !listening ? '🎤' : micReady ? '◉' : '…';
    const label = !listening ? 'はなす' : micReady ? 'どうぞ！' : 'まってね';
    return button(
      h(
        'span',
        { class: 'mic-body' },
        h('span', { class: 'mic-icon', 'aria-hidden': 'true', text: icon }),
        h('span', { class: 'mic-label', text: label }),
      ),
      () => listen(),
      {
        class: `mic-btn${listening ? ' listening' : ''}${listening && micReady ? ' ready' : ''}`,
        'aria-label': listening ? 'ききとりを やめる' : 'マイクで はなす',
      },
    );
  };

  const keyboardForm = () => {
    const input = h('input', {
      type: 'text',
      class: 'shiritori-input',
      lang: 'ja',
      placeholder: keyboard ? 'ひらがなで いれてね' : 'ひらがなでも OK',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': 'ことば',
    });
    input.value = draft;
    input.addEventListener('input', () => {
      draft = input.value;
    });
    const form = h('form', { class: 'shiritori-form' }, input, h('button', { type: 'submit', class: 'btn btn-primary' }, 'おくる'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      input.value = '';
      draft = '';
      preferTyping = true;
      // 聞き取り中に 文字で 送ったら、聞き取りは やめる
      if (phase === 'listening') listener?.abort();
      // 漢字で入れても、辞書の「表記 → 読み」で ひらがなに直す（読めなければ ひらがなを お願いする）
      handleAlternatives([v], true);
    });
    return form;
  };

  /** 開発時だけ：音声のかわりに文字を送る（「、」で区切ると複数の候補） */
  const devForm = () => {
    const input = h('input', { type: 'text', class: 'shiritori-input dev', placeholder: 'テスト：きこえた ことば（、で くぎる）' });
    const form = h('form', { class: 'shiritori-form dev' }, input, h('button', { type: 'submit', class: 'btn btn-quiet' }, 'おくる'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v || phase === 'listening') return;
      input.value = '';
      preview = null;
      paint();
      handleAlternatives(v.split(/[,、]/).map((x) => x.trim()).filter(Boolean), false);
    });
    return form;
  };

  const renderControls = (focusInput = false) => {
    if (finished || !state) {
      shell.setNote(null);
      return;
    }
    const parts: Node[] = [];
    const redo = () => button('いいなおす', () => retry(), { class: 'btn btn-secondary' });
    if (phase === 'choosing') {
      parts.push(
        h(
          'div',
          { class: 'shiritori-choices' },
          ...choices.map((c) => button(c.word, () => c.check.ok && showPreview(c.check), { class: 'btn btn-secondary choice' })),
        ),
        row(redo()),
      );
    } else if (phase === 'preview') {
      parts.push(row(button('きめる', () => decide(), { class: 'btn btn-primary' }), redo()));
    } else if (phase === 'groupOk') {
      parts.push(row(button('みんなで OK', () => groupOk(), { class: 'btn btn-primary' }), redo()));
    }
    const giveUpBtn = button('あきらめる', () => void giveUp(), { class: 'btn btn-quiet giveup' });
    if (phase === 'ready' || phase === 'listening') {
      // マイク（または入力欄）の となりに「あきらめる」を置いて 1 行にする。
      // マイクが つかえるときも、その下に 文字の入力欄を いつも出す（ゆびでも 入れられる）
      parts.push(
        ...(keyboard ? [h('div', { class: 'shiritori-row stack' }, keyboardForm(), giveUpBtn)] : [row(micButton(), giveUpBtn), keyboardForm()]),
      );
    } else {
      parts.push(row(giveUpBtn));
    }
    if (import.meta.env.DEV) parts.push(devForm());
    // 打っている途中に 画面が作り直されても、カーソルを 入力欄に残す
    const active = document.activeElement;
    const wasTyping = active instanceof HTMLInputElement && active.matches('.shiritori-input:not(.dev)');
    shell.setNote(h('div', { class: 'shiritori-controls' }, ...parts));
    if (focusInput || wasTyping) shell.el.querySelector<HTMLInputElement>('.shiritori-input:not(.dev)')?.focus({ preventScroll: true });
  };

  /* ===== 入力 ===== */

  const switchToKeyboard = (message: string) => {
    keyboard = true;
    listener?.abort();
    listener = null;
    phase = 'ready';
    shell.setMessage(message, 'bad');
    renderControls();
  };

  function listen(): void {
    if (finished || !listener) return;
    if (phase === 'listening') {
      listener.abort();
      return;
    }
    if (phase !== 'ready') return;
    preferTyping = false;
    preview = null;
    paint();
    micReady = false;
    const started = listener.start({
      onReady: () => {
        if (finished || phase !== 'listening') return;
        micReady = true;
        shell.setMessage('どうぞ！ ことばを いってね', 'good');
        renderControls();
      },
      onInterim: (t) => setInterim(t),
      onDone: (alts, error) => {
        phase = 'ready';
        setInterim('');
        if (finished) return;
        if (alts.length > 0) {
          silentFails = 0;
          handleAlternatives(alts, false);
          return;
        }
        if (error && error !== 'aborted') {
          const info = speechErrorInfo(error);
          if (error === 'timeout') silentFails++;
          if (info.keyboard) return switchToKeyboard(info.message);
          if (silentFails >= 2) return switchToKeyboard('こえが とどいて いないみたい。もじで いれてね');
          shell.setMessage(info.message, 'bad');
        } else if (error === 'aborted') {
          shell.setMessage('');
        } else {
          // 結果もエラーもないまま終わった（何も聞こえなかった）
          shell.setMessage('ききとれなかったよ。もういちど いってね', 'bad');
        }
        renderControls();
      },
    });
    if (!started) return switchToKeyboard('マイクが つかえないよ。もじで いれてね');
    phase = 'listening';
    shell.setMessage('マイクの じゅんびちゅう… まってね');
    renderControls();
  }

  /** 聞き取った結果（または入力した文字）を 読みに直して、置けるか調べる */
  function handleAlternatives(alts: string[], typed: boolean): void {
    if (!state || !dict || finished) return;
    const s = state;
    const d = dict;
    // 声のときは「えっと うさぎ」のような結果からも 単語を拾い出す
    const list = candidatesFrom(
      alts,
      d.surface,
      (w) => checkWord(s, w, d.words),
      typed ? undefined : (w) => d.words.has(w),
    );
    const ok = list.filter((c) => c.check.ok);
    const first = ok[0];
    if (ok.length === 1 && first?.check.ok) {
      showPreview(first.check);
    } else if (ok.length > 1) {
      phase = 'choosing';
      choices = ok;
      shell.setMessage('どれかな？ えらんでね');
      renderControls();
    } else if (list[0]) {
      reject(list[0]);
    } else {
      const heard = cleanTranscript(alts[0] ?? '');
      shell.setMessage(
        typed
          ? heard
            ? `「${shorten(heard)}」は よめなかったよ。ひらがなで いれてね`
            : 'ひらがなで いれてね'
          : heard
            ? `「${shorten(heard)}」と きこえたけど、よめなかったよ。もういちど いってね`
            : 'ききとれなかったよ。もういちど いってね',
        'bad',
      );
      phase = 'ready';
      renderControls(typed);
    }
  }

  function showPreview(check: WordCheck & { ok: true }): void {
    preview = check;
    phase = 'preview';
    paint();
    shell.setMessage(`「${check.word}」で いい？`, 'good');
    renderControls();
  }

  function reject(c: Candidate): void {
    if (!state || c.check.ok) return;
    rewrites++;
    const { reason } = c.check;
    if (reason === 'bomb' || reason === 'overGoal') {
      preview = c.check;
      paint();
    }
    shell.setMessage(ngMessage(reason, shorten(c.word), state.nextChar), 'bad');
    if (reason === 'bomb') {
      feedback.bomb();
      board.pulse(pathToGrid(side, c.check.to), 'wrong');
    } else {
      feedback.wrong();
    }
    if (players && reason === 'notInDict') {
      phase = 'groupOk';
      pendingWord = c.word;
    } else {
      phase = 'ready';
    }
    renderControls(keyboard || preferTyping);
  }

  function retry(): void {
    rewrites++;
    preview = null;
    choices = [];
    phase = 'ready';
    paint();
    shell.setMessage('');
    renderControls(keyboard || preferTyping);
  }

  function groupOk(): void {
    if (!state || !dict || !pendingWord) return;
    const c = checkWord(state, pendingWord, dict.words, { allowUnknown: true });
    pendingWord = null;
    if (c.ok) showPreview(c);
  }

  function decide(): void {
    if (!state || !preview?.ok || finished) return;
    state = placeWord(state, preview, players ? turn : undefined);
    preview = null;
    choices = [];
    feedback.correct();
    paint();
    showStats();
    if (state.cleared) return finish('clear');
    if (players) turn = (turn + 1) % players.length;
    phase = 'ready';
    shell.setMessage('');
    renderPrompt();
    renderControls(keyboard || preferTyping);
  }

  async function giveUp(): Promise<void> {
    if (finished) return;
    listener?.abort();
    const yes = await confirmDialog({ title: 'あきらめますか？', yes: 'あきらめる', no: 'つづける', danger: true });
    if (yes && scope.alive) finish('giveup');
  }

  function finish(outcome: ShiritoriOutcome['outcome']): void {
    if (finished || !state) return;
    finished = true;
    shell.setPausable(false);
    stopTimer?.();
    listener?.abort();
    const timeMs = Math.min(limitMs, Math.round(scope.now() - startAt));
    preview = null;
    paint();
    renderControls();
    if (outcome === 'clear') {
      shell.setMessage('ぴったり ゴール！', 'good');
      feedback.clear();
    } else if (outcome === 'timeup') {
      shell.setStat('time', formatClock(0));
      shell.setMessage('じかんぎれ！', 'bad');
      feedback.gameover();
    }
    const words = state.words.map((w) => (w.player === undefined ? { word: w.word } : { word: w.word, player: w.player }));
    scope.timeout(() => opts.onFinish({ outcome, timeMs, words, rewrites, players }), outcome === 'giveup' ? 200 : 1300);
  }

  /* ===== はじめる前 ===== */

  function chooseSetup(): Promise<Setup> {
    return new Promise((resolve) => {
      const pick = () =>
        shell.setOverlay(
          h(
            'div',
            { class: 'overlay-card shiritori-setup' },
            h('p', { class: 'setup-title', text: 'どうやって あそぶ？' }),
            button('ひとりで', () => resolve({ group: false, names: [] }), { class: 'btn btn-primary' }),
            button(`みんなで（${SHIRITORI_PLAYERS.min}〜${SHIRITORI_PLAYERS.max}にん）`, () => group(), { class: 'btn btn-secondary' }),
          ),
        );
      const group = () => {
        let count = Math.max(SHIRITORI_PLAYERS.min, lastSetup?.group ? lastSetup.names.length : 3);
        const typed = lastSetup?.group ? [...lastSetup.names] : [];
        const list = h('div', { class: 'setup-names' });
        const countEl = h('strong', { class: 'setup-count' });
        const draw = () => {
          // いま入っている名前を残してから書き直す
          list.querySelectorAll('input').forEach((el, i) => (typed[i] = el.value));
          countEl.textContent = `${count}にん`;
          list.replaceChildren(
            ...Array.from({ length: count }, (_, i) =>
              h('input', {
                type: 'text',
                class: 'setup-name',
                maxlength: SHIRITORI_NAME_MAX,
                placeholder: `${i + 1}ばん`,
                value: typed[i] && typed[i] !== `${i + 1}ばん` ? typed[i] : '',
                'aria-label': `${i + 1}ばんめの なまえ`,
              }),
            ),
          );
        };
        const minus = button('−', () => {
          if (count > SHIRITORI_PLAYERS.min) {
            count--;
            draw();
          }
        }, { class: 'btn btn-secondary step', 'aria-label': 'ひとり へらす' });
        const plus = button('＋', () => {
          if (count < SHIRITORI_PLAYERS.max) {
            count++;
            draw();
          }
        }, { class: 'btn btn-secondary step', 'aria-label': 'ひとり ふやす' });
        draw();
        shell.setOverlay(
          h(
            'div',
            { class: 'overlay-card shiritori-setup' },
            h('p', { class: 'setup-title', text: 'なんにんで あそぶ？' }),
            h('div', { class: 'setup-stepper' }, minus, countEl, plus),
            h('p', { class: 'setup-hint', text: 'なまえ（いれなくても OK）' }),
            list,
            button(
              'けってい',
              () => {
                const names = Array.from(list.querySelectorAll('input'), (el, i) =>
                  (el.value.trim() || `${i + 1}ばん`).slice(0, SHIRITORI_NAME_MAX),
                );
                resolve({ group: true, names });
              },
              { class: 'btn btn-primary' },
            ),
            button('もどる', () => pick(), { class: 'btn btn-quiet' }),
          ),
        );
      };
      pick();
    });
  }

  function waitIntro(s: ShiritoriState): Promise<void> {
    return new Promise((resolve) => {
      const min = Math.round(limitMs / 60000);
      const start = button(
        'スタート',
        () => {
          shell.setOverlay(null);
          resolve();
        },
        { class: 'btn btn-primary btn-start' },
      );
      shell.setOverlay(
        h(
          'div',
          { class: 'overlay-card shiritori-setup' },
          h(
            'div',
            { class: 'stroop-intro shiritori-intro' },
            h('p', {}, h('strong', { class: 'shiritori-char', text: `「${s.board.startChar}」` }), 'から しりとりで マスを うめよう'),
            h('p', {}, 'つながる もじは おなじ マスに かさなるよ（うんどう → うさぎ ＝ うんどうさぎ）'),
            h('p', {}, '🏁 ゴールに ', h('strong', { text: 'ぴったり' }), ' とまったら クリア'),
            h('p', {}, '💣 で とまる ことば、「ん」「ー」で おわる ことばは ダメ'),
            h('p', { class: 'math-kinds', text: `じかんは ${min}ぷん` }),
            keyboard
              ? h('p', { class: 'math-kinds', text: 'この たんまつでは もじで いれてね' })
              : h('p', { class: 'math-kinds', text: 'マイクを つかうよ。『きょか』が でたら おしてね（もじでも いれられるよ）' }),
          ),
          start,
        ),
      );
      start.focus({ preventScroll: true });
    });
  }

  async function run(): Promise<void> {
    shell.setStat('time', formatClock(limitMs));
    shell.setStat('left', String(side * side));
    shell.setStat('next', '—');
    shell.setOverlay(h('div', { class: 'overlay-card' }, h('p', { text: 'じしょを よみこみちゅう…' })));
    try {
      dict = await loadShiritoriDict();
    } catch {
      if (!scope.alive) return;
      shell.setOverlay(
        h(
          'div',
          { class: 'overlay-card' },
          h('p', { text: 'じしょが よみこめなかったよ' }),
          button('もういちど', () => void run(), { class: 'btn btn-primary' }),
        ),
      );
      return;
    }
    if (!scope.alive) return;
    const d = dict;
    if (resumed) {
      // 続きから：盤面・置いた ことば・順番を もどす
      state = {
        board: resumed.board,
        words: resumed.words,
        filled: resumed.filled,
        nextChar: resumed.nextChar,
        used: new Set(resumed.used),
        cleared: false,
      };
      players = resumed.players;
      turn = resumed.turn;
      rewrites = resumed.rewrites;
      shell.setOverlay(null);
      paint();
      showStats();
      renderPrompt();
      startAt = scope.now() - resumed.elapsedMs;
    } else {
      const { board: b } = createBombBoard(createRng(opts.seed ?? randomSeed()), side, cfg.shiritoriBombs, d.index, {
        now: () => performance.now(),
        timeLimitMs: 300,
        startChars: d.startChars,
      });
      state = createShiritori(b);
      paint();
      showStats();

      const setup = await chooseSetup();
      if (!scope.alive) return;
      lastSetup = setup;
      players = setup.group ? setup.names : null;
      renderPrompt();
      await waitIntro(state);
      if (!scope.alive) return;
      startAt = scope.now();
    }
    started = true;
    shell.setPausable(true);
    stopTimer = scope.loop((now) => {
      const left = limitMs - (now - startAt);
      shell.setStat('time', formatClock(Math.max(0, Math.ceil(left / 1000) * 1000)));
      if (left <= 0) finish('timeup');
    });
    phase = 'ready';
    shell.setMessage(keyboard ? 'ことばを いれてね' : 'マイクで いうか、もじで いれてね');
    renderControls(keyboard || preferTyping);
    if (resumed) shell.pause();
  }

  void run();
  return shell;
}
