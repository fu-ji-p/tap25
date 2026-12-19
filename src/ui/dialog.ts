import { button, h } from './dom';

/** はい／いいえ の確認ダイアログ。Esc や背景タップは「いいえ」扱い */
export function confirmDialog(opts: { title: string; yes: string; no: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const close = (v: boolean) => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      prevFocus?.focus({ preventScroll: true });
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    const no = button(opts.no, () => close(false), { class: 'btn btn-secondary' });
    const yes = button(opts.yes, () => close(true), { class: `btn ${opts.danger ? 'btn-danger' : 'btn-primary'}` });
    const titleId = 'dialog-title';
    const dialog = h(
      'div',
      { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('p', { class: 'dialog-title', id: titleId, text: opts.title }),
      h('div', { class: 'dialog-actions' }, no, yes),
    );
    const backdrop = h('div', { class: 'dialog-backdrop' }, dialog);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(backdrop);
    no.focus();
  });
}
