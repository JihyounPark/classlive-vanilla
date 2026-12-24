import { go } from '../core/go.js';
import { attr, html } from '../core/html.js';
import { action, state } from '../core/page.js';
import { backend, isRoomCode } from '../data/index.js';
import { watchLibrary, watchQuestions } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, chip, dialog } from '../ui/parts.js';
import { confirmDelete, confirmEnd } from './confirm.js';
import { hostHeader } from './header.js';
import { forgetLastRoom, readLastRoom } from './last-room.js';
import { moreMenu } from './more-menu.js';
import { nameDialog } from './name-dialog.js';
import { previewDialog } from './question-view.js';
import { findSet, groupRooms, openedText, roomName } from './room-sets.js';

const stateChip = (state) =>
  ({
    open: () => chip('good', t('열려 있는 방')),
    left: () => chip('blue', t('나간 방')),
    ended: () => chip('plain', t('끝난 방')),
  })[state]();

/** 이전 방: 기본틀로 분반마다 방을 새로 열고, 나간 방을 잇거나 끝내고, 결과를 본다. */
export function previousPage(page, { code }) {
  const { library, failed } = watchLibrary(page);
  const sets = library ? groupRooms(library.rooms) : [];
  const chosen = findSet(sets, code);
  // PC에서는 고르지 않아도 가장 최근 것을 오른쪽에 보인다.
  const shown = chosen ?? sets[0];
  const deletingId = state(page, 'deleting-set', null);
  const deleting = sets.find(({ id }) => id === deletingId.value);
  fillList(page, library);

  const setRow = (set) => html`<li data-key="${set.id}">
    <a class="pick-card" href="#/host/previous/${set.id}" ${attr('aria-current', set === shown && 'true')}>
      <span class="block text-lg snug strong">${set.title}</span>
      <span class="block soft">
        ${set.size !== null && t('문제 {1}개 · ', set.size)}${t('연 방 {1}개', set.rooms.length)}
      </span>
    </a>
    <button
      type="button"
      class="small-button bad"
      aria-label="${t('{1} 기본틀 삭제', set.title)}"
      onclick="${() => deletingId.set(set.id)}"
    >
      ${t('삭제')}
    </button>
  </li>`;

  return html`${hostHeader('previous')}
    <main class="previous">
      <h1 class="sr-only">${t('이전 방')}</h1>
      ${alertText(failed && t('방 목록을 읽지 못했습니다. 화면을 새로고침해 주세요.'))}
      <section class="card ${chosen ? 'wide-only' : ''}">
        <h2 class="text-xl strong">${t('기본틀')} ${library && t('{1}개', sets.length)}</h2>
        ${!library && !failed && html`<p class="text-lg soft mt-2">${t('불러오는 중')}</p>`}
        ${library &&
        sets.length === 0 &&
        html`<p class="text-lg soft mt-2">
          ${t('“문제 내기”에서 방을 만들면 그 문제가 기본틀로 여기에 남습니다.')}
        </p>`}
        <ul class="set-list" aria-label="${t('기본틀')}">
          ${sets.map(setRow)}
        </ul>
        ${openByCode(page)}
      </section>
      ${shown && setDetail(page, shown, chosen !== undefined)}
    </main>
    ${deleting && deleteSet(page, deleting, () => deletingId.set(null))}`;
}

/** 예전에 만든 방에 빠져 있는 상태, 문제 수, 모두 마쳤는지를 한 번 채운다. */
function fillList(page, library) {
  const filled = page.use('filled', () => {
    const last = readLastRoom();
    if (last) backend.rememberRoom(last).then(forgetLastRoom, () => {});
    return { codes: new Set() };
  });
  for (const { code, size, state, finished } of library?.rooms ?? []) {
    const complete = size !== null && (state !== 'left' || finished !== null);
    if (complete || filled.codes.has(code)) continue;
    filled.codes.add(code);
    backend.rememberRoom(code).catch(() => {});
  }
}

/** 목록에 없는 방을 번호로 연다. 한 번 열면 목록에 나타난다. */
function openByCode(page) {
  const code = state(page, 'open-by-code', '');
  function open(event) {
    event.preventDefault();
    go(`/host/${code.value}`);
  }
  return html`<details class="open-by-code">
    <summary>${t('번호로 열기')}</summary>
    <form class="row tight nowrap" onsubmit="${open}">
      <input
        class="field"
        aria-label="${t('목록에 없는 방 번호')}"
        value="${code.value}"
        oninput="${({ target }) => code.set(target.value.replace(/\D/g, '').slice(0, 6))}"
        inputmode="numeric"
        autocomplete="off"
        placeholder="${t('방 번호')}"
      />
      <button type="submit" class="button secondary" ${attr('disabled', !isRoomCode(code.value))}>
        ${t('열기')}
      </button>
    </form>
    <p class="soft mt-2">${t('한 번 열면 다음부터 위 목록에 나타납니다.')}</p>
  </details>`;
}

