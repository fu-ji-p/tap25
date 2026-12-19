import { APP_NAME } from '../../config';
import type { AppContext, Screen } from '../context';
import { button, h } from '../dom';
import { MODES, formatSeconds } from '../modes';
import { Scope } from '../scope';
import type { ModeId, SaveData } from '../../types';

function bestText(mode: ModeId, save: SaveData): string | null {
  switch (mode) {
    case 'numberTouch': {
      const v = save.best.numberTouch;
      return v === null ? 'ベスト ー' : `ベスト ${formatSeconds(v)}びょう`;
    }
    case 'lightMemory':
    case 'shapeMemory': {
      const v = save.best[mode];
      return v === null ? 'ベスト ー' : `ベスト レベル ${v}`;
    }
    case 'versus':
      return null;
  }
}

export function createHome(ctx: AppContext): Screen {
  const scope = new Scope();
  const save = ctx.getSave();

  const list = h('ul', { class: 'mode-list' });
  for (const m of MODES) {
    const best = bestText(m.id, save);
    const b = button(
      h(
        'span',
        { class: 'mode-body' },
        h('span', { class: 'mode-icon', 'aria-hidden': 'true', text: m.icon }),
        h(
          'span',
          { class: 'mode-text' },
          h('span', { class: 'mode-title', text: m.title }),
          h('span', { class: 'mode-desc', text: m.desc }),
          best ? h('span', { class: 'mode-best', text: best }) : null,
        ),
      ),
      () => ctx.nav.play(m.id),
      { class: `mode-btn mode-${m.id}`, 'aria-label': [m.title, m.desc, best].filter(Boolean).join('。') },
    );
    list.append(h('li', {}, b));
  }

  const settings = button(
    h('span', {}, h('span', { 'aria-hidden': 'true', text: '⚙\uFE0E ' }), 'せってい'),
    () => ctx.nav.settings(),
    { class: 'btn btn-quiet settings-btn' },
  );

  const el = h(
    'main',
    { class: 'screen home' },
    h('header', { class: 'home-head' }, h('h1', { class: 'app-title', text: APP_NAME, tabindex: '-1' })),
    list,
    h('footer', { class: 'home-foot' }, settings),
  );
  return { el, scope, title: APP_NAME };
}
