import { go } from '../core/go.js';
import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { backend, findSameTitle, nextTitle, SameTitleError } from '../data/index.js';
import { watchLibrary } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText } from '../ui/parts.js';
import { hostHeader } from './header.js';
import { hideContent } from './hide-content.js';
import { liveRooms } from './live-rooms.js';
import { groupPicker, pickedRows, readPicks } from './picker.js';
import { editQuestionDialog } from './question-form.js';
import { questionView } from './question-view.js';
import { readSettings, rememberSettings } from './room-settings.js';
import { sameTitle } from './room-sets.js';
import { settingsFields } from './settings.js';

/** 문제 내기: 만들어 둔 문제를 골라 방을 만든다. 투표 중에 잠깐 나온 방이 있으면 맨 위에 보인다. */
export function roomsPage(page) {
  const { library, failed } = watchLibrary(page);
  const my = page.use('rooms-page', () => ({
    /** null이면 아직 이름을 고치지 않았다. */
    title: null,
    roomName: '',
    settings: readSettings(),
    previewed: null,
    editing: false,
  }));
  const change = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  const { picks, setPicks, setTime, forgetTime, listed, picked } = readPicks(page, library);
  const [hidden, toggleHidden] = hideContent(page);
  const making = action(page, 'make-room');
  const { busy, error, run } = making;

  const preview = listed.find(({ id }) => id === my.previewed) ?? picked[0] ?? listed[0];
  // 이름을 고치지 않았거나 지웠으면 설문N을 쓴다.
  const defaultTitle = library ? nextTitle(library.rooms) : '';
  const name = my.title?.trim() || defaultTitle;
  // 만들고 넘어가는 사이에는 방금 만든 기본틀이 목록에 먼저 나타난다.
  const same = busy || !library ? undefined : findSameTitle(library.rooms, name);

  function create(event) {
    event.preventDefault();
    // 만드는 사이 목록이 바뀌어도 이름이 다음 번호로 넘어가 보이지 않게 한다.
    my.title = name;
    run(
      async () =>
        go(`/host/${await backend.createRoom(name, my.roomName.trim(), picked, my.settings)}`),
      (reason) =>
        reason instanceof SameTitleError
          ? sameTitle()
          : t('방을 만들지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
    );
  }

  const pickCard = html`<section class="card">
    <h2 class="text-xl strong mb-3">${t('1. 문제 고르기')}</h2>
    ${library && groupPicker(page, { library, picks, hidden, onChange: setPicks })}
    ${!library && !failed && html`<p class="text-lg soft">${t('불러오는 중')}</p>`}
  </section>`;

  const orderCard = html`<section class="card">
    <div class="row between">
      <h2 class="text-xl strong">
        ${t('2. 낼 문제 정리')}
        ${listed.length > 0 &&
        html`<span class="blue nums">${t('{1} / {2}개', picked.length, listed.length)}</span>`}
      </h2>
      <button type="button" class="link-button" onclick="${toggleHidden}">
        ${hidden ? t('내용 보이기') : t('내용 가리기')}
      </button>
    </div>
    <p class="soft mt-1 mb-2">
      ${listed.length > 0
        ? t(
            '체크한 문제만 냅니다. ✕를 누르면 이 목록에서만 빠집니다. 문제를 누르면 아래에 미리보기가 나옵니다.',
          )
        : t('문제를 골라 “넣기”를 누르면 여기에 나타납니다.')}
    </p>
    ${pickedRows(page, {
      rows: listed,
      picks,
      hidden,
      current: preview?.id,
      onChange: setPicks,
      onTime: setTime,
      onPreview: (id) => change({ previewed: id }),
    })}
  </section>`;

  const makeCard = html`<form class="card make-card" onsubmit="${create}">
    <h2 class="text-xl strong mb-3">${t('3. 퀴즈 설정')}</h2>
    ${settingsFields(my.settings, (settings) => {
      rememberSettings(settings);
      change({ settings });
    })}
    <label for="title" class="block text-lg semi mt-5">${t('기본틀 이름')}</label>
    <input
      id="title"
      class="field tall-field mt-2"
      value="${my.title ?? defaultTitle}"
      onfocus="${({ target }) => {
        // 기본 이름을 지우지 않고 바로 새 이름을 쓸 수 있게 한다.
        if (my.title === null) target.select();
      }}"
      oninput="${({ target }) => change({ title: target.value })}"
      maxlength="40"
      autocomplete="off"
      placeholder="${defaultTitle}"
    />
    <p class="soft mt-2">
      ${t('학생 화면에도 보입니다. 다음부터는 이전 방에서 이 기본틀로 새 방을 엽니다.')}
    </p>
    ${same &&
    html`<p class="alert mt-2" role="alert">
      ${sameTitle()}
      <a class="link" href="#/host/previous/${same.setId}">${t('있는 기본틀로 방 열기')}</a>
    </p>`}
    <label for="room-name" class="block text-lg semi mt-5">${t('방 이름 (분반)')}</label>
    <input
      id="room-name"
      class="field tall-field mt-2"
      value="${my.roomName}"
      oninput="${({ target }) => change({ roomName: target.value })}"
      maxlength="40"
      autocomplete="off"
      placeholder="${t('예: 가반')}"
    />
    <p class="soft mt-2">
      ${t('학생에게는 보이지 않습니다. 비워 두면 연 날짜와 시각이 이름이 됩니다.')}
    </p>
    <button
      type="submit"
      class="button primary full mt-3"
      ${attr('disabled', !name || busy || same !== undefined)}
    >
      ${busy
        ? t('만드는 중')
        : picked.length
          ? t('문제 {1}개로 방 만들기', picked.length)
          : t('방 만들기')}
    </button>
    ${error && alertText(error, 'mt-3')}
  </form>`;

  return html`<div>
    ${hostHeader('rooms')}
    <main class="host-main">
      <h1 class="sr-only">${t('문제 내기')}</h1>
      ${alertText(
        failed && t('만들어 둔 문제와 방을 읽지 못했습니다. 화면을 새로고침해 주세요.'),
        'mb-3',
      )}
      ${library && liveRooms(page, library.rooms)}
      <div class="rooms-columns">
        ${pickCard}
        <div class="rooms-middle">
          ${orderCard}
          ${preview &&
          previewCard(preview, picked, hidden, {
            onMove: (id) => change({ previewed: id }),
            onEdit: () => change({ editing: true }),
          })}
        </div>
        ${makeCard}
      </div>
    </main>
    ${my.editing &&
    preview &&
    editQuestionDialog(page, {
      question: preview,
      onSave: async (draft) => {
        await backend.saveLibraryQuestion(draft, preview.id);
        forgetTime(preview.id);
      },
      onClose: () => change({ editing: false }),
    })}
  </div>`;
}

/** 낼 문제를 목록 바로 아래에서 정답까지 미리 본다. picked는 이번에 낼 문제다. */
function previewCard(question, picked, hidden, { onMove, onEdit }) {
  const at = picked.findIndex(({ id }) => id === question.id);
  const step = (to, label, mark) => html`<button
    type="button"
    class="small-button"
    data-key="${mark}"
    aria-label="${label}"
    ${attr('disabled', !to)}
    onclick="${() => onMove(to.id)}"
  >
    ${mark}
  </button>`;
  return html`<section class="card" aria-label="${t('문제 미리보기')}">
    <div class="row between">
      <h2 class="text-xl strong">
        ${t('문제 미리보기')}
        <span class="text-lg semi soft nums">
          ${at < 0 ? t('이번에는 내지 않음') : `${at + 1} / ${picked.length}`}
        </span>
      </h2>
      <div class="row">
        ${!hidden &&
        html`<button type="button" class="link-button" onclick="${onEdit}">
          ${t('이 문제 고치기')}
        </button>`}
        ${step(at < 0 ? undefined : picked[at - 1], t('이전 문제'), '◀')}
        ${step(at < 0 ? picked[0] : picked[at + 1], t('다음 문제'), '▶')}
      </div>
    </div>
    ${hidden
      ? html`<p class="text-lg soft mt-2">
          ${t('내용을 가렸습니다. “내용 보이기”를 누르면 문제와 정답이 나옵니다.')}
        </p>`
      : questionView(question)}
  </section>`;
}
