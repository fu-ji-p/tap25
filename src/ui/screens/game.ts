import { createBoard, type Board } from '../board';
import { button, h } from '../dom';
import { Scope } from '../scope';
import type { Screen } from '../context';

export type StatDef = { key: string; label: string; wide?: boolean };

/**
 * ゲーム画面の共通の枠：上部の状況表示・やめるボタン・盤面・メッセージ・操作ボタン。
 * 各モードのコントローラーがこれを使って中身を動かす。
 */
export interface GameShell extends Screen {
  readonly board: Board;
  setStat(key: string, value: string): void;
  /** 盤面の下に出すメッセージ（「どうぞ」など） */
  setMessage(text: string, tone?: 'normal' | 'good' | 'bad'): void;
  /** 盤面に重ねる表示（カウントダウン、スタートボタンなど）。null で消す */
  setOverlay(content: Node | null): void;
  /** 盤面の下の操作ボタン（「できた」など）。null で消す */
  setAction(action: { label: string; onPress: () => void; disabled?: boolean } | null): void;
  /** 盤面の上に出す問題（いろよみの文字など）。null で消す */
  setPrompt(content: Node | null): void;
  /** メッセージの下に出す補足（答え合わせの凡例など）。null で消す */
  setNote(content: Node | null): void;
  /** 一時的に浮かぶ表示（「+1.0」など） */
  floatText(text: string): void;
  /** ゲームが始まったら true（裏に回ったとき 一時停止する）。終わったら false */
  setPausable(on: boolean): void;
  /** 一時停止して「ひとやすみ」画面を出す（pausable のときだけ） */
  pause(): void;
  /** 一時停止したとき・再開したときに呼ぶ（マイクを止める など） */
  onPauseChange(fn: (paused: boolean) => void): void;
  /** 途中の状態を返す関数を登録する（null を返すと 保存しない） */
  setSnapshot(fn: (() => unknown) | null): void;
}

