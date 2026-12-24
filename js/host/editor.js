import { go } from '../core/go.js';
import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { originalOf } from '../data/english.js';
import { backend } from '../data/index.js';
import { watchQuestions } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText } from '../ui/parts.js';
import { secondsText } from '../ui/time.js';
import { confirmDelete } from './confirm.js';
import { brand } from './header.js';
import { importDialog } from './import-dialog.js';
import { questionForm } from './question-form.js';
import { optionSummary, TYPE_NAMES } from './question-types.js';

/** 문제를 미리 쓰고 순서를 정하고 정리하는 화면. 학생에게 보이지 않게 수업 전에 쓴다. */
export function editor(page, room) {
  const { code } = room;
  const { questions, failed } = watchQuestions(page, backend, code);
  const { busy, error, run } = action(page, 'editor');
  const my = page.use('editor', () => ({
    editing: null,
    /** 지울지 묻는 문제 { question }. 받은 답이 지워지는 수정이면 { question, draft } */
    deleting: null,
    importing: false,
    /** 저장한 결과 { at: 'list' 또는 'form', text }. 누른 버튼 가까이에 보여 준다. */
    notice: null,
  }));
  const change = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  // 나간 방이나 끝난 방에서 시작하면 학생에게 보이지 않는다.
  const closed = room.entry === 'left' || room.entry === 'ended';
  const target = questions?.find((question) => question.id === my.editing);

  const start = (question) =>
    run(async () => {
      const { stats, once } = room.settings;
      await backend.startQuestion(code, question, { showResult: stats, once });
      go(`/host/${code}`);
    });
  const finish = (text) => change({ notice: { at: 'form', text }, editing: null });

  async function save(draft) {
    if (!target) {
      await backend.addQuestion(code, draft);
      finish(t('저장했습니다. 다음 문제를 이어서 쓸 수 있습니다.'));
      return;
    }
    const losesAnswers =
      draft.type !== target.type ||
      (draft.type === 'choice' &&
        JSON.stringify(draft.options) !== JSON.stringify(originalOf(target).options));
    if (losesAnswers && (await backend.countAnswers(code, target.id)) > 0) {
      change({ deleting: { question: target, draft } });
      return;
    }
    await backend.updateQuestion(code, target, draft);
    finish(t('고쳤습니다.'));
  }

  const keep = () =>
    run(async () => {
      const added = await backend.copyToLibrary(questions);
      const text = added
        ? t('문제 {1}개를 문제 만들기에 저장했습니다. 다른 방에서도 쓸 수 있습니다.', added)
        : t('이 방의 문제는 이미 문제 만들기에 모두 있습니다.');
      change({ notice: { at: 'list', text } });
    });

  const button = (label, onClick, { name, disabled = false } = {}) => html`<button
    type="button"
    class="small-button"
    data-key="${label}"
    ${attr('aria-label', name)}
    ${attr('disabled', disabled)}
    onclick="${onClick}"
  >
    ${label}
  </button>`;
  const notice = (at) =>
    my.notice?.at === at &&
    my.notice.text &&
    html`<p class="notice mt-3 mb-3" role="status">${my.notice.text}</p>`;

  const card = (question, index) => {
    const before = questions[index - 1];
    const after = questions[index + 1];
    const swap = (other) => () => run(() => backend.swapQuestions(code, question, other));
    return html`<li class="item-card" data-key="${question.id}">
      <div class="row tight nowrap">
        <p class="semi soft grow">
          ${t('{1}번 · {2}', index + 1, TYPE_NAMES[question.type])}${question.seconds !== null &&
          ` · ${secondsText(question.seconds)}`}${question.asked && t(' · 낸 문제')}${question.revoted &&
          t(' · 다시 투표함')}
        </p>
        ${button('▲', swap(before), {
          name: t('{1}번 문제 위로', index + 1),
          disabled: busy || !before,
        })}
        ${button('▼', swap(after), {
          name: t('{1}번 문제 아래로', index + 1),
          disabled: busy || !after,
        })}
      </div>
      <p class="text-xl strong mt-1">${question.text}</p>
      ${question.type === 'choice' && html`<p class="soft mt-1">${optionSummary(question)}</p>`}
      <div class="row tight mt-3">
        ${button(question.asked ? t('다시 시작') : t('시작'), () => start(question), {
          disabled: busy || closed,
        })}
        ${button(t('고치기'), () => change({ notice: null, editing: question.id }))}
        ${button(t('삭제'), () => change({ deleting: { question } }), {
          name: t('{1}번 문제 삭제', index + 1),
        })}
      </div>
    </li>`;
  };

  return html`<main class="editor">
    ${brand()}
    <div class="row between nowrap">
      <p class="text-xl strong">${t('{1} · {2}번 방', room.title, code)}</p>
      <a class="button secondary" href="#/host/${closed ? 'previous/' : ''}${code}">
        ${closed ? t('이전 방') : t('제어판')}
      </a>
    </div>
    <div class="editor-columns">
      <section>
        <h1 class="text-3xl strong">${t('문제 목록')}</h1>
        ${closed &&
        html`<p class="text-lg soft mt-2">
          ${t(
            '열려 있지 않은 방입니다. 여기서 문제를 고칠 수는 있지만, 문제를 내려면 이전 방에서 방을 열어 주세요.',
          )}
        </p>`}
        <div class="row tight mt-4">
          ${button(t('만들어 둔 문제 가져오기'), () => change({ importing: true }))}
          ${questions?.length > 0 &&
          button(t('이 방 문제를 문제 만들기에 저장'), keep, { disabled: busy })}
        </div>
        ${notice('list')}
        ${!questions && !failed && html`<p class="text-lg soft mt-3">${t('불러오는 중')}</p>`}
        ${questions?.length === 0 &&
        html`<p class="text-lg soft mt-3">
          ${t('아직 문제가 없습니다. 만들어 둔 문제를 가져오거나 아래에서 새로 써 주세요.')}
        </p>`}
        ${alertText(
          failed ? t('문제를 읽지 못했습니다. 화면을 새로고침해 주세요.') : error,
          'mt-2',
        )}
        <ol class="stack list mt-2">
          ${questions?.map(card)}
        </ol>
      </section>
      <div class="editor-form">
        <h2 class="text-2xl strong mb-3">${target ? t('문제 고치기') : t('새 문제')}</h2>
        ${notice('form')}
        ${questionForm(page, target?.id ?? 'new', {
          question: target,
          onSave: save,
          onCancel: target && (() => finish('')),
          onStart: closed
            ? undefined
            : async (draft) => void start(await backend.addQuestion(code, draft)),
        })}
      </div>
    </div>
    ${my.deleting && deleteDialog(page, code, my, change, finish)}
    ${my.importing &&
    importDialog(page, {
      onImport: async (drafts) => {
        await backend.addQuestions(code, drafts);
        const text = t('문제 {1}개를 가져왔습니다.', drafts.length);
        change({ notice: { at: 'list', text } });
      },
      onClose: () => change({ importing: false }),
    })}
  </main>`;
}

function deleteDialog(page, code, my, change, finish) {
  const { question, draft } = my.deleting;
  const count = () => backend.countAnswers(code, question.id);
  const onClose = () => change({ deleting: null });
  if (draft) {
    return confirmDelete(page, {
      title: t('받은 답을 지우고 고칠까요?'),
      confirm: t('지우고 고치기'),
      count,
      describe: (answers) =>
        t('유형이나 보기를 바꾸면 이 문제에서 받은 답 {1}개가 맞지 않게 되어 지워집니다.', answers),
      onConfirm: async () => {
        await backend.updateQuestion(code, question, draft);
        finish(t('고쳤습니다.'));
      },
      onClose,
    });
  }
  return confirmDelete(page, {
    title: t('이 문제를 지울까요?'),
    confirm: t('문제 지우기'),
    count,
    describe: (answers) => t('"{1}" 문제와 받은 답 {2}개가 지워집니다.', question.text, answers),
    onConfirm: async () => {
      await backend.deleteQuestion(code, question.id);
      if (my.editing === question.id) change({ editing: null });
    },
    onClose,
  });
}
