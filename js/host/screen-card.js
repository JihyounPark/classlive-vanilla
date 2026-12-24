import { attr, html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { chip, viewSwitch } from '../ui/parts.js';
import { chartOptions } from './charts.js';
import { classroomPreview } from './classroom-preview.js';
import { classroomView } from './classroom.js';
import { isClassroomOpen, isTouchDevice, openClassroom } from './classroom-window.js';

/** 저장된 값이 돌아올 때까지 기다리면 눌러도 체크가 늦게 바뀐다. 그동안 누른 값을 보인다. */
function check(page, my, { name, checked, disabled = false, onChange }, label) {
  const shown = my.pressed[name] ?? checked;
  const press = async ({ target }) => {
    my.pressed[name] = target.checked;
    page.redraw();
    await onChange(target.checked);
    delete my.pressed[name];
    page.redraw();
  };
  return html`<label class="check ${disabled ? 'soft' : ''}">
    <input
      type="checkbox"
      ${attr('checked', shown)}
      ${attr('disabled', disabled)}
      onchange="${press}"
    />
    <span>${label}</span>
  </label>`;
}

/**
 * 프로젝터에 띄운 강의실 화면을 다루는 유일한 칸. 창을 열고, 지금 보일 것 하나를 고른다.
 * correct는 지금 문제의 정답 보기 번호다.
 */
export function screenCard(page, { store, room, correct, practice, onChange, onSettings }) {
  const { code, live, settings } = room;
  const my = page.use('screen-card', () => ({
    touch: isTouchDevice(),
    large: false,
    blocked: false,
    pressed: {},
  }));
  const set = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  const open = isClassroomOpen(page, code);
  const mode = !live || live.qr ? 'qr' : live.showResult ? 'result' : 'question';
  const view = (still, place) => classroomView(page, { store, room, practice, still, place });

  function qrHint() {
    if (my.blocked && !open) {
      return t(
        '브라우저가 새 창을 막았습니다. 주소창의 팝업 차단을 풀거나, 위의 “QR 이미지 저장”으로 받은 그림을 띄우세요.',
      );
    }
    if (my.touch) {
      return t(
        '프로젝터에는 컴퓨터에서 이 방을 열어 강의실 창을 띄우세요. 이 휴대폰으로 그 창을 바꿀 수 있습니다.',
      );
    }
    if (!open) {
      return t(
        '새 창을 프로젝터로 옮겨 “전체 화면”을 누르세요. 창이 열리지 않으면 “QR 이미지 저장”으로 받은 그림을 띄우세요.',
      );
    }
    return live
      ? t('문제를 다시 보이려면 “문제만”을 누르세요.')
      : t('퀴즈를 시작하면 문제로 저절로 바뀝니다.');
  }

  const questionOptions = () => html`<div>
    ${check(
      page,
      my,
      {
        name: 'reveal',
        checked: settings.reveal,
        onChange: (reveal) => onSettings({ ...settings, reveal }),
      },
      t('한 문제가 끝나면 결과 표시하기'),
    )}
    <p class="snug soft">
      ${settings.reveal
        ? t('마감하면 결과로 바뀌고, 다음 문제를 시작하면 다시 문제만 보입니다.')
        : t('마감해도 문제만 보입니다. 결과는 “문제+결과”를 누르면 나옵니다.')}
    </p>
  </div>`;

  const resultOptions = () => html`<div class="stack tight">
    ${live.round === 2 &&
    !live.open &&
    viewSwitch({
      compact: true,
      label: t('보일 투표'),
      options: [
        { value: 'first', label: t('처음만') },
        { value: 'second', label: t('다시만') },
        { value: 'both', label: t('둘 다') },
      ],
      value: live.shown,
      onChange: (shown) => onChange({ shown }),
    })}
    ${live.type === 'choice' &&
    !(live.round === 2 && live.shown === 'both') &&
    html`<div class="row between semi">
      ${t('차트')}
      ${viewSwitch({
        compact: true,
        label: t('차트 모양'),
        options: chartOptions(),
        value: settings.chart,
        onChange: (chart) => onSettings({ ...settings, chart }),
      })}
    </div>`}
    ${correct !== null &&
    check(
      page,
      my,
      {
        name: 'answer',
        checked: live.answer !== null,
        // 답을 받는 동안 공개하면 보고 고칠 수 있다.
        disabled: live.open,
        onChange: (show) => onChange({ answer: show ? correct : null }),
      },
      html`${t('정답 표시')}${live.open && t(' (마감한 뒤에)')}`,
    )}
    ${check(
      page,
      my,
      {
        name: 'stats',
        checked: settings.stats,
        onChange: (stats) => onSettings({ ...settings, stats }),
      },
      t('다음 문제부터 투표 중에도 결과 보이기'),
    )}
  </div>`;

  return html`<section class="card screen-card" aria-label="${t('강의실 화면')}">
    <div class="row between">
      <h2 class="text-xl strong nowrap">${t('강의실 화면')}</h2>
      ${!my.touch && chip(open ? 'good' : 'bad', open ? t('창 열림') : t('창 닫힘'))}
    </div>
    <div class="screen-small">${classroomPreview(page, view(true, 'preview'))}</div>
    ${my.touch
      ? html`<button
          type="button"
          class="button secondary compact"
          data-key="large"
          onclick="${() => set({ large: true })}"
        >
          ${t('크게 미리 보기')}
        </button>`
      : !open &&
        html`<button
          type="button"
          class="button primary compact"
          data-key="open"
          onclick="${() => set({ blocked: !openClassroom(code) })}"
        >
          ${t('강의실 창 열기')}
        </button>`}
    ${viewSwitch({
      compact: true,
      label: t('지금 보일 것'),
      options: [
        { value: 'qr', label: 'QR' },
        { value: 'question', label: t('문제만'), disabled: !live },
        { value: 'result', label: t('문제+결과'), disabled: !live },
      ],
      value: mode,
      onChange: (next) => {
        if (live) onChange(next === 'qr' ? { qr: true } : { qr: false, showResult: next === 'result' });
      },
    })}
    ${mode === 'qr' && html`<p class="snug soft">${qrHint()}</p>`}
    ${mode === 'question' && questionOptions()} ${mode === 'result' && resultOptions()}
    ${my.large && largeView(() => set({ large: false }), view(false, 'large'))}
  </section>`;
}

/** 화면을 모두 덮는다. 휴대폰의 뒤로 가기로도 닫힌다. */
const largeView = (onClose, content) => html`<dialog
  class="large-view"
  aria-label="${t('강의실 화면 미리 보기')}"
  oncancel="${(event) => {
    event.preventDefault();
    onClose();
  }}"
>
  <div class="large-head">
    <span>${t('강의실 화면 미리 보기')}</span>
    <button type="button" onclick="${onClose}">${t('교수 화면으로')}</button>
  </div>
  ${content}
</dialog>`;