/** 기본틀과, 그 기본틀로 연 방을 모두 지운다. */
function deleteSet(page, set, onClose) {
  const codes = set.rooms.map(({ code }) => code);
  const open = set.rooms.filter(({ state }) => state === 'open').length;
  return confirmDelete(page, {
    title: t('"{1}" 기본틀을 지울까요?', set.title),
    confirm: t('기본틀 지우기'),
    count: async () => {
      const counts = await Promise.all(codes.map((code) => backend.countAnswers(code)));
      return counts.reduce((sum, count) => sum + count, 0);
    },
    describe: (answers) =>
      [
        t('이 기본틀로 연 방 {1}개와 받은 답 {2}개, 결과가 모두 지워집니다.', codes.length, answers),
        open > 0 && t('열려 있는 방 {1}개도 닫힙니다.', open),
        t('“문제 만들기”에 있는 문제는 그대로 남습니다.'),
      ]
        .filter(Boolean)
        .join(' '),
    onConfirm: async () => {
      for (const code of codes) await backend.deleteRoom(code);
      go('/host/previous');
    },
    onClose,
  });
}

/** 기본틀의 문제를 정답까지 보기만 한다. */
function setPreview(page, code, onClose) {
  const { questions, failed } = watchQuestions(page, backend, code);
  if (questions?.length) return previewDialog(page, { questions, onClose });
  const text = questions ? t('이 기본틀에는 문제가 없습니다.') : t('불러오는 중');
  return dialog(
    { label: t('문제 미리보기'), onClose },
    html`${failed
        ? alertText(t('문제를 읽지 못했습니다. 창을 닫고 다시 눌러 주세요.'))
        : html`<p class="text-lg">${text}</p>`}
      <button type="button" class="button secondary mt-5" onclick="${onClose}">${t('닫기')}</button>`,
  );
}

