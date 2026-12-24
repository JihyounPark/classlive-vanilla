/*
  화면과 저장소가 주고받는 값의 모양. JavaScript는 모양을 검사하지 않으므로 여기에 글로 적어 둔다.

  문제   { id, order, type, text, options, answer, samples, seconds, english, asked, revoted }
    type     'choice'(객관식), 'scale'(척도 1~5), 'short'(주관식)
    options  choice는 보기, scale은 [1점의 뜻, 5점의 뜻], short는 빈 목록
    answer   객관식의 정답 보기 번호(0부터). 없으면 null
    samples  주관식 연습에서 가상 학생이 쓸 예상 답
    seconds  풀이 시간(초). null이면 제한이 없다
    english  [{ from: 원문, to: 영어, edited: 선생님이 고쳤는지 }]
    original 영어 화면에서만 있다. text와 options는 영어이고 여기에 원문이 있다
    asked    답을 받은 적이 있다. revoted: 토론한 뒤 다시 투표한 적이 있다

  방     { code, title, settings, entry, clearedAt, lobby, live }
    settings { once: 한 번만 내기, auto: 저절로 넘기기, reveal: 마감하면 결과 보이기,
               stats: 투표 중에도 결과 보이기, chart: 'bar' 또는 'pie' }
    entry    'open'(누구나), 'locked'(먼저 들어온 휴대폰만), 'left'(선생님이 나간 방), 'ended'(끝난 방)
    lobby    문제를 진행하지 않아 입장한 학생을 세는 중
    live     지금 진행 중인 문제. 학생은 이것만 볼 수 있다. 없으면 null
      questionId(답이 모이는 자리), baseId(문제의 id), round(1 또는 2), type, text, options, en,
      open, showResult, review(끝낸 문제를 다시 보는 중), answer(공개한 정답), once, timer,
      shown('first', 'second', 'both'), qr(문제 대신 QR을 띄운다)
    timer    { total, endsAt: 끝나는 때(멈췄으면 null), left: 멈춘 동안 남은 시간 }  모두 밀리초

  방의 상태 { status: 'loading' | 'offline' | 'error' | 'missing' } 또는 { status: 'ready', room, stale }
    stale이면 연결이 끊겨 마지막으로 받은 내용이다.

  보관함  { questions: [문제], groups: [{ id, title, questionIds }], rooms: [방 목록의 한 줄] }
    방 목록의 한 줄 { code, title, setId, name: 분반 이름, openedAt, state, size, joined, finished }
    setId가 같은 방은 같은 문제로 연 방이고, 그 묶음을 화면에서는 "기본틀"이라고 부른다.
*/

/** 방 번호의 모양. 6자리로 늘리기 전에 만든 4자리 방도 계속 연다. */
export const isRoomCode = (code) => /^(\d{4}|\d{6})$/.test(code);

/** 한 문제의 답이 모이는 자리. 다시 투표는 다른 자리에 모아 처음 답을 남긴다. */
export const answersId = (questionId, round) => (round === 2 ? `${questionId}-r2` : questionId);

/** 먼저 낸 답에 끌리지 않게 투표 중에는 결과를 숨기고, 마감하면 보인다. */
export const DEFAULT_SETTINGS = {
  once: false,
  auto: false,
  reveal: true,
  stats: false,
  chart: 'bar',
};

/** 마감된 뒤에 답을 보냈다. */
export class AnswerClosedError extends Error {}

/** 같은 이름의 기본틀이 이미 있다. */
export class SameTitleError extends Error {}

/** 로그인하지 못했다. reason은 'cancelled', 'popupBlocked', 'network', 'unknown' 가운데 하나다. */
export class SignInError extends Error {
  constructor(reason) {
    super(`sign-in failed: ${reason}`);
    this.reason = reason;
  }
}
