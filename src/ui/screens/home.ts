import { APP_NAME, DIFFICULTIES, DIFFICULTY_ORDER, cellCountOf, type Difficulty } from '../../config';
import { setDifficulty } from '../../storage';
import type { BestRecords, ModeId } from '../../types';
import type { AppContext, Screen } from '../context';
import { button, h } from '../dom';
import { MODES, formatMinSec, formatSeconds, modeDesc } from '../modes';
import { Scope } from '../scope';

function bestText(mode: ModeId, best: BestRecords): string | null {
  switch (mode) {
    case 'numberTouch':
    case 'stroop':
    case 'mathTouch':
    case 'oddKanji': {
      const v = best[mode];
      return v === null ? 'ベスト ー' : `ベスト ${formatSeconds(v)}びょう`;
    }
    case 'lightMemory':
    case 'shapeMemory':
    case 'reverseMemory':
    case 'spotChange': {
      const v = best[mode];
      return v === null ? 'ベスト ー' : `ベスト レベル ${v}`;
    }
    case 'whack': {
      const v = best.whack;
      return v === null ? 'ベスト ー' : `ベスト ${v}てん`;
    }
    case 'concentration': {
      const v = best.concentration;
      return v === null ? 'ベスト ー' : `ベスト ${v}かい`;
    }
    case 'slidePuzzle':
    case 'lightsOff':
    case 'oneStroke':
    case 'sudoku':
    case 'bombShiritori': {
      const v = best[mode];
      return v === null ? 'ベスト ー' : `ベスト ${formatMinSec(v)}`;
    }
    case 'versus':
      return null;
  }
}

/** むずかしさの切り替え（かんたん／ふつう／むずかしい） */
function difficultyPicker(current: Difficulty, onChange: (d: Difficulty) => void): HTMLElement {
  const group = h('div', { class: 'difficulty', role: 'radiogroup', 'aria-label': 'むずかしさ' });
  const buttons = DIFFICULTY_ORDER.map((d) => {
    const n = DIFFICULTIES[d].size;
    const b = button(
      h(
        'span',
        { class: 'difficulty-body' },
        h('span', { class: 'difficulty-label', text: DIFFICULTIES[d].label }),
        h('span', { class: 'difficulty-size', text: `${n}×${n}` }),
      ),
      () => {
        buttons.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        onChange(d);
      },
      {
        class: `difficulty-btn difficulty-${d}`,
        role: 'radio',
        'aria-checked': String(d === current),
        'aria-label': `${DIFFICULTIES[d].label}（${cellCountOf(d)}マス）`,
      },
    );
    return b;
  });
  group.append(...buttons);
  return group;
}

export function createHome(ctx: AppContext): Screen {
  const scope = new Scope();
  const list = h('ul', { class: 'mode-list' });

  const renderModes = () => {
    const save = ctx.getSave();
    const d = save.settings.difficulty;
    list.replaceChildren();
    for (const m of MODES) {
      const best = bestText(m.id, save.best[d]);
      const desc = modeDesc(m, d);
      const b = button(
        h(
          'span',
          { class: 'mode-body' },
          h('span', { class: 'mode-icon', 'aria-hidden': 'true', text: m.icon }),
          h(
            'span',
            { class: 'mode-text' },
            h('span', { class: 'mode-title', text: m.title }),
            h('span', { class: 'mode-desc', text: desc }),
            best ? h('span', { class: 'mode-best', text: best }) : null,
          ),
        ),
        () => ctx.nav.play(m.id),
        {
          class: `mode-btn mode-${m.id}`,
          'aria-label': [m.title, desc, best].filter(Boolean).join('。'),
        },
      );
      list.append(h('li', {}, b));
    }
  };

  const picker = difficultyPicker(ctx.getSave().settings.difficulty, (d) => {
    ctx.updateSave((data) => setDifficulty(data, d));
    renderModes();
  });
  renderModes();

  const settings = button(
    h('span', {}, h('span', { 'aria-hidden': 'true', text: '⚙\uFE0E ' }), 'せってい'),
    () => ctx.nav.settings(),
    { class: 'btn btn-quiet settings-btn' },
  );

  const el = h(
    'main',
    { class: 'screen home' },
    h('header', { class: 'home-head' }, h('h1', { class: 'app-title', text: APP_NAME, tabindex: '-1' })),
    picker,
    list,
    h('footer', { class: 'home-foot' }, settings),
  );
  return { el, scope, title: APP_NAME };
}
