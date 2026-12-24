import { attr, html } from '../core/html.js';
import { isWide } from '../core/page.js';
import { backend } from '../data/index.js';
import { watchLibrary } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, dialog, viewSwitch } from '../ui/parts.js';
import { secondsText } from '../ui/time.js';
import { confirmDelete } from './confirm.js';
import { groupForm } from './group-form.js';
import { hostHeader } from './header.js';
import { questionForm } from './question-form.js';
import { optionSummary, TYPE_NAMES } from './question-types.js';

/** 목록에 함께 적는 유형과 풀이 시간 */
const kind = ({ type, seconds }) =>
  TYPE_NAMES[type] + (seconds === null ? '' : ` · ${secondsText(seconds)}`);

/** 문제 만들기: 방과 상관없이 문제와 문제 그룹을 준비한다. */
export function libraryPage(page) {
  const { library, failed } = watchLibrary(page);
  const my = page.use('library-page', () => ({
    tab: 'questions',
    /** 고치는 문제나 그룹의 id, 새로 쓰는 중이면 'new' */
    editing: null,
    deleting: null,
    notice: '',
    /** 새 그룹을 저장할 때마다 입력란을 비운다. */
    saves: 0,
    /** 쓰던 내용을 버려도 되는지 묻는 동안, 하려던 일 */
    leaving: null,
    dirty: false,
  }));
  // 입력란이 있으면 그리면서 다시 알려 준다.
  my.dirty = false;
  const ui = {
    ...(library ?? { questions: [], groups: [] }),
    my,
    change(part) {
      Object.assign(my, part);
      page.redraw();
    },
    edit: (id, notice = '') => ui.change({ editing: id, notice }),
    guard: (action) => (my.dirty ? ui.change({ leaving: action }) : action()),
    onDirty: (dirty) => (my.dirty = dirty),
  };

  const tabs = viewSwitch({
    label: t('목록'),
    options: [
      { value: 'questions', label: t('문제') },
      { value: 'groups', label: t('문제 그룹') },
    ],
    value: my.tab,
    onChange: (tab) => ui.guard(() => ui.change({ tab, editing: null, notice: '' })),
  });
  const status = html`${alertText(
    failed && t('문제를 읽지 못했습니다. 화면을 새로고침해 주세요.'),
    'mb-3',
  )}
  ${my.notice && html`<p class="notice mb-3" role="status">${my.notice}</p>`}
  ${!library && !failed && html`<p class="text-lg soft">${t('불러오는 중')}</p>`}`;

  const draw = isWide() ? wideLayout : phoneLayout;
  return html`${draw(page, ui, tabs, status, library !== null)} ${dialogs(page, ui)}`;
}

const needQuestions = () => html`<p class="text-lg soft">
  ${t('그룹은 만들어 둔 문제를 묶은 것입니다. 문제 탭에서 문제를 먼저 써 주세요.')}
</p>`;