/** 고른 기본틀 하나. 휴대폰에서는 고르기 전까지 보이지 않는다. */
function setDetail(page, set, chosen) {
  const my = page.use(`set/${set.id}`, () => ({ asking: null, notice: null }));
  const { busy, error, run } = action(page, `set/${set.id}`);
  const change = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  /** 창을 연다. room은 방 하나에 대한 일일 때만 있다. */
  const ask = (kind, room) => change({ asking: { kind, room }, notice: null });

  const resume = (room) =>
    run(
      async () => {
        await backend.resumeRoom(room.code);
        go(`/host/${room.code}`);
      },
      () => t('방을 열지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
    );

  const roomRow = (room) => html`<li data-key="${room.code}">
    <div class="room-info">
      <h3 class="text-lg strong">${roomName(room)}</h3>
      ${stateChip(room.state)}
      <p class="snug soft">
        ${room.name && html`<span class="block ink">${openedText(room)}</span>`}
        ${room.joined !== null && room.state !== 'open' && t('{1}명 참여 · ', room.joined)}${t(
          '입장 번호',
        )}
        ${room.code}
      </p>
    </div>
    <div class="room-buttons">
      ${room.state === 'left' &&
      room.finished === false &&
      html`<button
        type="button"
        class="button primary compact"
        data-key="resume"
        ${attr('disabled', busy)}
        onclick="${() => resume(room)}"
      >
        ${t('이어서 다시 열기')}
      </button>`}
      ${room.state === 'open' &&
      html`<a class="button primary compact" data-key="enter" href="#/host/${room.code}">
        ${t('들어가기')}
      </a>`}
      <a
        class="button secondary compact"
        data-key="results"
        href="#/host/previous/${set.id}/results?room=${room.code}"
      >
        ${t('결과 보기')}
      </a>
      ${room.state !== 'ended' &&
      html`<button
        type="button"
        class="button danger-line compact"
        data-key="end"
        onclick="${() => ask('end', room)}"
      >
        ${t('방 끝내기')}
      </button>`}
      ${moreMenu(page, `room/${room.code}`, t('{1} 다른 메뉴', roomName(room)), [
        { label: t('이름 바꾸기'), onClick: () => ask('rename', room) },
        { label: t('답 전체 삭제'), onClick: () => ask('clear', room) },
        { label: t('방 삭제'), danger: true, onClick: () => ask('delete', room) },
      ])}
    </div>
  </li>`;

  return html`<section
    class="card roomy ${chosen ? '' : 'wide-only'}"
    data-key="${set.id}"
    aria-label="${set.title}"
  >
    <a class="link-button narrow-only" href="#/host/previous">${t('← 목록으로')}</a>
    <div class="row between">
      <div class="set-title">
        <h2 class="text-2xl snug strong">${set.title}</h2>
        <p class="row text-lg soft">
          ${set.size !== null && t('문제 {1}개', set.size)}
          <button type="button" class="link-button" onclick="${() => ask('preview')}">
            ${t('문제 보기')}
          </button>
        </p>
      </div>
      <div class="row tight nowrap">
        <a class="button secondary compact" href="#/host/previous/${set.id}/results">
          ${t('모든 결과 보기')}
        </a>
        <button type="button" class="button primary compact" onclick="${() => ask('copy')}">
          ${t('새로 열기')}
        </button>
        ${moreMenu(page, `set/${set.id}`, t('이 기본틀의 다른 메뉴'), [
          { label: t('이름 바꾸기'), onClick: () => ask('rename-set') },
          { label: t('기본틀 삭제'), danger: true, onClick: () => ask('delete-set') },
        ])}
      </div>
    </div>
    <p class="text-lg mt-4">
      <strong>${t('이 기본틀로 연 방 {1}개', set.rooms.length)}</strong>
      <span class="text-base soft">${t('같은 문제로 분반마다 하나씩 열 수 있습니다.')}</span>
    </p>
    ${my.notice && html`<p class="notice mt-2" role="status">${my.notice}</p>`}
    ${alertText(error, 'mt-2')}
    <ul class="room-list" aria-label="${t('이 기본틀로 연 방')}">
      ${set.rooms.map(roomRow)}
    </ul>
    <p class="soft mt-4">
      ${t('학생의 답은 지우기 전까지 보관됩니다. 더 볼 일이 없으면 ⋯ 메뉴에서 지워 주세요.')}
    </p>
    ${my.asking &&
    DIALOGS[my.asking.kind](page, {
      set,
      room: my.asking.room,
      onClose: () => change({ asking: null }),
      onNotice: (notice) => change({ notice }),
    })}
  </section>`;
}

const roomNameField = () => ({
  label: t('방 이름 (분반)'),
  placeholder: t('예: 가반'),
  note: t('비워 두면 연 날짜와 시각이 이름이 됩니다. 학생에게는 보이지 않습니다.'),
});

/** 버튼마다 띄우는 창 */
const DIALOGS = {
  preview: (page, { set, onClose }) => setPreview(page, set.rooms.at(-1).code, onClose),
  copy: (page, { set, onClose }) =>
    nameDialog(page, {
      ...roomNameField(),
      title: t('새로 열기'),
      text: t(
        '같은 문제로 방을 하나 더 엽니다. 학생이 입장할 번호가 새로 나오고, 이미 연 방들은 그대로 있습니다.',
      ),
      confirm: t('방 열기'),
      onSave: async (name) => go(`/host/${await backend.openCopy(set.id, name)}`),
      onClose,
    }),
  'rename-set': (page, { set, onClose }) =>
    nameDialog(page, {
      title: t('이름 바꾸기'),
      text: t('이 기본틀로 연 모든 방의 제목이 함께 바뀝니다. 학생 화면에도 보이는 이름입니다.'),
      label: t('기본틀 이름'),
      value: set.title,
      required: true,
      confirm: t('바꾸기'),
      onSave: (title) => backend.renameSet(set.id, title),
      onClose,
    }),
  'delete-set': (page, { set, onClose }) => deleteSet(page, set, onClose),
  rename: (page, { room, onClose }) =>
    nameDialog(page, {
      ...roomNameField(),
      title: t('이름 바꾸기'),
      value: room.name,
      confirm: t('바꾸기'),
      onSave: (name) => backend.renameCopy(room.code, name),
      onClose,
    }),
  end: (page, { room, onClose }) =>
    confirmEnd(page, { onConfirm: () => backend.endRoom(room.code), onClose }),
  clear: (page, { room, onClose, onNotice }) =>
    confirmDelete(page, {
      title: t('답을 모두 지울까요?'),
      confirm: t('답 지우기'),
      count: () => backend.countAnswers(room.code),
      describe: (answers) =>
        t(
          '{1} 방의 답 {2}개와 학생 참여 기록이 지워집니다. 문제는 그대로 남습니다.',
          roomName(room),
          answers,
        ),
      onConfirm: async () => {
        await backend.clearAnswers(room.code);
        onNotice(t('답을 모두 지웠습니다.'));
      },
      onClose,
    }),
  delete: (page, { set, room, onClose }) => {
    const last = set.rooms.length === 1;
    const rest = last
      ? t('이 기본틀로 연 마지막 방이라 기본틀도 함께 지워집니다.')
      : t('다른 방은 그대로 남습니다.');
    return confirmDelete(page, {
      title: t('{1} 방을 지울까요?', roomName(room)),
      confirm: t('방 지우기'),
      count: () => backend.countAnswers(room.code),
      describe: (answers) => `${t('이 방의 문제와 받은 답 {1}개가 모두 지워집니다.', answers)} ${rest}`,
      onConfirm: async () => {
        await backend.deleteRoom(room.code);
        if (last) go('/host/previous');
      },
      onClose,
    });
  },
};
