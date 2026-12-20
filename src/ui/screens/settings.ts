import type { AppContext, Screen } from '../context';
import { confirmDialog } from '../dialog';
import { button, h } from '../dom';
import { Scope } from '../scope';
import { resetRecords } from '../../storage';

function toggle(label: string, value: boolean, onChange: (v: boolean) => void): HTMLButtonElement {
  const b = button(value ? 'オン' : 'オフ', () => {
    const next = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(next));
    b.textContent = next ? 'オン' : 'オフ';
    onChange(next);
  }, { class: 'toggle', role: 'switch', 'aria-checked': String(value), 'aria-label': label });
  return b;
}

export function createSettings(ctx: AppContext): Screen {
  const scope = new Scope();
  const s = ctx.getSave().settings;
  const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const soundRow = h(
    'div',
    { class: 'setting-row' },
    h('span', { class: 'setting-name', text: 'こうかおん' }),
    toggle('こうかおん', s.sound, (v) =>
      ctx.updateSave((d) => ({ ...d, settings: { ...d.settings, sound: v } })),
    ),
  );

  const vibRow = h(
    'div',
    { class: 'setting-row' },
    h(
      'span',
      { class: 'setting-name' },
      'しんどう',
      canVibrate ? null : h('span', { class: 'setting-note', text: 'この たんまつでは つかえません' }),
    ),
    toggle('しんどう', s.vibration, (v) =>
      ctx.updateSave((d) => ({ ...d, settings: { ...d.settings, vibration: v } })),
    ),
  );

  const done = h('p', { class: 'setting-note', role: 'status', 'aria-live': 'polite' });
  const reset = button(
    'きろくを けす',
    async () => {
      const ok = await confirmDialog({
        title: 'ベストきろくを ぜんぶ けしますか？',
        yes: 'けす',
        no: 'やめる',
        danger: true,
      });
      if (!scope.alive) return;
      if (ok) {
        ctx.updateSave(resetRecords);
        done.textContent = 'きろくを けしました';
      }
    },
    { class: 'btn btn-secondary' },
  );

  const back = button('もどる', () => ctx.nav.home(), { class: 'btn btn-primary' });

  const el = h(
    'main',
    { class: 'screen settings' },
    h('h1', { class: 'screen-title', text: 'せってい', tabindex: '-1' }),
    h('div', { class: 'settings-list' }, soundRow, vibRow),
    h('div', { class: 'settings-actions' }, reset, done),
    h('p', { class: 'version', text: `バージョン ${__APP_VERSION__}` }),
    h(
      'p',
      { class: 'credit' },
      'ばくだんしりとりの じしょ：',
      h('a', { href: 'https://github.com/WorksApplications/SudachiDict', target: '_blank', rel: 'noopener', text: 'SudachiDict' }),
      '（Works Applications、Apache License 2.0。UniDic の一部を ふくみます）を かこうして つかっています。',
      h('a', { href: `${import.meta.env.BASE_URL}dict/LICENSE-SudachiDict.txt`, target: '_blank', rel: 'noopener', text: 'ライセンス' }),
    ),
    back,
  );
  return { el, scope, title: 'せってい' };
}