/** PC: 왼쪽 목록에서 고르고 가운데에서 고친다. 고른 것이 없으면 새로 쓴다. */
function wideLayout(page, ui, tabs, status, loaded) {
  const { my, questions, groups, guard, edit, change, onDirty } = ui;
  const isGroup = my.tab === 'groups';
  const question = questions.find(({ id }) => id === my.editing);
  const group = groups.find(({ id }) => id === my.editing);
  const rows = isGroup
    ? groups.map(({ id, title, questionIds }) => ({
        id,
        name: title,
        note: t('문제 {1}개', questionIds.length),
      }))
    : questions.map((item) => ({ id: item.id, name: item.text, note: kind(item) }));
  const remove = (label, deleting) => html`<button
    type="button"
    class="button danger-line push-right"
    data-key="remove"
    onclick="${() => change({ deleting })}"
  >
    ${label}
  </button>`;

  function pane() {
    if (!isGroup) {
      return questionForm(page, question?.id ?? 'new', {
        question,
        preview: true,
        onDirty,
        onSave: async (draft) => {
          await backend.saveLibraryQuestion(draft, question?.id);
          edit(
            null,
            question
              ? t('고쳤습니다. 이미 만든 방의 문제는 바뀌지 않습니다.')
              : t('저장했습니다. 다음 문제를 이어서 쓸 수 있습니다.'),
          );
        },
        onCancel: question && (() => guard(() => edit(null))),
        extra: question && remove(t('이 문제 삭제'), { question }),
      });
    }
    if (questions.length === 0) return needQuestions();
    return groupForm(page, `${group?.id ?? 'new'}:${my.saves}`, {
      group,
      questions,
      onDirty,
      onSave: async (saved) => {
        await backend.saveGroup(saved, group?.id);
        my.saves += 1;
        edit(null, t('그룹을 저장했습니다. 문제 내기에서 고를 수 있습니다.'));
      },
      onCancel: group && (() => guard(() => edit(null))),
      extra: group && remove(t('이 그룹 삭제'), { group }),
    });
  }

  const titles = isGroup
    ? [t('그룹 고치기'), t('새 그룹'), group]
    : [t('문제 고치기'), t('새 문제'), question];
  return html`<div class="library-wide">
    ${hostHeader('questions')}
    <main>
      <h1 class="sr-only">${t('문제 만들기')}</h1>
      <section class="library-side">
        ${tabs}
        <button
          type="button"
          class="button primary mt-3"
          onclick="${() => guard(() => edit(null))}"
        >
          ${isGroup ? t('새 그룹 만들기') : t('새 문제 쓰기')}
        </button>
        <h2 class="text-lg semi soft mt-4">
          ${isGroup
            ? t('만들어 둔 그룹 {1}개', groups.length)
            : t('만들어 둔 문제 {1}개', questions.length)}
        </h2>
        <ul class="library-list" aria-label="${isGroup ? t('만들어 둔 그룹') : t('만들어 둔 문제')}">
          ${rows.map(
            ({ id, name, note }) => html`<li data-key="${id}">
              <button
                type="button"
                class="pick-card"
                aria-current="${id === my.editing}"
                onclick="${() => id !== my.editing && guard(() => edit(id))}"
              >
                <span class="block soft">${note}</span>
                <span class="three-lines text-lg snug strong">${name}</span>
              </button>
            </li>`,
          )}
        </ul>
      </section>
      <section class="library-main">
        <div>
          <h2 class="text-3xl strong mb-4">${titles[2] ? titles[0] : titles[1]}</h2>
          ${status} ${loaded && pane()}
        </div>
      </section>
    </main>
  </div>`;
}

/** 휴대폰: 목록 안에서 바로 펼쳐 고친다. */
function phoneLayout(page, ui, tabs, status, loaded) {
  const list = ui.my.tab === 'questions' ? phoneQuestions : phoneGroups;
  return html`<div>
    ${hostHeader('questions')}
    <main class="library-phone">
      <div class="row between mb-5">
        <h1 class="text-3xl strong">${t('문제 만들기')}</h1>
        ${tabs}
      </div>
      ${status} ${loaded && list(page, ui)}
    </main>
  </div>`;
}

const cardButtons = ({ guard, edit, change }, id, name, deleting) => html`<div class="row tight mt-3">
  <button
    type="button"
    class="small-button"
    aria-label="${t('{1} 고치기', name)}"
    onclick="${() => guard(() => edit(id))}"
  >
    ${t('고치기')}
  </button>
  <button
    type="button"
    class="small-button"
    aria-label="${t('{1} 삭제', name)}"
    onclick="${() => change({ deleting })}"
  >
    ${t('삭제')}
  </button>
</div>`;

function phoneQuestions(page, ui) {
  const { my, questions, edit, onDirty } = ui;
  const card = (question) => html`<li class="item-card" data-key="${question.id}">
    <p class="semi soft">${kind(question)}</p>
    <p class="text-xl strong mt-1">${question.text}</p>
    ${question.type === 'choice' && html`<p class="soft mt-1">${optionSummary(question)}</p>`}
    ${cardButtons(ui, question.id, question.text, { question })}
  </li>`;
  const editing = (question) => html`<li data-key="${question.id}/edit">
    ${questionForm(page, question.id, {
      question,
      onDirty,
      onSave: async (draft) => {
        await backend.saveLibraryQuestion(draft, question.id);
        edit(null, t('고쳤습니다. 이미 만든 방의 문제는 바뀌지 않습니다.'));
      },
      onCancel: () => edit(null),
    })}
  </li>`;
  return html`${my.editing === 'new'
      ? questionForm(page, 'new', {
          onDirty,
          onSave: async (draft) => {
            await backend.saveLibraryQuestion(draft);
            edit('new', t('저장했습니다. 다음 문제를 이어서 쓸 수 있습니다.'));
          },
          onCancel: () => edit(null),
        })
      : html`<button type="button" class="button primary full" onclick="${() => edit('new')}">
          ${t('문제 출제')}
        </button>`}
    <h2 class="text-2xl strong mt-8">${t('이미 출제한 문제 {1}개', questions.length)}</h2>
    ${questions.length === 0 &&
    html`<p class="text-lg soft mt-3">
      ${t('아직 없습니다. 위의 문제 출제를 눌러 첫 문제를 써 주세요.')}
    </p>`}
    <ul class="stack list mt-3">
      ${questions.map((question) => (my.editing === question.id ? editing(question) : card(question)))}
    </ul>`;
}