export function createGameShell(opts: {
  title: string;
  /** 盤面の一辺のマス数 */
  size: number;
  stats: StatDef[];
  onQuit: () => void;
  onTap: (index: number) => void;
}): GameShell {
  const scope = new Scope();
  // 一時停止中は タッチを受け付けない
  const board = createBoard({ onTap: (i) => !scope.paused && opts.onTap(i), label: `${opts.title}の ばん`, size: opts.size });
  scope.onDispose(() => board.dispose());

  const statValues = new Map<string, HTMLElement>();
  const statsEl = h('dl', { class: 'stats' });
  for (const s of opts.stats) {
    const value = h('dd', { class: 'stat-value', 'aria-live': 'off' });
    statValues.set(s.key, value);
    statsEl.append(
      h('div', { class: `stat${s.wide ? ' wide' : ''}` }, h('dt', { class: 'stat-label', text: s.label }), value),
    );
  }

  const quit = button('やめる', opts.onQuit, { class: 'btn btn-quiet quit', 'aria-label': 'やめて ホームへ もどる' });
  const top = h('header', { class: 'game-top' }, h('h1', { class: 'game-title', text: opts.title }), statsEl, quit);

  const overlay = h('div', { class: 'board-overlay', hidden: true });
  const floatLayer = h('div', { class: 'float-layer', 'aria-hidden': 'true' });
  const frame = h('div', { class: 'board-frame' }, board.el, overlay, floatLayer);
  const area = h('div', { class: 'board-area' }, frame);

  const message = h('p', { class: 'game-message', role: 'status', 'aria-live': 'polite' });
  const noteSlot = h('div', { class: 'note-slot' });
  const actionSlot = h('div', { class: 'action-slot' });
  const bottom = h('div', { class: 'game-bottom' }, message, noteSlot, actionSlot);

  const promptSlot = h('div', { class: 'prompt-slot' });

  // 一時停止の画面（盤面も かくす。止めているあいだに 盤面を じっくり見られないように）
  let pausable = false;
  let snapshotFn: (() => unknown) | null = null;
  const pauseHooks: Array<(paused: boolean) => void> = [];
  const resumeBtn = button('つづける', () => resume(), { class: 'btn btn-primary btn-start' });
  const pauseLayer = h(
    'div',
    { class: 'pause-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'ひとやすみ ちゅう', hidden: true },
    h(
      'div',
      { class: 'pause-card' },
      h('p', { class: 'pause-icon', 'aria-hidden': 'true', text: '⏸' }),
      h('p', { class: 'pause-title', text: 'ひとやすみ ちゅう' }),
      h('p', { class: 'pause-sub' }, h('span', { text: 'タイムは とまって いるよ' }), h('span', { text: 'つづきから あそべるよ' })),
      resumeBtn,
      button('やめて ホームへ', opts.onQuit, { class: 'btn btn-quiet' }),
    ),
  );
  const el = h('main', { class: 'screen game' }, top, promptSlot, area, bottom, pauseLayer);

  function pause(): void {
    if (!pausable || scope.paused || !scope.alive) return;
    scope.pause();
    pauseLayer.hidden = false;
    pauseHooks.forEach((fn) => fn(true));
    resumeBtn.focus({ preventScroll: true });
  }

  function resume(): void {
    if (!scope.paused) return;
    pauseLayer.hidden = true;
    scope.resume();
    pauseHooks.forEach((fn) => fn(false));
  }

  return {
    el,
    scope,
    title: opts.title,
    onHide: () => pause(),
    snapshot: () => (pausable && snapshotFn ? snapshotFn() : null),
    setPausable(on) {
      pausable = on;
    },
    pause,
    onPauseChange(fn) {
      pauseHooks.push(fn);
    },
    setSnapshot(fn) {
      snapshotFn = fn;
    },
    board,
    setStat(key, value) {
      const v = statValues.get(key);
      if (v && v.textContent !== value) v.textContent = value;
    },
    setMessage(text, tone = 'normal') {
      message.textContent = text;
      message.dataset.tone = tone;
    },
    setOverlay(content) {
      overlay.replaceChildren();
      if (content) {
        overlay.append(content);
        overlay.hidden = false;
      } else {
        overlay.hidden = true;
      }
    },
    setAction(action) {
      actionSlot.replaceChildren();
      if (!action) return;
      const b = button(action.label, action.onPress, { class: 'btn btn-primary action' });
      b.disabled = !!action.disabled;
      actionSlot.append(b);
    },
    setPrompt(content) {
      promptSlot.replaceChildren();
      if (content) promptSlot.append(content);
    },
    setNote(content) {
      noteSlot.replaceChildren();
      if (content) noteSlot.append(content);
    },
    floatText(text) {
      const f = h('span', { class: 'float-text', text });
      floatLayer.append(f);
      scope.timeout(() => f.remove(), 900);
    },
  };
}

/** 「スタート」ボタンを盤面に重ねて、押されるまで待つ。intro があればボタンの上に添える */
export function waitForStart(shell: GameShell, label = 'スタート', intro?: Node | string): Promise<void> {
  return new Promise((resolve) => {
    const b = button(
      label,
      () => {
        shell.setOverlay(null);
        // ここから先は 裏に回ったら 一時停止する
        shell.setPausable(true);
        resolve();
      },
      { class: 'btn btn-primary btn-start' },
    );
    shell.setOverlay(intro ? h('div', { class: 'overlay-card' }, intro, b) : b);
    b.focus({ preventScroll: true });
  });
}

/** 3・2・1 のカウントダウンを盤面に重ねて表示する */
export async function countdown(shell: GameShell, stepMs: number): Promise<void> {
  for (const n of ['3', '2', '1']) {
    const num = h('span', { class: 'countdown', text: n });
    shell.setOverlay(num);
    await shell.scope.wait(stepMs);
  }
  shell.setOverlay(null);
}
