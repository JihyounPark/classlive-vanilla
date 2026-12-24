import { go } from '../core/go.js';
import { html } from '../core/html.js';
import { state } from '../core/page.js';
import { backend } from '../data/index.js';
import { watchOwnRoom, watchQuestions } from '../data/watch.js';
import { panel } from '../host/panel.js';
import { t } from '../i18n/index.js';
import { message } from '../ui/parts.js';
import { shortAnswers } from './answers.js';
import { castPractice } from './mirror.js';
import { createSimulation, STUDENTS } from './simulation.js';

/** 가상 학생 50명과 방의 문제를 미리 진행해 본다. 저장하는 것은 없다. */
export function practicePage(page, room) {
  const { questions, failed } = watchQuestions(page, backend, room.code);
  if (failed) return message(t('문제를 읽지 못했습니다. 화면을 새로고침해 주세요.'));
  if (!questions) return message(t('불러오는 중'));
  const round = state(page, 'practice-round', 0);
  // 연습을 시작한 순간의 방과 문제로 끝까지 진행한다.
  const saved = page.use('practice-saved', () => ({ room, questions }));
  const { simulation } = page.use(`practice/${round.value}`, () => {
    const simulation = createSimulation(saved.room, saved.questions);
    const endCast = castPractice(room.code, simulation);
    return {
      simulation,
      stop() {
        endCast();
        simulation.stop();
      },
    };
  });

  // 실제 방의 제어판에서 보던 탭이나 열린 창이 연습으로 넘어오지 않게 한다.
  const inside = page.inside(`practice/${round.value}`);
  const now = watchOwnRoom(inside, simulation, room.code);
  const list = watchQuestions(inside, simulation, room.code).questions;
  if (now.status !== 'ready' || !list) return '';
  const current = list.find((question) => question.id === now.room.live?.baseId);
  const generic = current?.type === 'short' && !shortAnswers(current).fits;
  return panel(inside, {
    store: simulation,
    room: now.room,
    practice: {
      note: html`<p>
        <strong>${t('연습 중 · 가상 학생 {1}명', STUDENTS)}</strong>
        <span class="soft">
          ${generic ? t('예상 답이 없어 일반적인 답이 나옵니다') : t('실제 방에는 저장되지 않습니다')}
        </span>
      </p>`,
      onRestart: () => round.set(round.value + 1),
      onExit: () => go(`/host/${room.code}`),
    },
  });
}