function phoneGroups(page, ui) {
  const { my, questions, groups, edit, onDirty } = ui;
  if (questions.length === 0) return needQuestions();
  const form = (group) =>
    groupForm(page, group?.id ?? 'new', {
      group,
      questions,
      onDirty,
      onSave: async (saved) => {
        await backend.saveGroup(saved, group?.id);
        edit(null, t('그룹을 저장했습니다. 문제 내기에서 고를 수 있습니다.'));
      },
      onCancel: () => edit(null),
    });
  const card = (group) => html`<li class="item-card" data-key="${group.id}">
    <p class="text-xl strong">${group.title}</p>
    <ol class="soft mt-1">
      ${group.questionIds.map(
        (id, index) =>
          html`<li>${index + 1}. ${questions.find((question) => question.id === id)?.text}</li>`,
      )}
    </ol>
    ${group.questionIds.length === 0 &&
    html`<p class="soft mt-1">
      ${t('들어 있던 문제가 모두 지워졌습니다. 고치기를 눌러 문제를 넣어 주세요.')}
    </p>`}
    ${cardButtons(ui, group.id, group.title, { group })}
  </li>`;
  return html`${my.editing === 'new'
      ? form()
      : html`<button type="button" class="button primary full" onclick="${() => edit('new')}">
          ${t('그룹 만들기')}
        </button>`}
    <h2 class="text-2xl strong mt-8">${t('만들어 둔 그룹 {1}개', groups.length)}</h2>
    ${groups.length === 0 &&
    html`<p class="text-lg soft mt-3">
      ${t('한 수업에 함께 낼 문제를 묶어 두면 방을 만들 때 한 번에 고를 수 있습니다.')}
    </p>`}
    <ul class="stack list mt-3">
      ${groups.map((group) =>
        my.editing === group.id
          ? html`<li data-key="${group.id}/edit">${form(group)}</li>`
          : card(group),
      )}
    </ul>`;
}

function dialogs(page, { my, change, edit }) {
  const { deleting, leaving } = my;
  const close = () => change({ deleting: null });
  if (deleting?.question) {
    const { id, text } = deleting.question;
    return confirmDelete(page, {
      title: t('이 문제를 지울까요?'),
      confirm: t('문제 지우기'),
      describe: () =>
        t('"{1}" 문제가 목록과 문제 그룹에서 지워집니다. 이미 만든 방의 문제와 답은 그대로입니다.', text),
      onConfirm: async () => {
        await backend.deleteLibraryQuestion(id);
        if (my.editing === id) edit(null);
      },
      onClose: close,
    });
  }
  if (deleting?.group) {
    const { id, title } = deleting.group;
    return confirmDelete(page, {
      title: t('이 그룹을 지울까요?'),
      confirm: t('그룹 지우기'),
      describe: () => t('"{1}" 그룹이 지워집니다. 안에 든 문제는 남습니다.', title),
      onConfirm: async () => {
        await backend.deleteGroup(id);
        if (my.editing === id) edit(null);
      },
      onClose: close,
    });
  }
  if (!leaving) return '';
  const stay = () => change({ leaving: null });
  return dialog(
    { label: t('저장하지 않은 내용'), onClose: stay },
    html`<h2 class="text-2xl strong">${t('저장하지 않은 내용이 있습니다')}</h2>
      <p class="text-lg mt-3">${t('다른 것을 열면 지금 쓰던 내용이 사라집니다.')}</p>
      <div class="dialog-buttons">
        <button
          type="button"
          class="button secondary"
          onclick="${() => {
            leaving();
            stay();
          }}"
        >
          ${t('버리고 열기')}
        </button>
        <button type="button" class="button primary" onclick="${stay}">${t('계속 쓰기')}</button>
      </div>`,
  );
}
