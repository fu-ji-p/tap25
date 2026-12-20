import type { CellState } from '../types';
import { h } from './dom';

export type CellView = {
  /** ボタンに表示する文字（数字など）。省略時は変更しない */
  label?: string;
  /** 表示状態。省略時は変更しない */
  state?: CellState;
  /** 読み上げ用ラベル。省略時は label、label も空なら「マス n」 */
  ariaLabel?: string;
  /** トグル式の入力で、押された状態か（aria-pressed）。null で属性を外す */
  pressed?: boolean | null;
  /** 押せないマスにする（5×5 のしんけいすいじゃくの まん中など） */
  disabled?: boolean;
  /** マスに設定する CSS カスタムプロパティ（スライドパズルの絵の位置など） */
  vars?: Record<string, string>;
};

export type PulseKind = 'wrong' | 'tap' | 'hint';

export interface Board {
  /** 盤面のルート要素 */
  readonly el: HTMLElement;
  setCell(index: number, view: CellView): void;
  /** すべてのマスを idle・ラベルなしに戻す */
  reset(): void;
  /** 一時的な演出（不正解の揺れ、タップの手応え） */
  pulse(index: number, kind: PulseKind): void;
  /** マス from にあったものが、マス to へすべって来たように見せる */
  slide(to: number, from: number): void;
  /** true のあいだ、タップを受け付けない */
  setLocked(locked: boolean): void;
  dispose(): void;
}

const PULSE_MS: Record<PulseKind, number> = { wrong: 420, tap: 220, hint: 1600 };

/**
 * size×size の盤面（4×4 / 5×5 / 6×6）。タップは pointerdown で判定し、マルチタッチでも取りこぼさない。
 * キーボード操作（Enter / Space）は click 経由で同じコールバックに渡す。
 */
export function createBoard(opts: {
  onTap: (index: number) => void;
  label: string;
  /** 一辺のマス数 */
  size: number;
}): Board {
  const cellCount = opts.size * opts.size;
  const root = h('div', {
    class: 'board',
    role: 'group',
    'aria-label': opts.label,
    style: `--size:${opts.size}`,
    'data-size': opts.size,
  });
  const cells: HTMLButtonElement[] = [];
  const labels: HTMLSpanElement[] = [];
  const pulseTimers = new Map<number, number>();
  let locked = false;

  for (let i = 0; i < cellCount; i++) {
    const label = h('span', { class: 'cell-label' });
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'cell',
        'data-index': i,
        'data-state': 'idle',
        'aria-label': `マス ${i + 1}`,
      },
      label,
      h('span', { class: 'cell-mark', 'aria-hidden': 'true' }),
    );
    cells.push(btn);
    labels.push(label);
    root.append(btn);
  }

  const indexOf = (target: EventTarget | null): number => {
    if (!(target instanceof Element)) return -1;
    const btn = target.closest<HTMLButtonElement>('button.cell');
    if (!btn || !root.contains(btn)) return -1;
    return Number(btn.dataset.index);
  };

  const onPointerDown = (e: PointerEvent) => {
    // マウスは左ボタンのみ。タッチ・ペンはすべて受け付ける
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const i = indexOf(e.target);
    if (i < 0) return;
    // ダブルタップズームやフォーカス移動によるちらつきを防ぐ
    e.preventDefault();
    if (locked) return;
    opts.onTap(i);
  };

  const onClick = (e: MouseEvent) => {
    // detail === 0 はキーボード由来の click。ポインター由来は pointerdown で処理済み
    if (e.detail !== 0) return;
    const i = indexOf(e.target);
    if (i < 0 || locked) return;
    opts.onTap(i);
  };

  const prevent = (e: Event) => e.preventDefault();

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('click', onClick);
  root.addEventListener('contextmenu', prevent);
  root.addEventListener('dblclick', prevent);
  // iOS Safari の長押し選択・拡大鏡を抑える
  root.addEventListener('touchstart', prevent, { passive: false });

  const setCell = (index: number, view: CellView) => {
    const btn = cells[index];
    const label = labels[index];
    if (!btn || !label) return;
    if (view.label !== undefined) label.textContent = view.label;
    if (view.state !== undefined) btn.dataset.state = view.state;
    if (view.disabled !== undefined) btn.disabled = view.disabled;
    if (view.vars) for (const [k, v] of Object.entries(view.vars)) btn.style.setProperty(k, v);
    if (view.pressed !== undefined) {
      if (view.pressed === null) btn.removeAttribute('aria-pressed');
      else btn.setAttribute('aria-pressed', String(view.pressed));
    }
    const text = label.textContent ?? '';
    btn.setAttribute('aria-label', view.ariaLabel ?? (text !== '' ? text : `マス ${index + 1}`));
  };

  return {
    el: root,
    setCell,
    reset() {
      for (let i = 0; i < cellCount; i++) {
        setCell(i, { label: '', state: 'idle', pressed: null, disabled: false });
        cells[i]?.classList.remove('pulse-wrong', 'pulse-tap', 'pulse-hint');
        cells[i]?.removeAttribute('style');
      }
    },
    pulse(index, kind) {
      const btn = cells[index];
      if (!btn) return;
      const cls = `pulse-${kind}`;
      const prev = pulseTimers.get(index);
      if (prev !== undefined) window.clearTimeout(prev);
      btn.classList.remove('pulse-wrong', 'pulse-tap', 'pulse-hint');
      void btn.offsetWidth; // アニメーションを最初から再生させる
      btn.classList.add(cls);
      pulseTimers.set(
        index,
        window.setTimeout(() => {
          btn.classList.remove(cls);
          pulseTimers.delete(index);
        }, PULSE_MS[kind]),
      );
    },
    slide(to, from) {
      const a = cells[to];
      const b = cells[from];
      if (!a || !b || typeof a.animate !== 'function') return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      a.animate(
        [{ transform: `translate(${rb.left - ra.left}px, ${rb.top - ra.top}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 120, easing: 'ease-out' },
      );
    },
    setLocked(v) {
      locked = v;
      root.classList.toggle('locked', v);
    },
    dispose() {
      pulseTimers.forEach((id) => window.clearTimeout(id));
      pulseTimers.clear();
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('click', onClick);
      root.removeEventListener('contextmenu', prevent);
      root.removeEventListener('dblclick', prevent);
      root.removeEventListener('touchstart', prevent);
    },
  };
}
